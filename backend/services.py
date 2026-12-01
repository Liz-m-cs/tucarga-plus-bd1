"""Logica de negocio, CRUD generico y servicios operativos de TuCarga+."""

from __future__ import annotations

import datetime
from typing import Any

from .config import ENV_FILE, reload_env
from .db import DBConnection, DatabaseAppError
from .schema_meta import TABLE_ORDER, TABLES, ColumnSpec, TableSpec


def _parse_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    if isinstance(value, str):
        v = value.strip().lower()
        if v in {"true", "1", "si", "sí", "yes", "on"}:
            return True
        if v in {"false", "0", "no", "off"}:
            return False
    raise DatabaseAppError(f"Valor booleano inválido: {value!r}", status_code=400)


def _parse_timestamp(value: Any) -> str:
    text = str(value).strip()
    if "T" in text:
        text = text.replace("T", " ")
    if len(text) == 16:  # YYYY-MM-DD HH:MM
        text += ":00"
    try:
        dt = datetime.datetime.fromisoformat(text)
    except ValueError as exc:
        raise DatabaseAppError(
            f"Formato de fecha/hora inválido ({value!r}). Usa YYYY-MM-DD HH:MM.",
            status_code=400,
        ) from exc
    return dt.strftime("%Y-%m-%d %H:%M:%S")


def _parse_date(value: Any) -> str:
    text = str(value).strip()
    try:
        dt = datetime.date.fromisoformat(text[:10])
    except ValueError as exc:
        raise DatabaseAppError(
            f"Formato de fecha inválido ({value!r}). Usa YYYY-MM-DD.",
            status_code=400,
        ) from exc
    return dt.isoformat()


def _coerce_value(col: ColumnSpec, raw: Any) -> Any:
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        return None
    try:
        if col.kind == "int":
            return int(raw)
        if col.kind == "float":
            return round(float(raw), 7 if col.name in {"latitud", "longitud", "latitud_gps", "longitud_gps"} else 2)
        if col.kind == "bool":
            return _parse_bool(raw)
        if col.kind == "date":
            return _parse_date(raw)
        if col.kind == "timestamp":
            return _parse_timestamp(raw)
        text = str(raw).strip()
    except DatabaseAppError:
        raise
    except (ValueError, TypeError) as exc:
        raise DatabaseAppError(
            f"Valor inválido para '{col.name}': {raw!r}",
            status_code=400,
        ) from exc

    if col.choices and text not in col.choices:
        raise DatabaseAppError(
            f"Valor inválido para '{col.name}': {text!r}. Opciones válidas: {', '.join(col.choices)}",
            status_code=400,
        )
    return text


def get_table_spec(table_name: str) -> TableSpec:
    spec = TABLES.get(table_name)
    if not spec:
        raise DatabaseAppError(f"Tabla desconocida: {table_name}", status_code=404)
    return spec


def prepare_payload(spec: TableSpec, payload: dict[str, Any], is_create: bool) -> dict[str, Any]:
    """Valida, limpia y tipa un diccionario de entrada segun TableSpec."""
    clean: dict[str, Any] = {}
    for col in spec.columns:
        if col.name == spec.pk:
            if is_create and col.name in payload and payload[col.name] not in (None, ""):
                clean[col.name] = _coerce_value(col, payload[col.name])
            continue

        if col.name not in payload:
            if is_create:
                if col.default is not None:
                    clean[col.name] = col.default
                elif col.required or not col.nullable:
                    raise DatabaseAppError(f"El campo '{col.name}' es obligatorio.", status_code=400)
                else:
                    clean[col.name] = None
            continue

        coerced = _coerce_value(col, payload[col.name])
        if coerced is None:
            if col.default is not None and not col.nullable:
                coerced = col.default
            elif not col.nullable:
                raise DatabaseAppError(f"El campo '{col.name}' no puede estar vacío.", status_code=400)
        clean[col.name] = coerced

    if not is_create and not clean:
        raise DatabaseAppError("No se enviaron campos válidos para actualizar.", status_code=400)
    return clean


def list_rows(db: DBConnection, table_name: str, filters: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    """Lista filas de una tabla con filtros de igualdad seguros."""
    spec = get_table_spec(table_name)
    where_clauses: list[str] = []
    params: dict[str, Any] = {}

    if filters:
        for key, value in filters.items():
            if value is None or value == "":
                continue
            col = spec.col_map.get(key)
            if not col:
                continue
            where_clauses.append(f"{col.name} = %({col.name})s")
            params[col.name] = _coerce_value(col, value)

    where_sql = f" WHERE {' AND '.join(where_clauses)}" if where_clauses else ""
    sql = f"SELECT * FROM {spec.name}{where_sql} ORDER BY {spec.order_by}"
    return db.fetch_all(sql, params)


def get_row(db: DBConnection, table_name: str, record_id: int) -> dict[str, Any]:
    """Obtiene una fila por PK o lanza 404."""
    spec = get_table_spec(table_name)
    row = db.fetch_one(
        f"SELECT * FROM {spec.name} WHERE {spec.pk} = %(id)s",
        {"id": record_id},
    )
    if not row:
        raise DatabaseAppError(
            f"No se encontró registro en '{spec.label}' con ID {record_id}.",
            status_code=404,
        )
    return row


def create_row(db: DBConnection, table_name: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Crea un registro generando el PK automaticamente si no fue enviado."""
    spec = get_table_spec(table_name)
    clean = prepare_payload(spec, payload, is_create=True)
    record_id = clean.get(spec.pk)
    if record_id is None:
        record_id = db.next_id(spec.name, spec.pk)
        clean[spec.pk] = record_id

    cols = list(clean.keys())
    col_list = ", ".join(cols)
    val_list = ", ".join(f"%({c})s" for c in cols)
    db.execute(f"INSERT INTO {spec.name} ({col_list}) VALUES ({val_list})", clean)
    return get_row(db, table_name, int(record_id))


def update_row(db: DBConnection, table_name: str, record_id: int, payload: dict[str, Any]) -> dict[str, Any]:
    """Actualiza campos de un registro existente."""
    spec = get_table_spec(table_name)
    get_row(db, table_name, record_id)
    clean = prepare_payload(spec, payload, is_create=False)
    assignments = ", ".join(f"{col} = %({col})s" for col in clean.keys())
    params = dict(clean)
    params["_pk"] = record_id
    db.execute(f"UPDATE {spec.name} SET {assignments} WHERE {spec.pk} = %(_pk)s", params)
    return get_row(db, table_name, record_id)


def delete_row(db: DBConnection, table_name: str, record_id: int) -> dict[str, Any]:
    """Elimina un registro por PK."""
    spec = get_table_spec(table_name)
    existing = get_row(db, table_name, record_id)
    db.execute(f"DELETE FROM {spec.name} WHERE {spec.pk} = %(id)s", {"id": record_id})
    return {"deleted": True, "id": record_id, "record": existing}


def list_viajes_enriched(db: DBConnection, estado: str | None = None, id_cliente: int | None = None) -> list[dict[str, Any]]:
    """Lista viajes enriquecidos con nombres de cliente, vehiculo, conductor y resumen de carga."""
    where_parts: list[str] = []
    params: dict[str, Any] = {}
    if estado:
        where_parts.append("v.estado = %(estado)s")
        params["estado"] = estado
    if id_cliente:
        where_parts.append("v.id_cliente = %(id_cliente)s")
        params["id_cliente"] = id_cliente
    where_sql = f"WHERE {' AND '.join(where_parts)}" if where_parts else ""

    sql = f"""
        SELECT
            v.*,
            c.razon_social AS cliente_nombre,
            c.requiere_anticipo AS cliente_requiere_anticipo,
            veh.placa AS vehiculo_placa,
            cat.nombre AS categoria_nombre,
            cat.capacidad_max_ton AS capacidad_max_ton,
            cat.capacidad_max_m3 AS capacidad_max_m3,
            cond.nombre_completo AS conductor_nombre,
            cond.categoria_licencia AS conductor_licencia,
            dir_orig.alias_sitio AS origen_alias,
            dir_dest.alias_sitio AS destino_alias,
            dir_dest.tipo_zona AS destino_tipo_zona,
            f.numero_factura AS numero_factura,
            COALESCE((SELECT SUM(d.peso_toneladas) FROM detalle_carga_viaje d WHERE d.id_viaje = v.id_viaje), 0) AS carga_total_ton,
            COALESCE((SELECT SUM(d.volumen_m3) FROM detalle_carga_viaje d WHERE d.id_viaje = v.id_viaje), 0) AS carga_total_m3,
            (SELECT COUNT(*) FROM detalle_carga_viaje d WHERE d.id_viaje = v.id_viaje) AS items_carga,
            (SELECT COUNT(*) FROM incidentes_viaje i WHERE i.id_viaje = v.id_viaje) AS total_incidentes,
            (SELECT COUNT(*) FROM incidentes_viaje i WHERE i.id_viaje = v.id_viaje AND i.fecha_hora_resolucion IS NULL) AS incidentes_abiertos,
            (SELECT COUNT(*) FROM evidencias_entrega_pod e WHERE e.id_viaje = v.id_viaje) AS tiene_pod,
            (SELECT COUNT(*) FROM checklist_retorno_vehiculo cr WHERE cr.id_viaje = v.id_viaje) AS tiene_checklist
        FROM viajes v
        JOIN clientes c ON c.id_cliente = v.id_cliente
        JOIN vehiculos veh ON veh.id_vehiculo = v.id_vehiculo
        JOIN categorias_vehiculo cat ON cat.id_categoria = veh.id_categoria
        JOIN conductores cond ON cond.id_conductor = v.id_conductor
        JOIN direcciones dir_orig ON dir_orig.id_direccion = v.id_direccion_origen
        JOIN direcciones dir_dest ON dir_dest.id_direccion = v.id_direccion_destino
        LEFT JOIN facturas f ON f.id_factura = v.id_factura
        {where_sql}
        ORDER BY v.id_viaje DESC
    """
    rows = db.fetch_all(sql, params)
    for row in rows:
        row["tiene_pod"] = bool(row.get("tiene_pod"))
        row["tiene_checklist"] = bool(row.get("tiene_checklist"))
    return rows


def get_viaje_expediente(db: DBConnection, id_viaje: int) -> dict[str, Any]:
    """Devuelve el expediente integral de un viaje: viaje, carga, incidentes, POD y checklist."""
    rows = db.fetch_all(
        """
        SELECT
            v.*,
            c.razon_social AS cliente_nombre,
            c.requiere_anticipo AS cliente_requiere_anticipo,
            c.limite_credito AS cliente_limite_credito,
            veh.placa AS vehiculo_placa,
            veh.odometro_actual_km AS vehiculo_odometro_actual,
            cat.nombre AS categoria_nombre,
            cat.capacidad_max_ton AS capacidad_max_ton,
            cat.capacidad_max_m3 AS capacidad_max_m3,
            cat.categoria_licencia_requerida AS licencia_requerida,
            cat.tarifa_km_urbana,
            cat.tarifa_km_rural_ida_vuelta,
            cat.km_minimo_facturable,
            cat.recargo_mas_5h_monto,
            cat.tarifa_hora_estadia,
            cat.minutos_gracia_estadia,
            cond.nombre_completo AS conductor_nombre,
            cond.categoria_licencia AS conductor_licencia,
            dir_orig.alias_sitio AS origen_alias,
            dir_orig.calle_referencia AS origen_calle,
            dir_dest.alias_sitio AS destino_alias,
            dir_dest.calle_referencia AS destino_calle,
            dir_dest.tipo_zona AS destino_tipo_zona,
            f.numero_factura AS numero_factura
        FROM viajes v
        JOIN clientes c ON c.id_cliente = v.id_cliente
        JOIN vehiculos veh ON veh.id_vehiculo = v.id_vehiculo
        JOIN categorias_vehiculo cat ON cat.id_categoria = veh.id_categoria
        JOIN conductores cond ON cond.id_conductor = v.id_conductor
        JOIN direcciones dir_orig ON dir_orig.id_direccion = v.id_direccion_origen
        JOIN direcciones dir_dest ON dir_dest.id_direccion = v.id_direccion_destino
        LEFT JOIN facturas f ON f.id_factura = v.id_factura
        WHERE v.id_viaje = %(id_viaje)s
        """,
        {"id_viaje": id_viaje},
    )
    if not rows:
        raise DatabaseAppError(f"No se encontró el viaje #{id_viaje}.", status_code=404)

    viaje = rows[0]
    cargas = db.fetch_all(
        """
        SELECT d.*, m.nombre AS material_nombre, m.unidad_medida
        FROM detalle_carga_viaje d
        JOIN tipos_material m ON m.id_material = d.id_material
        WHERE d.id_viaje = %(id_viaje)s
        ORDER BY d.id_detalle ASC
        """,
        {"id_viaje": id_viaje},
    )
    incidentes = db.fetch_all(
        """
        SELECT * FROM incidentes_viaje
        WHERE id_viaje = %(id_viaje)s
        ORDER BY fecha_hora_inicio DESC, id_incidente DESC
        """,
        {"id_viaje": id_viaje},
    )
    evidencia_pod = db.fetch_one(
        "SELECT * FROM evidencias_entrega_pod WHERE id_viaje = %(id_viaje)s",
        {"id_viaje": id_viaje},
    )
    checklist_retorno = db.fetch_one(
        "SELECT * FROM checklist_retorno_vehiculo WHERE id_viaje = %(id_viaje)s",
        {"id_viaje": id_viaje},
    )

    actual_ton = round(sum(float(c["peso_toneladas"]) for c in cargas), 2)
    actual_m3 = round(sum(float(c["volumen_m3"]) for c in cargas), 2)
    max_ton = float(viaje["capacidad_max_ton"])
    max_m3 = float(viaje["capacidad_max_m3"])

    return {
        "viaje": viaje,
        "cargas": cargas,
        "incidentes": incidentes,
        "evidencia_pod": evidencia_pod,
        "checklist_retorno": checklist_retorno,
        "capacidad": {
            "actual_ton": actual_ton,
            "max_ton": max_ton,
            "actual_m3": actual_m3,
            "max_m3": max_m3,
            "excede_ton": actual_ton > max_ton,
            "excede_m3": actual_m3 > max_m3,
        },
    }


def calculate_viaje_tariffs(db: DBConnection, payload: dict[str, Any]) -> dict[str, Any]:
    """Calcula tarifas, recargo >5h, penalizacion por estadia y total del viaje."""
    id_vehiculo = payload.get("id_vehiculo")
    id_direccion_destino = payload.get("id_direccion_destino")
    if not id_vehiculo or not id_direccion_destino:
        raise DatabaseAppError(
            "Debes indicar id_vehiculo e id_direccion_destino para calcular tarifas.",
            status_code=400,
        )

    veh = db.fetch_one(
        """
        SELECT v.id_vehiculo, c.*
        FROM vehiculos v
        JOIN categorias_vehiculo c ON c.id_categoria = v.id_categoria
        WHERE v.id_vehiculo = %(id_vehiculo)s
        """,
        {"id_vehiculo": int(id_vehiculo)},
    )
    if not veh:
        raise DatabaseAppError("Vehículo no encontrado.", status_code=404)

    dest = get_row(db, "direcciones", int(id_direccion_destino))

    tipo_tarifa_ruta = payload.get("tipo_tarifa_ruta") or "solo_ida"
    distancia = float(payload.get("distancia_pactada_km") or 0)
    if distancia <= 0:
        raise DatabaseAppError("La distancia pactada debe ser mayor a 0.", status_code=400)

    is_rural_or_roundtrip = (
        tipo_tarifa_ruta == "ida_y_vuelta" or dest.get("tipo_zona") == "rural_retorno_vacio"
    )
    tarifa_km = float(
        veh["tarifa_km_rural_ida_vuelta"] if is_rural_or_roundtrip else veh["tarifa_km_urbana"]
    )
    km_minimo = float(veh["km_minimo_facturable"])
    km_facturables = max(distancia, km_minimo)
    subtotal_km = round(km_facturables * tarifa_km, 2)

    # Recargo > 5 horas (300 minutos netos descontando averia)
    aplica_recargo_5h = False
    monto_recargo_5h = 0.0
    minutos_averia = max(0, int(payload.get("minutos_detencion_averia") or 0))
    inicio_raw = payload.get("fecha_hora_inicio_ruta")
    fin_raw = payload.get("fecha_hora_fin_ruta")
    duracion_neta_min = None
    if inicio_raw and fin_raw:
        inicio_dt = datetime.datetime.fromisoformat(_parse_timestamp(inicio_raw))
        fin_dt = datetime.datetime.fromisoformat(_parse_timestamp(fin_raw))
        if fin_dt < inicio_dt:
            raise DatabaseAppError("La fecha fin de ruta no puede ser anterior al inicio.", status_code=400)
        total_min = (fin_dt - inicio_dt).total_seconds() / 60.0
        duracion_neta_min = max(0.0, total_min - minutos_averia)
        if duracion_neta_min > 300.0:
            aplica_recargo_5h = True
            monto_recargo_5h = round(float(veh["recargo_mas_5h_monto"]), 2)

    # Estadia excedente respecto a minutos_gracia_estadia
    minutos_estadia_excedente = 0
    monto_penalizacion_estadia = 0.0
    llegada_raw = payload.get("fecha_hora_llegada_destino")
    liberacion_raw = payload.get("fecha_hora_liberacion_vehiculo")
    if llegada_raw and liberacion_raw:
        llegada_dt = datetime.datetime.fromisoformat(_parse_timestamp(llegada_raw))
        liberacion_dt = datetime.datetime.fromisoformat(_parse_timestamp(liberacion_raw))
        if liberacion_dt < llegada_dt:
            raise DatabaseAppError(
                "La hora de liberación del vehículo no puede ser anterior a la llegada.",
                status_code=400,
            )
        stay_min = (liberacion_dt - llegada_dt).total_seconds() / 60.0
        gracia = int(veh["minutos_gracia_estadia"])
        minutos_estadia_excedente = max(0, int(round(stay_min - gracia)))
        monto_penalizacion_estadia = round(
            (minutos_estadia_excedente / 60.0) * float(veh["tarifa_hora_estadia"]),
            2,
        )

    monto_falso_flete = round(max(0.0, float(payload.get("monto_falso_flete") or 0.0)), 2)
    total_viaje = round(
        subtotal_km + monto_recargo_5h + monto_penalizacion_estadia + monto_falso_flete,
        2,
    )

    return {
        "tarifa_km_aplicada": round(tarifa_km, 2),
        "km_facturables": round(km_facturables, 2),
        "km_minimo_aplicado": distancia < km_minimo,
        "subtotal_km": subtotal_km,
        "duracion_neta_min": round(duracion_neta_min, 1) if duracion_neta_min is not None else None,
        "aplica_recargo_5h": aplica_recargo_5h,
        "monto_recargo_5h": monto_recargo_5h,
        "minutos_estadia_excedente": minutos_estadia_excedente,
        "monto_penalizacion_estadia": monto_penalizacion_estadia,
        "monto_falso_flete": monto_falso_flete,
        "total_viaje": total_viaje,
    }


def list_facturas_enriched(db: DBConnection) -> list[dict[str, Any]]:
    """Lista facturas con nombre de cliente y cantidad de viajes asociados."""
    return db.fetch_all(
        """
        SELECT
            f.*,
            c.razon_social AS cliente_nombre,
            c.identificacion_fiscal AS cliente_ruc,
            (SELECT COUNT(*) FROM viajes v WHERE v.id_factura = f.id_factura) AS cantidad_viajes
        FROM facturas f
        JOIN clientes c ON c.id_cliente = f.id_cliente
        ORDER BY f.id_factura DESC
        """
    )


def generar_factura_desde_viajes(db: DBConnection, payload: dict[str, Any]) -> dict[str, Any]:
    """Crea una factura agrupando viajes elegibles de un cliente y los marca como facturados."""
    id_cliente = int(payload.get("id_cliente") or 0)
    viaje_ids = [int(v) for v in (payload.get("viaje_ids") or [])]
    numero_factura = str(payload.get("numero_factura") or "").strip()
    fecha_emision = _parse_date(payload.get("fecha_emision") or datetime.date.today().isoformat())
    estado_pago = str(payload.get("estado_pago") or "pendiente").strip()

    if not id_cliente:
        raise DatabaseAppError("Debes seleccionar un cliente.", status_code=400)
    if not viaje_ids:
        raise DatabaseAppError("Debes seleccionar al menos un viaje para facturar.", status_code=400)
    if not numero_factura:
        raise DatabaseAppError("El número de factura es obligatorio.", status_code=400)
    if estado_pago not in {"pendiente", "pagada", "anulada"}:
        raise DatabaseAppError("Estado de pago inválido.", status_code=400)

    get_row(db, "clientes", id_cliente)

    viajes_seleccionados: list[dict[str, Any]] = []
    for vid in viaje_ids:
        v = get_row(db, "viajes", vid)
        if int(v["id_cliente"]) != id_cliente:
            raise DatabaseAppError(
                f"El viaje #{vid} pertenece a otro cliente y no puede incluirse en esta factura.",
                status_code=400,
            )
        if v["id_factura"] is not None:
            raise DatabaseAppError(
                f"El viaje #{vid} ya está asociado a la factura #{v['id_factura']}.",
                status_code=409,
            )
        if v["estado"] not in {"entregado", "falso_flete"}:
            raise DatabaseAppError(
                f"El viaje #{vid} está en estado '{v['estado']}'. Solo se facturan viajes 'entregado' o 'falso_flete'.",
                status_code=400,
            )
        viajes_seleccionados.append(v)

    subtotal_fletes = round(
        sum(float(v["subtotal_km"]) + float(v["monto_falso_flete"]) for v in viajes_seleccionados),
        2,
    )
    total_recargos_5h = round(sum(float(v["monto_recargo_5h"]) for v in viajes_seleccionados), 2)
    total_penalizaciones = round(
        sum(float(v["monto_penalizacion_estadia"]) for v in viajes_seleccionados),
        2,
    )
    total_general = round(subtotal_fletes + total_recargos_5h + total_penalizaciones, 2)

    id_factura = db.next_id("facturas", "id_factura")
    db.execute(
        """
        INSERT INTO facturas (
            id_factura, id_cliente, numero_factura, fecha_emision,
            subtotal_fletes, total_recargos_5h, total_penalizaciones, total_general, estado_pago
        ) VALUES (
            %(id_factura)s, %(id_cliente)s, %(numero_factura)s, %(fecha_emision)s,
            %(subtotal_fletes)s, %(total_recargos_5h)s, %(total_penalizaciones)s, %(total_general)s, %(estado_pago)s
        )
        """,
        {
            "id_factura": id_factura,
            "id_cliente": id_cliente,
            "numero_factura": numero_factura,
            "fecha_emision": fecha_emision,
            "subtotal_fletes": subtotal_fletes,
            "total_recargos_5h": total_recargos_5h,
            "total_penalizaciones": total_penalizaciones,
            "total_general": total_general,
            "estado_pago": estado_pago,
        },
    )

    for v in viajes_seleccionados:
        db.execute(
            """
            UPDATE viajes
            SET id_factura = %(id_factura)s, estado = 'facturado'
            WHERE id_viaje = %(id_viaje)s
            """,
            {"id_factura": id_factura, "id_viaje": v["id_viaje"]},
        )

    factura = get_row(db, "facturas", id_factura)
    return {
        "factura": factura,
        "viajes_vinculados": [v["id_viaje"] for v in viajes_seleccionados],
    }


def get_dashboard_summary(db: DBConnection) -> dict[str, Any]:
    """Calcula KPIs, conteos por tabla, pipeline de viajes y alertas operativas."""
    table_counts: dict[str, int] = {}
    for tname in TABLE_ORDER:
        table_counts[tname] = int(db.fetch_scalar(f"SELECT COUNT(*) FROM {tname}") or 0)

    estados_rows = db.fetch_all("SELECT estado, COUNT(*) AS cantidad FROM viajes GROUP BY estado")
    viajes_por_estado = {r["estado"]: int(r["cantidad"]) for r in estados_rows}

    veh_rows = db.fetch_all("SELECT estado, COUNT(*) AS cantidad FROM vehiculos GROUP BY estado")
    vehiculos_por_estado = {r["estado"]: int(r["cantidad"]) for r in veh_rows}

    fact_totals = db.fetch_one(
        """
        SELECT
            COALESCE(SUM(CASE WHEN estado_pago <> 'anulada' THEN total_general ELSE 0 END), 0) AS total_facturado,
            COALESCE(SUM(CASE WHEN estado_pago = 'pendiente' THEN total_general ELSE 0 END), 0) AS por_cobrar,
            COALESCE(SUM(CASE WHEN estado_pago = 'pagada' THEN total_general ELSE 0 END), 0) AS cobrado
        FROM facturas
        """
    ) or {"total_facturado": 0.0, "por_cobrar": 0.0, "cobrado": 0.0}

    incidentes_abiertos = int(
        db.fetch_scalar("SELECT COUNT(*) FROM incidentes_viaje WHERE fecha_hora_resolucion IS NULL") or 0
    )

    alertas: list[dict[str, str]] = []
    today = datetime.date.today()
    soon = today + datetime.timedelta(days=30)

    conductores = db.fetch_all("SELECT * FROM conductores")
    for cond in conductores:
        venc = datetime.date.fromisoformat(str(cond["vencimiento_licencia"])[:10])
        if venc < today:
            alertas.append(
                {
                    "nivel": "danger",
                    "categoria": "Licencia vencida",
                    "mensaje": f"{cond['nombre_completo']} ({cond['categoria_licencia']}) venció el {venc.isoformat()}.",
                }
            )
        elif venc <= soon:
            alertas.append(
                {
                    "nivel": "warning",
                    "categoria": "Licencia por vencer",
                    "mensaje": f"{cond['nombre_completo']} vence el {venc.isoformat()}.",
                }
            )

    vehiculos_alerta = db.fetch_all(
        "SELECT * FROM vehiculos WHERE limpieza_verificada = %(clean)s OR estado IN ('mantenimiento', 'fuera_servicio')",
        {"clean": False},
    )
    for veh in vehiculos_alerta:
        motivo = []
        if not veh["limpieza_verificada"]:
            motivo.append("limpieza pendiente")
        if veh["estado"] in {"mantenimiento", "fuera_servicio"}:
            motivo.append(f"estado {veh['estado']}")
        alertas.append(
            {
                "nivel": "warning",
                "categoria": "Flota",
                "mensaje": fVehMessage(veh["placa"], motivo),
            }
        )

    inc_abiertos = db.fetch_all(
        """
        SELECT i.id_incidente, i.id_viaje, i.tipo_incidente, i.descripcion
        FROM incidentes_viaje i
        WHERE i.fecha_hora_resolucion IS NULL
        ORDER BY i.id_incidente DESC
        """
    )
    for inc in inc_abiertos:
        alertas.append(
            {
                "nivel": "danger",
                "categoria": f"Incidente abierto · Viaje #{inc['id_viaje']}",
                "mensaje": f"{inc['tipo_incidente']}: {inc['descripcion']}",
            }
        )

    anticipos_pend = db.fetch_all(
        """
        SELECT v.id_viaje, c.razon_social
        FROM viajes v
        JOIN clientes c ON c.id_cliente = v.id_cliente
        WHERE c.requiere_anticipo = %(req)s
          AND v.anticipo_pagado = %(paid)s
          AND v.estado IN ('programado', 'en_transito')
        """,
        {"req": True, "paid": False},
    )
    for ant in anticipos_pend:
        alertas.append(
            {
                "nivel": "warning",
                "categoria": f"Anticipo pendiente · Viaje #{ant['id_viaje']}",
                "mensaje": f"{ant['razon_social']} requiere anticipo confirmado.",
            }
        )

    viajes_recientes = list_viajes_enriched(db)[:6]

    return {
        "table_counts": table_counts,
        "kpis": {
            "viajes_totales": table_counts["viajes"],
            "viajes_activos": viajes_por_estado.get("programado", 0) + viajes_por_estado.get("en_transito", 0),
            "viajes_en_transito": viajes_por_estado.get("en_transito", 0),
            "vehiculos_disponibles": vehiculos_por_estado.get("disponible", 0),
            "vehiculos_totales": table_counts["vehiculos"],
            "conductores_activos": sum(1 for c in conductores if c["estado"] == "activo"),
            "conductores_totales": table_counts["conductores"],
            "incidentes_abiertos": incidentes_abiertos,
            "total_facturado": round(float(fact_totals["total_facturado"]), 2),
            "por_cobrar": round(float(fact_totals["por_cobrar"]), 2),
            "cobrado": round(float(fact_totals["cobrado"]), 2),
        },
        "viajes_por_estado": viajes_por_estado,
        "vehiculos_por_estado": vehiculos_por_estado,
        "alertas": alertas,
        "viajes_recientes": viajes_recientes,
    }


def fVehMessage(placa: str, motivos: list[str]) -> str:
    return f"Unidad {placa}: {', '.join(motivos)}."


def save_env_config(
    db_mode: str,
    host: str,
    port: int,
    database: str,
    user: str,
    password: str,
    database_url: str = "",
) -> dict[str, Any]:
    """Guarda configuracion local en .env validando ausencia de saltos de linea."""
    if db_mode not in {"auto", "postgres", "demo"}:
        raise DatabaseAppError("DB_MODE debe ser auto, postgres o demo.", status_code=400)

    def _clean_line(val: str) -> str:
        return val.replace("\r", "").replace("\n", "").strip()

    from dotenv import set_key

    from .config import get_settings

    effective_password = password if password != "" else get_settings().pgpassword
    clean_password = effective_password.replace("\r", "").replace("\n", "")
    cleaned_url = _clean_line(database_url)

    ENV_FILE.write_text("", encoding="utf-8")
    set_key(str(ENV_FILE), "DB_MODE", db_mode, quote_mode="never")
    set_key(str(ENV_FILE), "PGHOST", _clean_line(host) or "localhost", quote_mode="never")
    set_key(str(ENV_FILE), "PGPORT", str(int(port)), quote_mode="never")
    set_key(str(ENV_FILE), "PGDATABASE", _clean_line(database) or "tucarga_plus", quote_mode="never")
    set_key(str(ENV_FILE), "PGUSER", _clean_line(user) or "postgres", quote_mode="never")
    set_key(str(ENV_FILE), "PGPASSWORD", clean_password, quote_mode="always")
    if cleaned_url:
        set_key(str(ENV_FILE), "DATABASE_URL", cleaned_url, quote_mode="always")
    set_key(str(ENV_FILE), "APP_HOST", "127.0.0.1", quote_mode="never")
    set_key(str(ENV_FILE), "APP_PORT", "8000", quote_mode="never")
    reload_env()
    return {"saved": True, "path": str(ENV_FILE)}

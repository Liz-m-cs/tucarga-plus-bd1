"""Metadatos canonicos de las 12 tablas de TuCarga+ basados en DDL.sql."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class ColumnSpec:
    """Especificacion tipada de una columna para validacion y serializacion."""

    name: str
    kind: str  # int, float, str, bool, date, timestamp
    required: bool = False
    nullable: bool = True
    default: Any = None
    choices: tuple[str, ...] = ()


@dataclass(frozen=True)
class TableSpec:
    """Definicion de metadatos de una tabla del esquema TuCarga+."""

    name: str
    pk: str
    label: str
    order_by: str
    columns: tuple[ColumnSpec, ...]
    defaults_on_create: dict[str, Any] = field(default_factory=dict)

    @property
    def col_map(self) -> dict[str, ColumnSpec]:
        return {c.name: c for c in self.columns}

    @property
    def bool_cols(self) -> set[str]:
        return {c.name for c in self.columns if c.kind == "bool"}

    @property
    def writable_columns(self) -> tuple[ColumnSpec, ...]:
        return tuple(c for c in self.columns if c.name != self.pk)


TABLES: dict[str, TableSpec] = {
    "clientes": TableSpec(
        name="clientes",
        pk="id_cliente",
        label="Clientes",
        order_by="id_cliente ASC",
        columns=(
            ColumnSpec("id_cliente", "int", nullable=False),
            ColumnSpec("identificacion_fiscal", "str", required=True, nullable=False),
            ColumnSpec("razon_social", "str", required=True, nullable=False),
            ColumnSpec("telefono", "str", required=True, nullable=False),
            ColumnSpec("correo", "str", required=False, nullable=True),
            ColumnSpec("limite_credito", "float", required=False, nullable=False, default=0.0),
            ColumnSpec("requiere_anticipo", "bool", required=False, nullable=False, default=True),
            ColumnSpec("activo", "bool", required=False, nullable=False, default=True),
        ),
    ),
    "direcciones": TableSpec(
        name="direcciones",
        pk="id_direccion",
        label="Direcciones y Sitios",
        order_by="id_direccion ASC",
        columns=(
            ColumnSpec("id_direccion", "int", nullable=False),
            ColumnSpec("id_cliente", "int", required=True, nullable=False),
            ColumnSpec("alias_sitio", "str", required=True, nullable=False),
            ColumnSpec("tipo_zona", "str", required=True, nullable=False, choices=("urbana", "rural_retorno_vacio")),
            ColumnSpec("calle_referencia", "str", required=True, nullable=False),
            ColumnSpec("restricciones_acceso", "str", required=False, nullable=True),
            ColumnSpec("latitud", "float", required=False, nullable=True),
            ColumnSpec("longitud", "float", required=False, nullable=True),
        ),
    ),
    "categorias_vehiculo": TableSpec(
        name="categorias_vehiculo",
        pk="id_categoria",
        label="Categorías de Vehículo",
        order_by="id_categoria ASC",
        columns=(
            ColumnSpec("id_categoria", "int", nullable=False),
            ColumnSpec("nombre", "str", required=True, nullable=False),
            ColumnSpec("capacidad_max_ton", "float", required=True, nullable=False),
            ColumnSpec("capacidad_max_m3", "float", required=True, nullable=False),
            ColumnSpec("categoria_licencia_requerida", "str", required=True, nullable=False),
            ColumnSpec("tarifa_km_urbana", "float", required=True, nullable=False),
            ColumnSpec("tarifa_km_rural_ida_vuelta", "float", required=True, nullable=False),
            ColumnSpec("km_minimo_facturable", "float", required=True, nullable=False),
            ColumnSpec("recargo_mas_5h_monto", "float", required=False, nullable=False, default=0.0),
            ColumnSpec("tarifa_hora_estadia", "float", required=False, nullable=False, default=0.0),
            ColumnSpec("minutos_gracia_estadia", "int", required=False, nullable=False, default=45),
        ),
    ),
    "vehiculos": TableSpec(
        name="vehiculos",
        pk="id_vehiculo",
        label="Vehículos",
        order_by="id_vehiculo ASC",
        columns=(
            ColumnSpec("id_vehiculo", "int", nullable=False),
            ColumnSpec("id_categoria", "int", required=True, nullable=False),
            ColumnSpec("placa", "str", required=True, nullable=False),
            ColumnSpec("odometro_actual_km", "float", required=True, nullable=False),
            ColumnSpec("limpieza_verificada", "bool", required=False, nullable=False, default=True),
            ColumnSpec(
                "estado",
                "str",
                required=True,
                nullable=False,
                choices=("disponible", "en_transito", "mantenimiento", "fuera_servicio"),
            ),
        ),
    ),
    "conductores": TableSpec(
        name="conductores",
        pk="id_conductor",
        label="Conductores",
        order_by="id_conductor ASC",
        columns=(
            ColumnSpec("id_conductor", "int", nullable=False),
            ColumnSpec("documento_identidad", "str", required=True, nullable=False),
            ColumnSpec("nombre_completo", "str", required=True, nullable=False),
            ColumnSpec("numero_licencia", "str", required=True, nullable=False),
            ColumnSpec("categoria_licencia", "str", required=True, nullable=False),
            ColumnSpec("vencimiento_licencia", "date", required=True, nullable=False),
            ColumnSpec("horas_conduccion_acumuladas", "float", required=False, nullable=False, default=0.0),
            ColumnSpec("estado", "str", required=True, nullable=False, choices=("activo", "suspendido", "inactivo")),
        ),
    ),
    "tipos_material": TableSpec(
        name="tipos_material",
        pk="id_material",
        label="Tipos de Material",
        order_by="id_material ASC",
        columns=(
            ColumnSpec("id_material", "int", nullable=False),
            ColumnSpec("nombre", "str", required=True, nullable=False),
            ColumnSpec("unidad_medida", "str", required=True, nullable=False),
        ),
    ),
    "facturas": TableSpec(
        name="facturas",
        pk="id_factura",
        label="Facturas",
        order_by="id_factura DESC",
        columns=(
            ColumnSpec("id_factura", "int", nullable=False),
            ColumnSpec("id_cliente", "int", required=True, nullable=False),
            ColumnSpec("numero_factura", "str", required=True, nullable=False),
            ColumnSpec("fecha_emision", "date", required=True, nullable=False),
            ColumnSpec("subtotal_fletes", "float", required=False, nullable=False, default=0.0),
            ColumnSpec("total_recargos_5h", "float", required=False, nullable=False, default=0.0),
            ColumnSpec("total_penalizaciones", "float", required=False, nullable=False, default=0.0),
            ColumnSpec("total_general", "float", required=True, nullable=False),
            ColumnSpec("estado_pago", "str", required=True, nullable=False, choices=("pendiente", "pagada", "anulada")),
        ),
    ),
    "viajes": TableSpec(
        name="viajes",
        pk="id_viaje",
        label="Viajes",
        order_by="id_viaje DESC",
        columns=(
            ColumnSpec("id_viaje", "int", nullable=False),
            ColumnSpec("id_cliente", "int", required=True, nullable=False),
            ColumnSpec("id_vehiculo", "int", required=True, nullable=False),
            ColumnSpec("id_conductor", "int", required=True, nullable=False),
            ColumnSpec("id_direccion_origen", "int", required=True, nullable=False),
            ColumnSpec("id_direccion_destino", "int", required=True, nullable=False),
            ColumnSpec("id_factura", "int", required=False, nullable=True),
            ColumnSpec("id_viaje_anterior_backhaul", "int", required=False, nullable=True),
            ColumnSpec(
                "estado",
                "str",
                required=True,
                nullable=False,
                choices=("cotizado", "programado", "en_transito", "entregado", "falso_flete", "facturado", "cancelado"),
            ),
            ColumnSpec("tipo_tarifa_ruta", "str", required=True, nullable=False, choices=("solo_ida", "ida_y_vuelta")),
            ColumnSpec("porcentaje_anticipo", "float", required=False, nullable=True),
            ColumnSpec("anticipo_pagado", "bool", required=False, nullable=False, default=False),
            ColumnSpec("tarifa_km_aplicada", "float", required=True, nullable=False),
            ColumnSpec("distancia_pactada_km", "float", required=True, nullable=False),
            ColumnSpec("odometro_inicio", "float", required=False, nullable=True),
            ColumnSpec("odometro_fin", "float", required=False, nullable=True),
            ColumnSpec("fecha_hora_inicio_ruta", "timestamp", required=False, nullable=True),
            ColumnSpec("fecha_hora_fin_ruta", "timestamp", required=False, nullable=True),
            ColumnSpec("minutos_detencion_averia", "int", required=False, nullable=False, default=0),
            ColumnSpec("fecha_hora_llegada_destino", "timestamp", required=False, nullable=True),
            ColumnSpec("fecha_hora_liberacion_vehiculo", "timestamp", required=False, nullable=True),
            ColumnSpec("minutos_estadia_excedente", "int", required=False, nullable=False, default=0),
            ColumnSpec("monto_penalizacion_estadia", "float", required=False, nullable=False, default=0.0),
            ColumnSpec("monto_falso_flete", "float", required=False, nullable=False, default=0.0),
            ColumnSpec("subtotal_km", "float", required=False, nullable=False, default=0.0),
            ColumnSpec("aplica_recargo_5h", "bool", required=False, nullable=False, default=False),
            ColumnSpec("monto_recargo_5h", "float", required=False, nullable=False, default=0.0),
            ColumnSpec("total_viaje", "float", required=False, nullable=False, default=0.0),
        ),
    ),
    "detalle_carga_viaje": TableSpec(
        name="detalle_carga_viaje",
        pk="id_detalle",
        label="Detalle de Carga",
        order_by="id_detalle ASC",
        columns=(
            ColumnSpec("id_detalle", "int", nullable=False),
            ColumnSpec("id_viaje", "int", required=True, nullable=False),
            ColumnSpec("id_material", "int", required=True, nullable=False),
            ColumnSpec("cantidad", "float", required=True, nullable=False),
            ColumnSpec("peso_toneladas", "float", required=True, nullable=False),
            ColumnSpec("volumen_m3", "float", required=True, nullable=False),
            ColumnSpec("observaciones", "str", required=False, nullable=True),
        ),
    ),
    "incidentes_viaje": TableSpec(
        name="incidentes_viaje",
        pk="id_incidente",
        label="Incidentes de Viaje",
        order_by="id_incidente DESC",
        columns=(
            ColumnSpec("id_incidente", "int", nullable=False),
            ColumnSpec("id_viaje", "int", required=True, nullable=False),
            ColumnSpec(
                "tipo_incidente",
                "str",
                required=True,
                nullable=False,
                choices=("averia_mecanica", "desvio_ruta", "acceso_bloqueado"),
            ),
            ColumnSpec("fecha_hora_inicio", "timestamp", required=True, nullable=False),
            ColumnSpec("fecha_hora_resolucion", "timestamp", required=False, nullable=True),
            ColumnSpec("descripcion", "str", required=True, nullable=False),
        ),
    ),
    "evidencias_entrega_pod": TableSpec(
        name="evidencias_entrega_pod",
        pk="id_evidencia",
        label="Evidencias POD",
        order_by="id_evidencia DESC",
        columns=(
            ColumnSpec("id_evidencia", "int", nullable=False),
            ColumnSpec("id_viaje", "int", required=True, nullable=False),
            ColumnSpec("url_foto_guia_sellada", "str", required=True, nullable=False),
            ColumnSpec("url_foto_descarga_obra", "str", required=False, nullable=True),
            ColumnSpec("nombre_receptor_obra", "str", required=True, nullable=False),
            ColumnSpec("documento_receptor", "str", required=False, nullable=True),
            ColumnSpec("fecha_hora_registro", "timestamp", required=True, nullable=False),
            ColumnSpec("latitud_gps", "float", required=False, nullable=True),
            ColumnSpec("longitud_gps", "float", required=False, nullable=True),
        ),
    ),
    "checklist_retorno_vehiculo": TableSpec(
        name="checklist_retorno_vehiculo",
        pk="id_checklist",
        label="Checklist de Retorno",
        order_by="id_checklist DESC",
        columns=(
            ColumnSpec("id_checklist", "int", nullable=False),
            ColumnSpec("id_viaje", "int", required=True, nullable=False),
            ColumnSpec("id_vehiculo", "int", required=True, nullable=False),
            ColumnSpec("tolva_limpia", "bool", required=True, nullable=False),
            ColumnSpec("sin_danos_maquinaria_cliente", "bool", required=True, nullable=False),
            ColumnSpec("observaciones_retorno", "str", required=False, nullable=True),
            ColumnSpec("fecha_hora_inspeccion", "timestamp", required=True, nullable=False),
        ),
    ),
}

TABLE_ORDER: tuple[str, ...] = tuple(TABLES.keys())

ALL_BOOL_COLUMNS: set[str] = {
    col.name
    for spec in TABLES.values()
    for col in spec.columns
    if col.kind == "bool"
}

"""Pruebas automatizadas para la API y reglas de negocio de TuCarga+."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient


@pytest.fixture(autouse=True)
def isolated_demo_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Aisla cada prueba usando una base SQLite demo temporal."""
    demo_file = tmp_path / "test_demo.sqlite3"
    monkeypatch.setenv("DB_MODE", "demo")
    import backend.config as cfg
    import backend.db as db_mod

    monkeypatch.setattr(cfg, "DEMO_DB_FILE", demo_file)
    monkeypatch.setattr(db_mod, "DEMO_DB_FILE", demo_file)
    monkeypatch.setattr(cfg, "reload_env", lambda: None)
    db_mod.ensure_demo_db(reset=True)
    yield


@pytest.fixture()
def client() -> TestClient:
    from backend.main import app

    return TestClient(app)


def test_frontend_and_static_assets_served(client: TestClient) -> None:
    res = client.get("/")
    assert res.status_code == 200
    assert "TuCarga" in res.text

    for asset in [
        "/static/styles.css",
        "/static/js/api.js",
        "/static/js/ui.js",
        "/static/js/app.js",
        "/static/js/views/dashboard.js",
        "/static/js/views/viajes.js",
        "/static/js/views/facturas.js",
        "/static/js/views/catalogos.js",
        "/static/js/views/conexion.js",
    ]:
        r = client.get(asset)
        assert r.status_code == 200, f"Fallo al servir {asset}"


def test_enriched_views_and_incident_checklist_crud(client: TestClient) -> None:
    viajes = client.get("/api/viajes-enriquecidos").json()
    assert len(viajes) == 6
    assert "cliente_nombre" in viajes[0]
    assert "vehiculo_placa" in viajes[0]

    facturas = client.get("/api/facturas-enriquecidas").json()
    assert len(facturas) == 2
    assert "cliente_nombre" in facturas[0]

    # Crear incidente en viaje #5
    inc = client.post(
        "/api/tables/incidentes_viaje",
        json={
            "id_viaje": 5,
            "tipo_incidente": "desvio_ruta",
            "fecha_hora_inicio": "2026-12-01 08:00",
            "descripcion": "Desvío por obra municipal.",
        },
    )
    assert inc.status_code == 201
    inc_id = inc.json()["id_incidente"]

    # Resolver incidente
    res_inc = client.put(
        f"/api/tables/incidentes_viaje/{inc_id}",
        json={"fecha_hora_resolucion": "2026-12-01 09:00"},
    )
    assert res_inc.status_code == 200
    assert res_inc.json()["fecha_hora_resolucion"] == "2026-12-01 09:00:00"

    # Crear checklist de retorno en viaje #4
    chk = client.post(
        "/api/tables/checklist_retorno_vehiculo",
        json={
            "id_viaje": 4,
            "id_vehiculo": 2,
            "tolva_limpia": True,
            "sin_danos_maquinaria_cliente": True,
            "observaciones_retorno": "Todo correcto.",
            "fecha_hora_inspeccion": "2026-12-01 15:30",
        },
    )
    assert chk.status_code == 201
    assert chk.json()["tolva_limpia"] is True


def test_schema_has_all_12_tables_and_seed_data(client: TestClient) -> None:
    meta = client.get("/api/meta/schema")
    assert meta.status_code == 200
    order = meta.json()["order"]
    assert len(order) == 12
    assert set(order) == {
        "clientes",
        "direcciones",
        "categorias_vehiculo",
        "vehiculos",
        "conductores",
        "tipos_material",
        "facturas",
        "viajes",
        "detalle_carga_viaje",
        "incidentes_viaje",
        "evidencias_entrega_pod",
        "checklist_retorno_vehiculo",
    }

    dash = client.get("/api/dashboard")
    assert dash.status_code == 200
    data = dash.json()
    assert data["schema_ready"] is True
    assert data["table_counts"]["clientes"] == 4
    assert data["table_counts"]["viajes"] == 6
    assert data["kpis"]["incidentes_abiertos"] == 1


def test_crud_all_tables_and_pk_autogeneration(client: TestClient) -> None:
    # Crear cliente sin id_cliente -> backend genera ID = 5
    res = client.post(
        "/api/tables/clientes",
        json={
            "identificacion_fiscal": "20999888777",
            "razon_social": "Minera Nueva Esperanza S.A.",
            "telefono": "+51 999 000 111",
            "correo": "ops@esperanza.pe",
            "limite_credito": 50000,
            "requiere_anticipo": True,
            "activo": True,
        },
    )
    assert res.status_code == 201
    cli = res.json()
    assert cli["id_cliente"] == 5

    # Actualizar cliente
    upd = client.put(f"/api/tables/clientes/{cli['id_cliente']}", json={"limite_credito": 65000})
    assert upd.status_code == 200
    assert upd.json()["limite_credito"] == 65000.0

    # Crear material y eliminar
    mat = client.post("/api/tables/tipos_material", json={"nombre": "Cal Hidratada", "unidad_medida": "bolsas"})
    assert mat.status_code == 201
    mat_id = mat.json()["id_material"]
    assert client.delete(f"/api/tables/tipos_material/{mat_id}").status_code == 200


def test_constraints_enforced_cleanly(client: TestClient) -> None:
    # 1. CHECK constraint: porcentaje_anticipo fuera de [50, 100]
    bad_trip = client.post(
        "/api/tables/viajes",
        json={
            "id_cliente": 1,
            "id_vehiculo": 1,
            "id_conductor": 2,
            "id_direccion_origen": 1,
            "id_direccion_destino": 2,
            "estado": "cotizado",
            "tipo_tarifa_ruta": "solo_ida",
            "porcentaje_anticipo": 25,
            "tarifa_km_aplicada": 8.5,
            "distancia_pactada_km": 20,
        },
    )
    assert bad_trip.status_code == 400
    assert "CHECK" in bad_trip.json()["error"]

    # 2. UNIQUE constraint: evidencia POD duplicada para viaje #1
    dup_pod = client.post(
        "/api/tables/evidencias_entrega_pod",
        json={
            "id_viaje": 1,
            "url_foto_guia_sellada": "https://example.com/g.jpg",
            "nombre_receptor_obra": "Juan Pérez",
            "fecha_hora_registro": "2026-12-01 10:00:00",
        },
    )
    assert dup_pod.status_code == 409

    # 3. FOREIGN KEY protection: no eliminar cliente #1 que tiene viajes/direcciones
    del_cli = client.delete("/api/tables/clientes/1")
    assert del_cli.status_code == 409


def test_tariff_calculator_rules(client: TestClient) -> None:
    # Viaje con ruta > 5h pero averia descuenta minutos para quedar bajo 5h, y estadia excedente
    calc = client.post(
        "/api/viajes/calcular-tarifas",
        json={
            "id_vehiculo": 1,  # Volquete 15 m3: urbana=8.50, rural=12.20, min_km=20, recargo5h=180, estadia=95/h, gracia=45
            "id_direccion_destino": 2,  # urbana
            "tipo_tarifa_ruta": "solo_ida",
            "distancia_pactada_km": 15,  # menor que km_minimo 20 -> factura 20 km = 170
            "fecha_hora_inicio_ruta": "2026-12-01 07:00",
            "fecha_hora_fin_ruta": "2026-12-01 12:20",  # 320 min total
            "minutos_detencion_averia": 30,  # 290 min netos (< 300 -> NO recargo 5h)
            "fecha_hora_llegada_destino": "2026-12-01 09:00",
            "fecha_hora_liberacion_vehiculo": "2026-12-01 10:45",  # 105 min - 45 gracia = 60 min -> 95.00
            "monto_falso_flete": 0,
        },
    )
    assert calc.status_code == 200
    body = calc.json()
    assert body["km_facturables"] == 20.0
    assert body["subtotal_km"] == 170.0
    assert body["aplica_recargo_5h"] is False
    assert body["monto_recargo_5h"] == 0.0
    assert body["minutos_estadia_excedente"] == 60
    assert body["monto_penalizacion_estadia"] == 95.0
    assert body["total_viaje"] == 265.0


def test_batch_invoice_generation_and_expediente(client: TestClient) -> None:
    # Viaje #3 esta en estado 'entregado' y sin id_factura (cliente 1)
    exp = client.get("/api/viajes/3/expediente")
    assert exp.status_code == 200
    assert exp.json()["viaje"]["estado"] == "entregado"
    assert exp.json()["capacidad"]["actual_ton"] == 20.3

    gen = client.post(
        "/api/facturas/generar",
        json={
            "id_cliente": 1,
            "viaje_ids": [3],
            "numero_factura": "F001-000999",
            "fecha_emision": "2026-12-01",
            "estado_pago": "pendiente",
        },
    )
    assert gen.status_code == 201
    fact = gen.json()["factura"]
    assert fact["total_general"] == 303.67

    # Viaje #3 ahora debe estar facturado
    v3 = client.get("/api/tables/viajes/3").json()
    assert v3["estado"] == "facturado"
    assert v3["id_factura"] == fact["id_factura"]

    # Intentar volver a facturar viaje #3 debe fallar con 409
    dup = client.post(
        "/api/facturas/generar",
        json={
            "id_cliente": 1,
            "viaje_ids": [3],
            "numero_factura": "F001-001000",
            "fecha_emision": "2026-12-01",
        },
    )
    assert dup.status_code == 409


def test_db_settings_maintenance_dsn() -> None:
    from backend.config import DBSettings

    s1 = DBSettings("postgres", "", "localhost", 5432, "tucarga_plus", "postgres", "secret", "127.0.0.1", 8000)
    assert s1.target_database_name() == "tucarga_plus"
    assert s1.build_postgres_dsn() == "postgresql://postgres:secret@localhost:5432/tucarga_plus"
    assert s1.build_postgres_dsn(dbname_override="postgres") == "postgresql://postgres:secret@localhost:5432/postgres"

    s2 = DBSettings("postgres", "postgresql://postgres:secret@localhost:5432/mi_bd", "localhost", 5432, "x", "postgres", "", "127.0.0.1", 8000)
    assert s2.target_database_name() == "mi_bd"
    assert s2.build_postgres_dsn(dbname_override="postgres") == "postgresql://postgres:secret@localhost:5432/postgres"


def test_spanish_missing_database_detection(monkeypatch: pytest.MonkeyPatch) -> None:
    import psycopg
    import backend.db as db_mod

    class DummyConn:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_connect(dsn: str, **kwargs):
        if dsn.endswith("/tucarga_plus"):
            raise psycopg.OperationalError("FATAL: no existe la base de datos tucarga_plus")
        return DummyConn()

    monkeypatch.setattr(db_mod.psycopg, "connect", fake_connect)
    res = db_mod.test_custom_postgres("localhost", 5432, "tucarga_plus", "postgres", "ok")
    assert res["connected"] is False
    assert res["db_missing"] is True
    assert res["server_reachable"] is True

"""Aplicacion FastAPI principal de TuCarga+: API REST + Frontend SPA."""

from __future__ import annotations

from dataclasses import asdict
from pathlib import Path
from typing import Any

from fastapi import Body, FastAPI, Query, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import BASE_DIR
from .db import (
    DatabaseAppError,
    ensure_demo_db,
    get_db,
    get_engine_status,
    initialize_postgres_schema,
    test_custom_postgres,
)
from .schema_meta import TABLE_ORDER, TABLES
from .services import (
    calculate_viaje_tariffs,
    create_row,
    delete_row,
    generar_factura_desde_viajes,
    get_dashboard_summary,
    get_row,
    get_viaje_expediente,
    list_facturas_enriched,
    list_rows,
    list_viajes_enriched,
    save_env_config,
    update_row,
)

FRONTEND_DIR = Path(BASE_DIR) / "frontend"

app = FastAPI(
    title="TuCarga+ API & Control Tower",
    description="Frontend operativo y API REST sobre el esquema PostgreSQL de TuCarga+ (Base de Datos I).",
    version="1.0.0",
)


@app.exception_handler(DatabaseAppError)
async def database_app_error_handler(_request: Request, exc: DatabaseAppError) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.message, "detail": exc.detail},
    )


@app.get("/api/health")
def api_health() -> dict[str, Any]:
    status = get_engine_status()
    return {"status": "ok", "database": asdict(status)}


@app.get("/api/db/status")
def api_db_status() -> dict[str, Any]:
    return asdict(get_engine_status())


@app.post("/api/db/test")
def api_db_test(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    from .config import get_settings

    pwd = str(payload.get("password", ""))
    db_url = str(payload.get("database_url", ""))
    if pwd == "" and not db_url:
        pwd = get_settings().pgpassword
    return test_custom_postgres(
        host=str(payload.get("host", "localhost")),
        port=int(payload.get("port", 5432)),
        database=str(payload.get("database", "tucarga_plus")),
        user=str(payload.get("user", "postgres")),
        password=pwd,
        database_url=db_url,
    )


@app.post("/api/db/configure")
def api_db_configure(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    res = save_env_config(
        db_mode=str(payload.get("db_mode", "auto")),
        host=str(payload.get("host", "localhost")),
        port=int(payload.get("port", 5432)),
        database=str(payload.get("database", "tucarga_plus")),
        user=str(payload.get("user", "postgres")),
        password=str(payload.get("password", "")),
        database_url=str(payload.get("database_url", "")),
    )
    return {**res, "status": asdict(get_engine_status())}


@app.post("/api/db/init-postgres")
def api_db_init_postgres(payload: dict[str, Any] = Body(default={})) -> dict[str, Any]:
    with_seed = bool(payload.get("with_seed", False))
    res = initialize_postgres_schema(with_seed=with_seed)
    return {**res, "status": asdict(get_engine_status())}


@app.post("/api/db/reset-demo")
def api_db_reset_demo() -> dict[str, Any]:
    ensure_demo_db(reset=True)
    return {"ok": True, "message": "Base de datos Demo (SQLite) reiniciada con datos de prueba."}


@app.get("/api/meta/schema")
def api_schema_meta() -> dict[str, Any]:
    return {
        "tables": {
            name: {
                "name": spec.name,
                "pk": spec.pk,
                "label": spec.label,
                "columns": [
                    {
                        "name": c.name,
                        "kind": c.kind,
                        "required": c.required,
                        "nullable": c.nullable,
                        "default": c.default,
                        "choices": list(c.choices),
                    }
                    for c in spec.columns
                ],
            }
            for name, spec in TABLES.items()
        },
        "order": list(TABLE_ORDER),
    }


@app.get("/api/dashboard")
def api_dashboard() -> dict[str, Any]:
    status = get_engine_status()
    if status.engine == "postgres" and not status.schema_ready:
        return {
            "schema_ready": False,
            "database": asdict(status),
            "table_counts": {t: 0 for t in TABLE_ORDER},
            "kpis": {},
            "viajes_por_estado": {},
            "vehiculos_por_estado": {},
            "alertas": [],
            "viajes_recientes": [],
        }
    with get_db() as db:
        summary = get_dashboard_summary(db)
    return {"schema_ready": True, "database": asdict(status), **summary}


@app.get("/api/viajes-enriquecidos")
def api_viajes_enriquecidos(
    estado: str | None = Query(default=None),
    id_cliente: int | None = Query(default=None),
) -> list[dict[str, Any]]:
    with get_db() as db:
        return list_viajes_enriched(db, estado=estado, id_cliente=id_cliente)


@app.get("/api/viajes/{id_viaje}/expediente")
def api_viaje_expediente(id_viaje: int) -> dict[str, Any]:
    with get_db() as db:
        return get_viaje_expediente(db, id_viaje)


@app.post("/api/viajes/calcular-tarifas")
def api_calcular_tarifas(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as db:
        return calculate_viaje_tariffs(db, payload)


@app.get("/api/facturas-enriquecidas")
def api_facturas_enriquecidas() -> list[dict[str, Any]]:
    with get_db() as db:
        return list_facturas_enriched(db)


@app.post("/api/facturas/generar", status_code=201)
def api_generar_factura(payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as db:
        return generar_factura_desde_viajes(db, payload)


# --- Endpoints genericos CRUD para las 12 tablas ---


@app.get("/api/tables/{table_name}")
def api_list_table(table_name: str, request: Request) -> list[dict[str, Any]]:
    filters = dict(request.query_params)
    with get_db() as db:
        return list_rows(db, table_name, filters=filters)


@app.get("/api/tables/{table_name}/{record_id}")
def api_get_table_row(table_name: str, record_id: int) -> dict[str, Any]:
    with get_db() as db:
        return get_row(db, table_name, record_id)


@app.post("/api/tables/{table_name}", status_code=201)
def api_create_table_row(table_name: str, payload: dict[str, Any] = Body(...)) -> dict[str, Any]:
    with get_db() as db:
        return create_row(db, table_name, payload)


@app.put("/api/tables/{table_name}/{record_id}")
def api_update_table_row(
    table_name: str,
    record_id: int,
    payload: dict[str, Any] = Body(...),
) -> dict[str, Any]:
    with get_db() as db:
        return update_row(db, table_name, record_id, payload)


@app.delete("/api/tables/{table_name}/{record_id}")
def api_delete_table_row(table_name: str, record_id: int) -> dict[str, Any]:
    with get_db() as db:
        return delete_row(db, table_name, record_id)


if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


@app.get("/{full_path:path}")
def serve_spa(full_path: str) -> FileResponse:
    if full_path.startswith("api/"):
        raise DatabaseAppError("Ruta API no encontrada.", status_code=404)
    index_file = FRONTEND_DIR / "index.html"
    return FileResponse(str(index_file))

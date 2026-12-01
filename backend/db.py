"""Capa de acceso a datos unificada para PostgreSQL y Modo Demo (SQLite)."""

from __future__ import annotations

import datetime
import decimal
import re
import sqlite3
import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Any, Iterator

import psycopg
from psycopg import sql as pg_sql
from psycopg.rows import dict_row

from .config import DDL_FILE, DEMO_DB_FILE, SEED_FILE, DBSettings, get_settings
from .schema_meta import ALL_BOOL_COLUMNS, TABLE_ORDER

_NAMED_PARAM_RE = re.compile(r"%\(([a-zA-Z0-9_]+)\)s")
_INIT_LOCK = threading.Lock()


class DatabaseAppError(Exception):
    """Error controlado de base de datos con codigo HTTP adecuado."""

    def __init__(self, message: str, status_code: int = 400, detail: str | None = None):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.detail = detail or message


@dataclass
class EngineStatus:
    """Estado actual del motor de base de datos."""

    engine: str  # "postgres" | "demo"
    mode_configured: str
    connected: bool
    schema_ready: bool
    message: str
    postgres_error: str | None
    latency_ms: float | None
    config_summary: dict[str, object]


def _to_sqlite_sql(sql: str) -> str:
    """Convierte placeholders %(name)s de psycopg al formato :name de sqlite3."""
    return _NAMED_PARAM_RE.sub(r":\1", sql)


def _normalize_value(key: str, value: Any, is_sqlite: bool = False) -> Any:
    """Normaliza tipos devueltos por PostgreSQL o SQLite a JSON limpio."""
    if value is None:
        return None
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, (datetime.datetime, datetime.date)):
        return value.isoformat(sep=" ") if isinstance(value, datetime.datetime) else value.isoformat()
    if is_sqlite and key in ALL_BOOL_COLUMNS:
        return bool(value)
    return value


def _normalize_row(row: dict[str, Any], is_sqlite: bool = False) -> dict[str, Any]:
    return {k: _normalize_value(k, v, is_sqlite=is_sqlite) for k, v in row.items()}


def _translate_db_error(exc: Exception, is_delete: bool = False) -> DatabaseAppError:
    """Traduce errores de integridad o datos de PostgreSQL/SQLite a mensajes legibles."""
    raw = str(exc).strip()
    lower = raw.lower()

    if "unique" in lower or "duplicate key" in lower or "unicidad" in lower or "duplicada" in lower:
        return DatabaseAppError(
            "Ya existe un registro con ese identificador único (código, placa, licencia, factura o relación única).",
            status_code=409,
            detail=raw,
        )
    if "foreign key" in lower or "llave foránea" in lower:
        if (
            is_delete
            or "delete" in lower
            or "update" in lower
            or "referenciada" in lower
            or "referida" in lower
            or "still referenced" in lower
        ):
            return DatabaseAppError(
                "No se puede eliminar o modificar porque existen otros registros dependientes asociados a este elemento.",
                status_code=409,
                detail=raw,
            )
        return DatabaseAppError(
            "La referencia seleccionada (FK) no existe en la tabla padre correspondiente.",
            status_code=400,
            detail=raw,
        )
    if "check" in lower or "restricción «chk_" in lower:
        return DatabaseAppError(
            "Los datos incumplen una regla de validación (CHECK) del esquema (rangos, fechas, odómetros o estados permitidos).",
            status_code=400,
            detail=raw,
        )
    if "not null" in lower or "not-null" in lower or "valor nulo" in lower or "no nulo" in lower:
        return DatabaseAppError(
            "Falta completar un campo obligatorio (NOT NULL).",
            status_code=400,
            detail=raw,
        )
    return DatabaseAppError(f"Error de base de datos: {raw}", status_code=400, detail=raw)


def _sqlite_schema_script() -> str:
    """Adapta DDL.sql removiendo CASCADE en DROP TABLE para SQLite."""
    ddl = DDL_FILE.read_text(encoding="utf-8")
    return re.sub(r"\s+CASCADE\s*;", ";", ddl, flags=re.IGNORECASE)


def ensure_demo_db(reset: bool = False) -> None:
    """Inicializa y puebla la base de datos SQLite local para modo demo."""
    with _INIT_LOCK:
        DEMO_DB_FILE.parent.mkdir(parents=True, exist_ok=True)
        need_init = reset or not DEMO_DB_FILE.exists() or DEMO_DB_FILE.stat().st_size == 0
        if not need_init:
            conn = sqlite3.connect(DEMO_DB_FILE)
            try:
                cur = conn.execute(
                    "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='clientes'"
                )
                if cur.fetchone()[0] == 0:
                    need_init = True
            finally:
                conn.close()

        if need_init:
            conn = sqlite3.connect(DEMO_DB_FILE)
            try:
                conn.execute("PRAGMA foreign_keys = OFF;")
                conn.executescript(_sqlite_schema_script())
                conn.execute("PRAGMA foreign_keys = ON;")
                if SEED_FILE.exists():
                    conn.executescript(SEED_FILE.read_text(encoding="utf-8"))
                conn.commit()
            finally:
                conn.close()


def _check_postgres_connection(settings: DBSettings) -> tuple[bool, bool, str | None, float | None]:
    """Prueba conexion a PostgreSQL y verifica si existen las tablas del DDL."""
    dsn = settings.build_postgres_dsn()
    start = time.perf_counter()
    try:
        with psycopg.connect(dsn, connect_timeout=2) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT COUNT(*)
                    FROM information_schema.tables
                    WHERE table_schema = 'public' AND table_name = ANY(%s)
                    """,
                    (list(TABLE_ORDER),),
                )
                count = cur.fetchone()[0]
        latency = round((time.perf_counter() - start) * 1000.0, 2)
        return True, count == len(TABLE_ORDER), None, latency
    except Exception as exc:
        return False, False, str(exc).strip(), None


def test_custom_postgres(
    host: str,
    port: int,
    database: str,
    user: str,
    password: str,
    database_url: str = "",
) -> dict[str, Any]:
    """Prueba una configuracion de PostgreSQL sin modificar el entorno actual."""
    temp_settings = DBSettings(
        db_mode="postgres",
        database_url=database_url.strip(),
        pghost=host.strip() or "localhost",
        pgport=port,
        pgdatabase=database.strip() or "tucarga_plus",
        pguser=user.strip() or "postgres",
        pgpassword=password,
        app_host="127.0.0.1",
        app_port=8000,
    )
    ok, schema_ready, error, latency = _check_postgres_connection(temp_settings)
    db_missing = False
    if not ok and temp_settings.target_database_name() != "postgres":
        # Verificar si servidor y credenciales son validos usando la BD de mantenimiento 'postgres' (independiente del idioma)
        maint_dsn = temp_settings.build_postgres_dsn(dbname_override="postgres")
        try:
            start = time.perf_counter()
            with psycopg.connect(maint_dsn, connect_timeout=2):
                pass
            latency = round((time.perf_counter() - start) * 1000.0, 2)
            db_missing = True
        except Exception:
            pass
    return {
        "connected": ok,
        "server_reachable": ok or db_missing,
        "db_missing": db_missing,
        "schema_ready": schema_ready,
        "error": error,
        "latency_ms": latency,
        "summary": temp_settings.masked_summary(),
    }


def get_engine_status() -> EngineStatus:
    """Determina el motor activo segun DB_MODE y conectividad real a PostgreSQL."""
    settings = get_settings()
    summary = settings.masked_summary()

    if settings.db_mode == "demo":
        ensure_demo_db()
        return EngineStatus(
            engine="demo",
            mode_configured=settings.db_mode,
            connected=True,
            schema_ready=True,
            message="Modo Demo activo (SQLite local). Configura PostgreSQL para usar el motor real.",
            postgres_error=None,
            latency_ms=0.2,
            config_summary=summary,
        )

    pg_ok, schema_ready, pg_err, latency = _check_postgres_connection(settings)

    if pg_ok:
        if schema_ready:
            msg = f"Conectado a PostgreSQL ({summary['database']}@{summary['host']}:{summary['port']})"
        else:
            msg = (
                f"Conectado a PostgreSQL ({summary['database']}), pero faltan tablas de DDL.sql. "
                "Puedes inicializarlas desde esta pantalla o usando psql."
            )
        return EngineStatus(
            engine="postgres",
            mode_configured=settings.db_mode,
            connected=True,
            schema_ready=schema_ready,
            message=msg,
            postgres_error=None,
            latency_ms=latency,
            config_summary=summary,
        )

    if settings.db_mode == "postgres":
        db_missing = False
        if settings.target_database_name() != "postgres":
            try:
                with psycopg.connect(settings.build_postgres_dsn(dbname_override="postgres"), connect_timeout=2):
                    db_missing = True
            except Exception:
                pass
        msg = (
            f"Servidor PostgreSQL accesible y credenciales válidas, pero aún no existe la base de datos "
            f"'{summary['database']}'. Haz clic en 'Ejecutar DDL.sql + Datos de Prueba' para crearla automáticamente."
            if db_missing
            else f"No se pudo conectar a PostgreSQL en modo estricto: {pg_err}"
        )
        return EngineStatus(
            engine="postgres",
            mode_configured=settings.db_mode,
            connected=False,
            schema_ready=False,
            message=msg,
            postgres_error=None if db_missing else pg_err,
            latency_ms=None,
            config_summary=summary,
        )

    # DB_MODE=auto fallback to demo SQLite
    ensure_demo_db()
    return EngineStatus(
        engine="demo",
        mode_configured=settings.db_mode,
        connected=True,
        schema_ready=True,
        message="PostgreSQL local no conectado aún; usando Modo Demo (SQLite) automáticamente.",
        postgres_error=pg_err,
        latency_ms=0.2,
        config_summary=summary,
    )


class DBConnection:
    """Envoltorio unificado para ejecutar consultas en PostgreSQL o SQLite."""

    def __init__(self, engine: str, conn: Any):
        self.engine = engine
        self.is_sqlite = engine == "demo"
        self._conn = conn

    def fetch_all(self, sql: str, params: dict[str, Any] | None = None) -> list[dict[str, Any]]:
        params = params or {}
        try:
            if self.is_sqlite:
                cur = self._conn.execute(_to_sqlite_sql(sql), params)
                return [_normalize_row(dict(row), is_sqlite=True) for row in cur.fetchall()]
            with self._conn.cursor(row_factory=dict_row) as cur:
                cur.execute(sql, params)
                return [_normalize_row(dict(row), is_sqlite=False) for row in cur.fetchall()]
        except (psycopg.Error, sqlite3.Error) as exc:
            raise _translate_db_error(exc) from exc

    def fetch_one(self, sql: str, params: dict[str, Any] | None = None) -> dict[str, Any] | None:
        rows = self.fetch_all(sql, params)
        return rows[0] if rows else None

    def fetch_scalar(self, sql: str, params: dict[str, Any] | None = None) -> Any:
        params = params or {}
        try:
            if self.is_sqlite:
                cur = self._conn.execute(_to_sqlite_sql(sql), params)
                row = cur.fetchone()
                return row[0] if row else None
            with self._conn.cursor() as cur:
                cur.execute(sql, params)
                row = cur.fetchone()
                return row[0] if row else None
        except (psycopg.Error, sqlite3.Error) as exc:
            raise _translate_db_error(exc) from exc

    def execute(self, sql: str, params: dict[str, Any] | None = None) -> int:
        params = params or {}
        is_delete = sql.lstrip().upper().startswith("DELETE")
        try:
            if self.is_sqlite:
                cur = self._conn.execute(_to_sqlite_sql(sql), params)
                return cur.rowcount
            with self._conn.cursor() as cur:
                cur.execute(sql, params)
                return cur.rowcount
        except (psycopg.Error, sqlite3.Error) as exc:
            raise _translate_db_error(exc, is_delete=is_delete) from exc

    def next_id(self, table: str, pk: str) -> int:
        """Genera el siguiente entero PK de forma segura para tablas INT PRIMARY KEY."""
        if not self.is_sqlite:
            lock_key = sum(ord(ch) for ch in table)
            self.execute("SELECT pg_advisory_xact_lock(%(lock_key)s)", {"lock_key": lock_key})
        val = self.fetch_scalar(f"SELECT COALESCE(MAX({pk}), 0) + 1 FROM {table}")
        return int(val or 1)


@contextmanager
def get_db() -> Iterator[DBConnection]:
    """Abre una transaccion sobre el motor activo (PostgreSQL o Demo SQLite)."""
    status = get_engine_status()
    settings = get_settings()

    if status.engine == "postgres":
        if not status.connected:
            raise DatabaseAppError(
                status.message,
                status_code=503,
                detail=status.postgres_error,
            )
        try:
            with psycopg.connect(settings.build_postgres_dsn(), connect_timeout=4) as conn:
                wrapper = DBConnection("postgres", conn)
                yield wrapper
                conn.commit()
        except DatabaseAppError:
            raise
        except psycopg.Error as exc:
            raise DatabaseAppError(
                f"Error de conexión con PostgreSQL: {exc}",
                status_code=503,
                detail=str(exc),
            ) from exc
    else:
        ensure_demo_db()
        conn = sqlite3.connect(DEMO_DB_FILE, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        try:
            conn.execute("PRAGMA foreign_keys = ON;")
            wrapper = DBConnection("demo", conn)
            yield wrapper
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


def initialize_postgres_schema(with_seed: bool = False) -> dict[str, Any]:
    """Crea la BD si no existe y ejecuta DDL.sql (y opcionalmente sql/seed_demo.sql) en PostgreSQL."""
    settings = get_settings()
    target_db = settings.target_database_name()
    dsn = settings.build_postgres_dsn()
    ddl_sql = DDL_FILE.read_text(encoding="utf-8")
    seed_sql = SEED_FILE.read_text(encoding="utf-8") if (with_seed and SEED_FILE.exists()) else ""
    db_created = False

    try:
        try:
            conn_check = psycopg.connect(dsn, connect_timeout=4)
            conn_check.close()
        except psycopg.Error as init_exc:
            if target_db == "postgres":
                raise
            maint_dsn = settings.build_postgres_dsn(dbname_override="postgres")
            try:
                mconn = psycopg.connect(maint_dsn, connect_timeout=4, autocommit=True)
            except psycopg.Error:
                raise init_exc
            with mconn:
                with mconn.cursor() as mcur:
                    mcur.execute("SELECT 1 FROM pg_database WHERE datname = %s", (target_db,))
                    if mcur.fetchone() is not None:
                        raise init_exc
                    mcur.execute(pg_sql.SQL("CREATE DATABASE {}").format(pg_sql.Identifier(target_db)))
                    db_created = True

        with psycopg.connect(dsn, connect_timeout=5) as conn:
            with conn.cursor() as cur:
                cur.execute(ddl_sql)
                if seed_sql:
                    cur.execute(seed_sql)
            conn.commit()
    except psycopg.Error as exc:
        raise _translate_db_error(exc) from exc

    prefix = f"Base de datos '{target_db}' creada, " if db_created else ""
    return {
        "ok": True,
        "db_created": db_created,
        "seeded": bool(seed_sql),
        "message": (
            f"{prefix}tablas creadas con DDL.sql y datos de prueba cargados en PostgreSQL."
            if seed_sql
            else f"{prefix}tablas creadas correctamente con DDL.sql en PostgreSQL."
        ),
    }

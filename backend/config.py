"""Configuracion de entorno y conexion a base de datos para TuCarga+."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import quote_plus, urlparse

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
ENV_FILE = BASE_DIR / ".env"
DDL_FILE = BASE_DIR / "DDL.sql"
SEED_FILE = BASE_DIR / "sql" / "seed_demo.sql"
DEMO_DB_FILE = BASE_DIR / "data" / "tucarga_demo.sqlite3"


def reload_env() -> None:
    """Recarga variables desde .env si existe."""
    load_dotenv(dotenv_path=ENV_FILE, override=True)


reload_env()


@dataclass
class DBSettings:
    """Parametros de configuracion para PostgreSQL y modo demo."""

    db_mode: str
    database_url: str
    pghost: str
    pgport: int
    pgdatabase: str
    pguser: str
    pgpassword: str
    app_host: str
    app_port: int

    def build_postgres_dsn(self, dbname_override: str | None = None) -> str:
        """Devuelve el DSN de PostgreSQL usando DATABASE_URL o variables PG*."""
        if self.database_url:
            if not dbname_override:
                return self.database_url
            parsed = urlparse(self.database_url)
            return parsed._replace(path=f"/{quote_plus(dbname_override)}").geturl()
        target_db = dbname_override or self.pgdatabase
        pwd_part = f":{quote_plus(self.pgpassword)}" if self.pgpassword else ""
        return (
            f"postgresql://{quote_plus(self.pguser)}{pwd_part}"
            f"@{self.pghost}:{self.pgport}/{quote_plus(target_db)}"
        )

    def target_database_name(self) -> str:
        if self.database_url:
            parsed = urlparse(self.database_url)
            return (parsed.path or "").lstrip("/") or "tucarga_plus"
        return self.pgdatabase

    def masked_summary(self) -> dict[str, object]:
        """Resumen seguro de configuracion sin exponer la contrasena."""
        if self.database_url:
            parsed = urlparse(self.database_url)
            return {
                "host": parsed.hostname or "localhost",
                "port": parsed.port or 5432,
                "database": (parsed.path or "").lstrip("/") or "tucarga_plus",
                "user": parsed.username or "postgres",
                "has_password": bool(parsed.password),
                "source": "DATABASE_URL",
            }
        return {
            "host": self.pghost,
            "port": self.pgport,
            "database": self.pgdatabase,
            "user": self.pguser,
            "has_password": bool(self.pgpassword),
            "source": "PG* variables",
        }


def get_settings() -> DBSettings:
    """Lee la configuracion actual desde variables de entorno."""
    reload_env()
    db_mode = os.getenv("DB_MODE", "auto").strip().lower()
    if db_mode not in {"auto", "postgres", "demo"}:
        db_mode = "auto"

    try:
        pgport = int(os.getenv("PGPORT", "5432"))
    except ValueError:
        pgport = 5432

    try:
        app_port = int(os.getenv("APP_PORT", "8000"))
    except ValueError:
        app_port = 8000

    return DBSettings(
        db_mode=db_mode,
        database_url=os.getenv("DATABASE_URL", "").strip(),
        pghost=os.getenv("PGHOST", "localhost").strip() or "localhost",
        pgport=pgport,
        pgdatabase=os.getenv("PGDATABASE", "tucarga_plus").strip() or "tucarga_plus",
        pguser=os.getenv("PGUSER", "postgres").strip() or "postgres",
        pgpassword=os.getenv("PGPASSWORD", ""),
        app_host=os.getenv("APP_HOST", "127.0.0.1").strip() or "127.0.0.1",
        app_port=app_port,
    )

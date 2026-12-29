"""How the database is stored. SQLite-specific code stays in this file."""

import os
import sqlite3
import threading
from collections.abc import Callable, Generator
from contextlib import contextmanager
from datetime import UTC, date, datetime
from pathlib import Path
from typing import TypedDict

from alembic import command
from alembic.config import Config
from sqlalchemy import (
    URL,
    Column,
    Connection,
    Engine,
    MetaData,
    String,
    Table,
    create_engine,
    event,
    func,
    inspect,
    select,
)
from sqlalchemy.engine import make_url

from accountable.settings import get_settings

ROOT = Path(__file__).resolve().parents[2]
MIGRATIONS = Path(__file__).parent / "migrations"

metadata = MetaData(
    naming_convention={
        "ix": "ix_%(table_name)s_%(column_0_N_name)s",
        "ck": "ck_%(table_name)s_%(constraint_name)s",
        "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
        "pk": "pk_%(table_name)s",
    }
)


class TableOptions(TypedDict):
    sqlite_autoincrement: bool


# Every table gets these. SQLite would otherwise give the newest record's id to
# the next one after a delete, so an old address could open a different record.
TABLE_OPTIONS: TableOptions = {"sqlite_autoincrement": True}

# FastAPI runs requests on separate threads, and renumbering a column reads it
# before writing it, so all writes go one at a time.
_write_lock = threading.Lock()
_engine: Engine | None = None

_alembic_history = Table("alembic_version", MetaData(), Column("version_num", String(64)))


def utc_now() -> datetime:
    """The time in UTC, with no zone attached, which is how both stores keep it."""
    return datetime.now(UTC).replace(tzinfo=None)


def local_today() -> date:
    return date.today()


def database_path() -> Path:
    value = os.environ.get("ACCOUNTABLE_DB")
    if not value:
        raise RuntimeError("ACCOUNTABLE_DB isn't set.")
    return Path(value).resolve()


def _make_sqlite_engine(path: Path, *, foreign_keys: bool = True, autocommit: object = None) -> Engine:
    options: dict[str, object] = {"connect_args": {"timeout": 30}}
    if autocommit is not None:
        options["connect_args"] = {**options["connect_args"], "autocommit": autocommit}
    made = create_engine(URL.create("sqlite", database=str(path)), **options)

    @event.listens_for(made, "connect")
    def set_foreign_keys(connection: sqlite3.Connection, _record: object) -> None:
        connection.setconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_FKEY, foreign_keys)

    return made


def _make_postgres_engine(url: str) -> Engine:
    address = make_url(url).set(drivername="postgresql+psycopg")
    return create_engine(
        address,
        pool_pre_ping=True,
        pool_recycle=300,
        connect_args={"prepare_threshold": None},
    )


def engine() -> Engine:
    global _engine
    if _engine is None:
        if os.environ.get("ACCOUNTABLE_DB"):
            _engine = _make_sqlite_engine(database_path())
        else:
            address = get_settings().database_url
            if not address:
                raise RuntimeError("ACCOUNTABLE_DB isn't set and DATABASE_URL is missing.")
            _engine = _make_postgres_engine(address)
    return _engine


def dispose() -> None:
    """Close every connection, so the next use opens the current database path."""
    global _engine
    if _engine is not None:
        _engine.dispose()
        _engine = None


@contextmanager
def reading() -> Generator[Connection]:
    with engine().connect() as connection:
        yield connection


@contextmanager
def writing() -> Generator[Connection]:
    """One transaction, with every other write waiting for it."""
    with _write_lock, engine().begin() as connection:
        yield connection


def _alembic_config() -> Config:
    config = Config()
    config.set_main_option("script_location", str(MIGRATIONS).replace("%", "%%"))
    return config


def _upgrade(path: Path, revision: str = "head") -> None:
    """Runs the migrations in one transaction, so one that stops partway changes nothing.

    SQLite makes most table changes by rebuilding the table. Foreign keys stay off
    meanwhile, because dropping the old table with them on would run its delete
    rules, blanking links and deleting activities. Autocommit off is what puts
    those table changes inside the transaction.
    """
    config = _alembic_config()
    migrating = _make_sqlite_engine(path, foreign_keys=False, autocommit=False)
    try:
        with migrating.begin() as connection:
            config.attributes["connection"] = connection
            command.upgrade(config, revision)
    finally:
        migrating.dispose()


def _has_migration_history(target: Engine) -> bool:
    if not inspect(target).has_table(_alembic_history.name):
        return False
    with target.connect() as connection:
        return connection.execute(select(func.count()).select_from(_alembic_history)).scalar_one() > 0


def _prepare_sqlite(fill_new: Callable[[Connection], None]) -> bool:
    path = database_path()
    path.parent.mkdir(parents=True, exist_ok=True)

    if path.exists():
        _upgrade(path)
        return False

    building = path.with_name(f"{path.stem}.building{path.suffix}")
    building.unlink(missing_ok=True)
    building.with_name(f"{building.name}-journal").unlink(missing_ok=True)

    target = _make_sqlite_engine(building)
    try:
        _upgrade(building)
        with target.begin() as connection:
            fill_new(connection)
    except BaseException:
        target.dispose()
        building.unlink(missing_ok=True)
        raise
    target.dispose()
    os.replace(building, path)
    return True


def _prepare_postgres(fill_new: Callable[[Connection], None]) -> bool:
    address = get_settings().database_url
    if not address:
        raise RuntimeError("DATABASE_URL isn't set.")
    target = _make_postgres_engine(address)
    try:
        created = not _has_migration_history(target)
        config = _alembic_config()
        with target.begin() as connection:
            config.attributes["connection"] = connection
            command.upgrade(config, "head")
            if created:
                fill_new(connection)
        return created
    finally:
        target.dispose()


def prepare_database(fill_new: Callable[[Connection], None]) -> bool:
    """Bring the configured database up to date, building it first if it's new.

    A SQLite file is new when the file isn't there. A Postgres database is new when
    its migration history is missing, not when its tables are empty, so an emptied
    database stays empty after a restart. Returns True if the database was just built.
    """
    if os.environ.get("ACCOUNTABLE_DB"):
        return _prepare_sqlite(fill_new)
    return _prepare_postgres(fill_new)

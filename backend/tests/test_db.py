import os
import sqlite3
from collections.abc import Iterator
from pathlib import Path

import pytest
from accountable import db
from accountable.crm.tables import contacts, organizations
from sqlalchemy import func, insert, select


def count(table) -> int:
    with db.reading() as conn:
        return conn.execute(select(func.count()).select_from(table)).scalar_one()


def add_one(conn) -> None:
    conn.execute(insert(organizations).values(name="Filled", created_by="Test User", updated_by="Test User"))


@pytest.fixture
def no_database(tmp_path, monkeypatch) -> Iterator[Path]:
    path = tmp_path / "nested" / "folder" / "accountable.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    db.dispose()
    yield path
    db.dispose()


def restart() -> None:
    db.dispose()


def test_foreign_keys_are_on_for_every_connection(database):
    connections = [db.engine().connect() for _ in range(3)]
    try:
        for connection in connections:
            raw = connection.connection.driver_connection
            assert isinstance(raw, sqlite3.Connection)
            assert raw.getconfig(sqlite3.SQLITE_DBCONFIG_ENABLE_FKEY) is True
    finally:
        for connection in connections:
            connection.close()


def test_a_new_database_fills_itself(no_database):
    assert db.prepare_database(add_one) is True
    assert no_database.exists()
    assert count(organizations) == 1


def test_an_existing_database_is_not_filled(no_database):
    db.prepare_database(add_one)
    assert db.prepare_database(add_one) is False
    assert count(organizations) == 1


def test_an_emptied_database_stays_empty_after_a_restart(no_database):
    db.prepare_database(add_one)
    with db.writing() as conn:
        conn.execute(organizations.delete())

    restart()
    db.prepare_database(add_one)

    assert count(organizations) == 0


def test_an_interrupted_first_start_leaves_no_half_built_file(no_database):
    def fail(conn):
        add_one(conn)
        raise RuntimeError("stopped partway")

    with pytest.raises(RuntimeError):
        db.prepare_database(fail)

    assert not no_database.exists()
    assert list(no_database.parent.iterdir()) == []

    assert db.prepare_database(add_one) is True
    assert count(organizations) == 1


def test_a_leftover_building_file_is_replaced(no_database):
    no_database.parent.mkdir(parents=True)
    leftover = no_database.with_name("accountable.building.db")
    leftover.write_bytes(b"half a database")

    assert db.prepare_database(add_one) is True
    assert not leftover.exists()
    assert count(organizations) == 1


def test_there_is_no_default_database_file(monkeypatch):
    monkeypatch.delenv("ACCOUNTABLE_DB")
    with pytest.raises(RuntimeError):
        db.database_path()


def test_the_path_does_not_depend_on_the_current_folder(tmp_path, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_DB", str(tmp_path / "other.db"))
    first = db.database_path()
    monkeypatch.chdir(tmp_path.parent)
    assert db.database_path() == first
    assert first == (tmp_path / "other.db").resolve()


def test_data_survives_a_restart(no_database):
    db.prepare_database(lambda conn: None)
    with db.writing() as conn:
        conn.execute(
            insert(contacts).values(name="Sam Carter", status="lead", created_by="Test User", updated_by="Test User")
        )

    restart()
    db.prepare_database(lambda conn: None)

    assert count(contacts) == 1


def test_settings_ignore_secrets_in_test_mode(tmp_path, monkeypatch):
    from accountable import settings

    env_file = tmp_path / ".env"
    env_file.write_text(
        "DATABASE_URL=postgresql://real:secret@db.example/postgres\n"
        "SUPABASE_URL=https://real.supabase.co\n"
        "SUPABASE_PUBLISHABLE_KEY=sb_publishable_real\n"
    )
    loaded = settings.load_settings(
        {"ACCOUNTABLE_DB": str(tmp_path / "test.db"), "SUPABASE_URL": "https://exported.example"},
        env_file,
    )
    assert loaded.test_mode is True
    assert loaded.database_url is None
    assert loaded.supabase_url == ""
    assert loaded.supabase_publishable_key == ""


def test_settings_are_required_outside_test_mode(tmp_path):
    from accountable import settings

    env_file = tmp_path / ".env"
    env_file.write_text("")
    with pytest.raises(settings.SettingsError) as error:
        settings.load_settings({}, env_file)
    for name in settings.SETTING_NAMES:
        assert name in str(error.value)


def test_settings_fill_from_env_file_and_validate(tmp_path):
    from accountable import settings

    env_file = tmp_path / ".env"
    env_file.write_text(
        "DATABASE_URL=postgresql://user:pass@db.example/postgres\n"
        "SUPABASE_URL=https://project.supabase.co\n"
        "SUPABASE_PUBLISHABLE_KEY=sb_publishable_key\n"
    )
    loaded = settings.load_settings({}, env_file)
    assert loaded.database_url is not None
    assert loaded.database_url.startswith("postgresql://")
    assert loaded.supabase_url == "https://project.supabase.co"
    assert loaded.supabase_publishable_key == "sb_publishable_key"
    assert loaded.test_mode is False
    assert loaded.test_auth is False

    bad = tmp_path / "bad.env"
    bad.write_text(
        "DATABASE_URL=sqlite:///local.db\n"
        "SUPABASE_URL=https://project.supabase.co\n"
        "SUPABASE_PUBLISHABLE_KEY=sb_publishable_key\n"
    )
    with pytest.raises(settings.SettingsError):
        settings.load_settings({}, bad)


def test_test_auth_mode_needs_only_the_test_flag(tmp_path):
    from accountable import settings

    loaded = settings.load_settings(
        {"ACCOUNTABLE_TEST_AUTH": "1", "ACCOUNTABLE_TEST_TOKEN": "fixed"}, tmp_path / "missing"
    )
    assert loaded.test_auth is True
    assert loaded.test_token == "fixed"
    assert loaded.sqlite_path is None


def test_writes_go_one_at_a_time(database):
    assert not db._write_lock.locked()
    with db.writing():
        assert db._write_lock.locked()
    assert not db._write_lock.locked()


def test_the_test_run_never_points_at_real_data():
    assert not Path(os.environ["ACCOUNTABLE_DB"]).resolve().is_relative_to((db.ROOT / "data").resolve())

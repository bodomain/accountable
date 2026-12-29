"""Environment settings for the database and Supabase Auth.

Tests use a temporary SQLite file and the test-only auth mode, so in test mode
the real settings are ignored even when they are exported or in .env.
"""

import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
ENV_FILE = ROOT / ".env"
SETTING_NAMES = ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY")
TEST_TOKEN = "accountable-test-token"


class SettingsError(ValueError):
    """A missing or invalid setting, named in plain words."""


@dataclass(frozen=True)
class Settings:
    database_url: str | None
    supabase_url: str
    supabase_publishable_key: str
    test_mode: bool
    test_auth: bool
    test_token: str | None
    sqlite_path: Path | None


def parse_env_file(text: str) -> dict[str, str]:
    values: dict[str, str] = {}
    for line in text.splitlines():
        trimmed = line.strip()
        if not trimmed or trimmed.startswith("#"):
            continue
        if trimmed.startswith("export "):
            trimmed = trimmed[7:].strip()
        key, equals, value = trimmed.partition("=")
        if not equals:
            continue
        key = key.strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
            value = value[1:-1]
        if key:
            values[key] = value
    return values


def read_env_file(path: Path = ENV_FILE) -> dict[str, str]:
    try:
        return parse_env_file(path.read_text())
    except OSError:
        return {}


def is_test_mode(environ: Mapping[str, str] | None = None) -> bool:
    env = os.environ if environ is None else environ
    return env.get("ACCOUNTABLE_TEST_AUTH") == "1" or bool(env.get("ACCOUNTABLE_DB"))


def _validate(name: str, value: str) -> None:
    if name == "DATABASE_URL":
        parts = urlsplit(value)
        if parts.scheme not in ("postgres", "postgresql", "postgresql+psycopg") or not parts.hostname:
            raise SettingsError("DATABASE_URL must be a Postgres connection address.")
    elif name == "SUPABASE_URL":
        parts = urlsplit(value)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise SettingsError("SUPABASE_URL must be an http or https address.")


def load_settings(environ: Mapping[str, str] | None = None, env_file: Path = ENV_FILE) -> Settings:
    env = os.environ if environ is None else environ
    if is_test_mode(env):
        test_auth = env.get("ACCOUNTABLE_TEST_AUTH") == "1"
        sqlite_path = Path(env["ACCOUNTABLE_DB"]).resolve() if env.get("ACCOUNTABLE_DB") else None
        return Settings(
            database_url=None,
            supabase_url="",
            supabase_publishable_key="",
            test_mode=True,
            test_auth=test_auth,
            test_token=(env.get("ACCOUNTABLE_TEST_TOKEN") or TEST_TOKEN) if test_auth else None,
            sqlite_path=sqlite_path,
        )

    file_values = read_env_file(env_file)
    values = {name: env.get(name) or file_values.get(name) or "" for name in SETTING_NAMES}
    missing = [name for name in SETTING_NAMES if not values[name]]
    if missing:
        raise SettingsError(f"Missing settings: {', '.join(missing)}.")
    for name in SETTING_NAMES:
        _validate(name, values[name])
    return Settings(
        database_url=values["DATABASE_URL"],
        supabase_url=values["SUPABASE_URL"],
        supabase_publishable_key=values["SUPABASE_PUBLISHABLE_KEY"],
        test_mode=False,
        test_auth=False,
        test_token=None,
        sqlite_path=None,
    )


def get_settings() -> Settings:
    return load_settings()

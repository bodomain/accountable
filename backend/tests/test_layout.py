"""The plan's layout rules, checked so they can't slip unnoticed."""

import re
from pathlib import Path

PACKAGE = Path(__file__).resolve().parents[1] / "accountable"
MAY_NAME_CRM = {"main.py", "cli.py", "migrations/env.py"}


def sources() -> list[Path]:
    return [path for path in PACKAGE.rglob("*.py") if "__pycache__" not in path.parts]


def test_only_main_cli_and_the_migrations_name_crm():
    found = {
        path.relative_to(PACKAGE).as_posix()
        for path in sources()
        if "crm" not in path.relative_to(PACKAGE).parts[:1]
        and re.search(r"accountable\.crm|import crm", path.read_text())
    }
    assert found <= MAY_NAME_CRM


def test_db_never_imports_crm():
    assert "crm" not in (PACKAGE / "db.py").read_text()


RLS_MIGRATION = "migrations/versions/0003_multi_user.py"
RLS_STATEMENT = 'op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")'


def raw_sql_problems(source: str, relative: str) -> list[str]:
    """Raw SQL is refused everywhere except the one RLS statement in migration 0003."""
    checked = source
    if relative == RLS_MIGRATION:
        checked = checked.replace(RLS_STATEMENT, "")
    problems = []
    if "exec_driver_sql" in checked:
        problems.append("exec_driver_sql")
    if re.search(r"\bop\.execute\s*\(", checked):
        problems.append("op.execute")
    if re.search(r"\btext\s*\(", checked) or re.search(r"\bfrom sqlalchemy import [^\n]*\btext\b", checked):
        problems.append("text")
    if re.search(r"""CheckConstraint\(\s*['"]""", checked):
        problems.append("CheckConstraint")
    return problems


def test_there_is_no_raw_sql():
    for path in sources():
        relative = path.relative_to(PACKAGE).as_posix()
        assert raw_sql_problems(path.read_text(), relative) == [], path


def test_the_only_raw_sql_is_the_rls_statement():
    migration = (PACKAGE / RLS_MIGRATION).read_text()
    assert RLS_STATEMENT in migration
    for sample in (
        'op.execute("DELETE FROM organizations")',
        'sa.text("SELECT 1")',
        'text("SELECT 1")',
        'connection.exec_driver_sql("SELECT 1")',
        'sa.CheckConstraint("value > 0")',
    ):
        assert raw_sql_problems(sample, "other.py")


def test_sqlite_specific_code_stays_in_db():
    for path in sources():
        if path.name != "db.py":
            assert "sqlite3" not in path.read_text(), path

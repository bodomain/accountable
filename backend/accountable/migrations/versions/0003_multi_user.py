"""Attribution fields, and row-level security on Supabase Postgres.

Revision ID: 0003
Revises: 0002
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None

ATTRIBUTED_TABLES = ("organizations", "contacts", "deals", "activities")
ALL_TABLES = (*ATTRIBUTED_TABLES, "stage_changes")


def _backfill(table_name: str) -> None:
    record = sa.table(
        table_name,
        sa.column("created_by", sa.Text()),
        sa.column("updated_by", sa.Text()),
    )
    op.get_bind().execute(
        sa.update(record).values(
            created_by=sa.func.coalesce(record.c.created_by, "Unknown"),
            updated_by=sa.func.coalesce(record.c.updated_by, "Unknown"),
        )
    )


def upgrade() -> None:
    for table_name in ATTRIBUTED_TABLES:
        with op.batch_alter_table(table_name, schema=None, table_kwargs={"sqlite_autoincrement": True}) as batch_op:
            batch_op.add_column(sa.Column("created_by", sa.Text(), nullable=True))
            batch_op.add_column(sa.Column("updated_by", sa.Text(), nullable=True))

    for table_name in ATTRIBUTED_TABLES:
        _backfill(table_name)

    for table_name in ATTRIBUTED_TABLES:
        with op.batch_alter_table(table_name, schema=None, table_kwargs={"sqlite_autoincrement": True}) as batch_op:
            batch_op.alter_column("created_by", existing_type=sa.Text(), nullable=False)
            batch_op.alter_column("updated_by", existing_type=sa.Text(), nullable=False)

    if op.get_bind().dialect.name == "postgresql":
        for table in ALL_TABLES:
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    for table_name in ATTRIBUTED_TABLES:
        with op.batch_alter_table(table_name, schema=None, table_kwargs={"sqlite_autoincrement": True}) as batch_op:
            batch_op.drop_column("updated_by")
            batch_op.drop_column("created_by")

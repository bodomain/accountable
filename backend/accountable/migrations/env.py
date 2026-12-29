from accountable.crm import tables
from alembic import context

# db.py hands over an open connection and owns its transaction. Batch mode is on
# for SQLite only, because SQLite makes most table changes by rebuilding the table.
connection = context.config.attributes["connection"]
context.configure(
    connection=connection,
    target_metadata=tables.metadata,  # Read through tables, since importing tables is what fills it.
    render_as_batch=connection.dialect.name == "sqlite",
)
with context.begin_transaction():
    context.run_migrations()

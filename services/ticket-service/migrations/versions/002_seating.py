"""Keep cancelled seats for history but allow their resale."""

import sqlalchemy as sa
from alembic import op

revision = "002"
down_revision = "001"


def upgrade():
    op.add_column("tickets", sa.Column("seat", sa.String(4), nullable=True))
    active = sa.text("status <> 'cancelled' AND seat IS NOT NULL")
    op.create_index(
        "uq_active_seat",
        "tickets",
        ["event_id", "seat"],
        unique=True,
        postgresql_where=active,
        sqlite_where=active,
    )


def downgrade():
    op.drop_index("uq_active_seat", table_name="tickets")
    op.drop_column("tickets", "seat")

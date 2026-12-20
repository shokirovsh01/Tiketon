"""Add seat layouts for the Ticket Service hall."""

import sqlalchemy as sa
from alembic import op

revision = "002"
down_revision = "001"


def upgrade():
    op.add_column("events", sa.Column("seat_layout", sa.String(20), nullable=True))
    op.add_column(
        "events",
        sa.Column("blocked_seats", sa.JSON, server_default="[]", nullable=False),
    )


def downgrade():
    op.drop_column("events", "blocked_seats")
    op.drop_column("events", "seat_layout")

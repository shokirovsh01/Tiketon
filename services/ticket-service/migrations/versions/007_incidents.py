"""Incident timeline. Only one open incident per service."""

import sqlalchemy as sa
from alembic import op

revision = "007"
down_revision = "006"


def upgrade():
    op.create_table(
        "service_incidents",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("service", sa.String(16), nullable=False),
        sa.Column("started", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended", sa.DateTime(timezone=True)),
    )
    op.create_index(
        "ix_active_incident",
        "service_incidents",
        ["service"],
        unique=True,
        postgresql_where=sa.text("ended IS NULL"),
        sqlite_where=sa.text("ended IS NULL"),
    )


def downgrade():
    op.drop_table("service_incidents")

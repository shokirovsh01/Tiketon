"""Administration and account extensions."""

import sqlalchemy as sa
from alembic import op

revision = "006"
down_revision = "005"


def upgrade():
    op.create_table(
        "admin_actions",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("actor", sa.String(64), nullable=False),
        sa.Column("action", sa.String(48), nullable=False),
        sa.Column("target", sa.String(120), nullable=False),
        sa.Column(
            "at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_table(
        "ticket_gifts",
        sa.Column(
            "ticket_id", sa.Integer(), sa.ForeignKey("tickets.id"), primary_key=True
        ),
        sa.Column("digest", sa.String(64), unique=True),
        sa.Column("expires", sa.DateTime(timezone=True), nullable=False),
        sa.Column("redeemed", sa.DateTime(timezone=True)),
    )


def downgrade():
    op.drop_table("admin_actions")
    op.drop_table("ticket_gifts")

"""Track SMTP handoff separately from payment and admission."""

import sqlalchemy as sa
from alembic import op

revision = "004"
down_revision = "003"


def upgrade():
    op.create_table(
        "ticket_mail_attempts",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("ticket_id", sa.Integer, sa.ForeignKey("tickets.id"), nullable=False),
        sa.Column("state", sa.String(16), nullable=False),
        sa.Column("requested_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_ticket_mail_attempts_ticket_id", "ticket_mail_attempts", ["ticket_id"])
    op.create_index("ix_ticket_mail_attempts_requested_at", "ticket_mail_attempts", ["requested_at"])


def downgrade():
    op.drop_table("ticket_mail_attempts")

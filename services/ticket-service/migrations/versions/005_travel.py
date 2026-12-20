import sqlalchemy as sa
from alembic import op

revision = "005"
down_revision = "004"


def upgrade():
    op.create_table("promos", sa.Column("code", sa.String(24), primary_key=True),
                    sa.Column("percent", sa.Integer, nullable=False))
    op.create_table("ticket_alerts",
        sa.Column("user_id", sa.Integer, primary_key=True),
        sa.Column("event_id", sa.Integer, primary_key=True),
        sa.Column("kind", sa.String(12), primary_key=True),
        sa.Column("email", sa.String(320), nullable=False),
        sa.Column("lang", sa.String(2), nullable=False),
        sa.Column("due", sa.DateTime(timezone=True), nullable=False),
        sa.Column("attempts", sa.Integer, nullable=False))
    op.create_index("ix_ticket_alerts_due","ticket_alerts",["due"])


def downgrade():
    op.drop_table("ticket_alerts")
    op.drop_table("promos")

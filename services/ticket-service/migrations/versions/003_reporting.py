"""Record currency and event title at purchase time for reporting."""

import sqlalchemy as sa
from alembic import op

revision = "003"
down_revision = "002"


def upgrade():
    op.add_column("tickets", sa.Column("currency", sa.String(3)))
    op.add_column("tickets", sa.Column("event_title", sa.String(300)))


def downgrade():
    op.drop_column("tickets", "event_title")
    op.drop_column("tickets", "currency")

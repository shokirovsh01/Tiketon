"""Store consumed/revoked refresh JWT identifiers.

Revision ID: 002_refresh_blacklist
Revises: 001_users
"""
import sqlalchemy as sa
from alembic import op

revision = "002_refresh_blacklist"
down_revision = "001_users"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "revoked_refresh_tokens",
        sa.Column("jti_hash", sa.String(length=64), primary_key=True),
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index(
        "ix_revoked_refresh_tokens_user_id",
        "revoked_refresh_tokens",
        ["user_id"],
    )
    op.create_index(
        "ix_revoked_refresh_tokens_expires_at",
        "revoked_refresh_tokens",
        ["expires_at"],
    )


def downgrade():
    op.drop_index(
        "ix_revoked_refresh_tokens_expires_at",
        table_name="revoked_refresh_tokens",
    )
    op.drop_index(
        "ix_revoked_refresh_tokens_user_id",
        table_name="revoked_refresh_tokens",
    )
    op.drop_table("revoked_refresh_tokens")

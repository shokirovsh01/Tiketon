"""Administration and account extensions."""

import sqlalchemy as sa
from alembic import op

revision = "002_control"
down_revision = "001_users"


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
    op.add_column(
        "users",
        sa.Column("blocked", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "users",
        sa.Column("session_version", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "users", sa.Column("avatar", sa.Integer(), nullable=False, server_default="0")
    )
    op.add_column(
        "users", sa.Column("cover", sa.Integer(), nullable=False, server_default="0")
    )
    op.create_table(
        "favorites",
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            primary_key=True,
        ),
        sa.Column("event_id", sa.Integer(), primary_key=True),
    )


def downgrade():
    op.drop_table("admin_actions")
    op.drop_table("favorites")
    for field in ("cover", "avatar", "session_version", "blocked"):
        op.drop_column("users", field)

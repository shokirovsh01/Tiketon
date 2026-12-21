import os
import sqlite3
import subprocess
import sys


def test_migration_upgrade_downgrade(tmp_path):
    database = tmp_path / "migration.db"
    env = {**os.environ, "DATABASE_URL": f"sqlite+aiosqlite:///{database}"}
    for operation, revision in (
        ("upgrade", "head"),
        ("downgrade", "base"),
        ("upgrade", "head"),
    ):
        subprocess.run(
            [sys.executable, "-m", "alembic", operation, revision],
            env=env,
            check=True,
            capture_output=True,
            text=True,
        )
        with sqlite3.connect(database) as connection:
            tables = {
                row[0]
                for row in connection.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                )
            }
            assert ("users" in tables) == (operation == "upgrade")
            assert ("revoked_refresh_tokens" in tables) == (operation == "upgrade")
            if operation == "upgrade":
                indexes = {
                    row[1]: row[2]
                    for row in connection.execute("PRAGMA index_list(users)")
                }
                assert indexes["ix_users_email"] == 1

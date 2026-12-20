"""Prepare local Docker Compose, without merging branches or overwriting .env."""

import io
import secrets
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REVISIONS = {
    "user": "d62d2ba0ca39876a0412cc28de50c2d2df6ccef5",
    "event": "eeaf4fdbdde003c37c6ad12a3fec3709aaed2dba",
}


def prepare(root):
    config = root / ".env"
    if config.exists():
        raise SystemExit("Root .env exists. See README for manual setup.")
    lines = [
        f"{name}={secrets.token_hex(32)}"
        for name in ("JWT_SECRET_KEY", "INTERNAL_API_KEY")
    ]
    for name, revision in REVISIONS.items():
        service = f"services/{name}-service"
        if (root / service / "Dockerfile").is_file():
            continue
        context = Path(".tools/team") / revision
        data = subprocess.check_output(
            ["git", "archive", "--format=zip", revision, service], cwd=root
        )
        with zipfile.ZipFile(io.BytesIO(data)) as snapshot:
            snapshot.extractall(root / context)
        lines.append(f"{name.upper()}_CONTEXT=./{context.as_posix()}/{service}")
    with config.open("x", encoding="utf-8") as output:
        output.write("\n".join(lines) + "\n")
    print("Ready. Run docker compose up --build from the repository root.")


if __name__ == "__main__":
    prepare(ROOT)

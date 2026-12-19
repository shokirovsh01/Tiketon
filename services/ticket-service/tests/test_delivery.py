import asyncio
from email import policy
from email.parser import BytesParser

import pytest
from aiosmtpd.smtp import SMTP

from app.clients import send_confirmation
from app.db import settings


@pytest.mark.asyncio
async def test_local_smtp(monkeypatch):
    messages = []

    class Inbox:
        async def handle_DATA(self, server, session, envelope):
            messages.append(
                BytesParser(policy=policy.default).parsebytes(envelope.content)
            )
            return "250 OK"

    server = await asyncio.get_running_loop().create_server(
        lambda: SMTP(Inbox()), "127.0.0.1", 0
    )
    async with server:
        monkeypatch.setattr(settings, "smtp_host", "127.0.0.1")
        monkeypatch.setattr(settings, "smtp_port", server.sockets[0].getsockname()[1])
        monkeypatch.setattr(settings, "smtp_user", "")
        monkeypatch.setattr(settings, "smtp_password", "")
        await send_confirmation("student@example.com", 42, 10, "45.00", "TJS")
    assert len(messages) == 1
    assert "№42" in messages[0]["Subject"]
    assert "45.00 TJS" in messages[0].get_content()
    assert messages[0]["To"] == "student@example.com"

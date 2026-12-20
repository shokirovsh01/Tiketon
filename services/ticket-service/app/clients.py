import asyncio
import logging
from email.headerregistry import Address
from email.message import EmailMessage

import aiosmtplib
import httpx
from fastapi import HTTPException

from . import gmail
from .db import settings


async def client():
    async with httpx.AsyncClient(timeout=4) as http:
        yield http


async def request(http, method, url, token, operation=None, **kwargs):
    headers = {"Authorization": token}
    if operation:
        headers["Idempotency-Key"] = operation
    if method == "PATCH" and settings.internal_api_key:
        headers["X-Internal-Key"] = settings.internal_api_key
    # A PATCH can already have changed inventory when a timeout arrives.
    for attempt in range(3):
        try:
            response = await http.request(method, url, headers=headers, **kwargs)
            if response.status_code < 500:
                if response.is_success:
                    if method == "PATCH":
                        return None
                    try:
                        data = response.json()
                        if isinstance(data, dict):
                            return data
                    except ValueError:
                        pass
                    raise HTTPException(502, "INVALID_SERVICE_RESPONSE")
                if response.status_code in (401, 403, 404, 409, 422):
                    try:
                        code = response.json()["error"]["code"]
                        if not isinstance(code, str):
                            raise ValueError
                    except (ValueError, KeyError, TypeError):
                        code = "SERVICE_REJECTED"
                    raise HTTPException(response.status_code, code)
                break
            if method != "GET":
                break
        except (httpx.ConnectError, httpx.ConnectTimeout, httpx.PoolTimeout):
            # No request reached the server. Retrying is safe even for PATCH.
            if method == "PATCH" and attempt == 2:
                raise HTTPException(503, "INVENTORY_UNREACHABLE")
        except httpx.RequestError:
            if method != "GET":
                break
        if attempt < 2:
            await asyncio.sleep(0.1 * (attempt + 1))
    raise HTTPException(503, "SERVICE_UNAVAILABLE")


async def inventory(http, event_id, token, delta, operation):
    await request(
        http,
        "PATCH",
        f"{settings.event_service_url}/events/{event_id}/tickets",
        token,
        operation=operation,
        json={"delta": delta},
    )


def mail_mode():
    """Never route a Windows Gmail credential to a configurable SMTP host."""
    if settings.smtp_gmail_account:
        try:
            return "gmail" if gmail.app_password(settings.smtp_gmail_account) else "disabled"
        except (ImportError, OSError, ValueError, RuntimeError):
            return "disabled"
    if not settings.smtp_host:
        return "disabled"
    if settings.smtp_host.lower() in ("mail", "localhost", "127.0.0.1", "::1"):
        return "test"
    return "smtp"


async def send_confirmation(email, ticket_id, event_id, price, currency, seat=None, document=None, calendar=None, notice=None):
    """Return the handoff result, not a claim that the mail reached the inbox."""
    try:
        mode = mail_mode()
        if mode == "disabled":
            return mode
        if mode == "gmail":
            sender = username = gmail.account_name(settings.smtp_gmail_account)
            password = gmail.app_password(username)
            hostname, port = gmail.HOST, gmail.PORT
        else:
            sender = settings.smtp_from
            username, password = settings.smtp_user, settings.smtp_password
            hostname, port = settings.smtp_host, settings.smtp_port

        recipient = Address(addr_spec=email)
        if not recipient.domain or not recipient.username:
            raise ValueError("Invalid recipient")
        msg = EmailMessage()
        msg["From"] = Address("Ticketon", addr_spec=sender)
        msg["To"] = recipient
        if notice:
            msg["Subject"], body = notice
            msg.set_content(body)
        elif document:
            from .document import ticket_pdf
            lang = document[2]
            subject, body = {
                "ru": ("Билет", "Ваш билет с QR-кодом во вложении. Покажите его при входе. Не пересылайте свой QR-код другим людям.\n\nУчебная покупка. Деньги не списаны."),
                "tg": ("Чипта", "Чипта бо QR-рамз дар замима аст. Онро ҳангоми воридшавӣ нишон диҳед. Рамзро ба дигарон нафиристед.\n\nХариди омӯзишӣ. Пул ситонида нашуд."),
                "en": ("Ticket", "Your QR ticket is attached. Show it at entry. Keep your QR code private.\n\nTraining purchase. No payment was taken."),
            }[lang]
            msg["Subject"] = f"Ticketon · {subject} №{ticket_id}"
            msg.set_content(f"{body}\n{price} {currency}")
            msg.add_attachment(await asyncio.to_thread(ticket_pdf, *document),
                               maintype="application", subtype="pdf",
                               filename=f"ticketon-{ticket_id}.pdf")
        else:
            msg["Subject"] = f"Ticketon · Билет №{ticket_id}"
            position = " Ряд {}, место {}.".format(*seat.split("-")) if seat else ""
            msg.set_content(
                f"Покупка подтверждена. Билет №{ticket_id}, мероприятие №{event_id}.{position} Сумма {price} {currency}."
            )
        if calendar:
            msg.add_attachment(calendar, maintype="text", subtype="calendar", filename="ticketon.ics")
        refused, _ = await aiosmtplib.send(
            msg, recipients=[recipient.addr_spec],
            hostname=hostname, port=port,
            username=username or None, password=password or None,
            use_tls=port == 465,
            start_tls=True if username and port != 465 else None,
            validate_certs=True, timeout=12,
        )
        if refused:
            return "failed"
        return "test" if mode == "test" else "accepted"
    except Exception as exc:
        # SMTP errors can include addresses or parts of an authentication exchange.
        logging.warning("Ticket %s email failed (%s)", ticket_id, type(exc).__name__)
        return "failed"

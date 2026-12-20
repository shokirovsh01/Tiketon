import asyncio
import logging
from email.message import EmailMessage

import aiosmtplib
import httpx
from fastapi import HTTPException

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


async def send_confirmation(email, ticket_id, event_id, price, currency, seat=None, document=None):
    if not settings.smtp_host:
        return
    try:
        msg = EmailMessage()
        msg["From"] = settings.smtp_from
        msg["To"] = email
        msg["Subject"] = f"Ticketon · Билет №{ticket_id}"
        position = " Ряд {}, место {}.".format(*seat.split("-")) if seat else ""
        msg.set_content(
            f"Покупка подтверждена. Билет №{ticket_id}, мероприятие №{event_id}.{position} Сумма {price} {currency}."
        )
        if document:
            from .document import ticket_pdf
            lang = document[2]
            subject, body = {
                "ru": ("Билет", "Ваш билет с QR-кодом в приложенном PDF. Учебная покупка."),
                "tg": ("Чипта", "Чиптаи шумо бо QR-рамз дар файли PDF аст. Хариди омӯзишӣ."),
                "en": ("Ticket", "Your QR ticket is attached as a PDF. Training purchase."),
            }[lang]
            msg.replace_header("Subject", f"Ticketon · {subject} №{ticket_id}")
            msg.set_content(f"{body} {price} {currency}")
            msg.add_attachment(await asyncio.to_thread(ticket_pdf, *document),
                               maintype="application", subtype="pdf",
                               filename=f"ticketon-{ticket_id}.pdf")
        await aiosmtplib.send(
            msg,
            hostname=settings.smtp_host,
            port=settings.smtp_port,
            username=settings.smtp_user or None,
            password=settings.smtp_password or None,
            use_tls=settings.smtp_port == 465,
            start_tls=True if settings.smtp_user and settings.smtp_port != 465 else None,
            timeout=8,
        )
    except Exception:
        logging.exception("Email delivery failed for ticket %s", ticket_id)

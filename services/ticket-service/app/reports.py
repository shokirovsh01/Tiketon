"""Admin-only reports. Timeseries and exports never include customer data or codes."""

import asyncio
from datetime import datetime, timedelta, timezone
from io import BytesIO
from typing import Annotated, Literal

import xlsxwriter
from fastapi import APIRouter, Depends, Query
from fastapi.responses import JSONResponse, Response
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from .access import Identifier, Principal, identity, require_admin
from .db import AdminAction, Incident, Ticket, get_db


def moderator(auth: Principal = Depends(identity)):
    require_admin(auth)
    return auth


router = APIRouter(prefix="/tickets/admin", tags=["reports"])
DB = Annotated[AsyncSession, Depends(get_db)]
Admin = Annotated[Principal, Depends(moderator)]
ZONE = timezone(timedelta(hours=5))
PRIVATE = {"Cache-Control": "private, no-store"}


@router.get("/history")
async def history(
    db: DB, _: Admin, before: int = Query(2147483647, ge=1, le=2147483647)
):
    return (
        await db.scalars(
            select(AdminAction)
            .where(AdminAction.id < before)
            .order_by(AdminAction.id.desc())
            .limit(50)
        )
    ).all()


@router.get("/pulse")
async def pulse(db: DB, _: Admin):
    now = datetime.now(ZONE)
    first = now.replace(minute=0, second=0, microsecond=0) - timedelta(hours=23)
    bins = [
        {"time": (first + timedelta(hours=i)).isoformat(), "count": 0}
        for i in range(24)
    ]
    # SQLite returns naive UTC timestamps, PostgreSQL returns timezone-aware values.
    stamps = await db.stream_scalars(
        select(Ticket.created_at).where(
            Ticket.created_at >= first.astimezone(timezone.utc),
            Ticket.status.in_(["confirmed", "used"]),
        )
    )
    async for stamp in stamps:
        at = stamp if stamp.tzinfo else stamp.replace(tzinfo=timezone.utc)
        index = int((at - first).total_seconds() // 3600)
        if 0 <= index < 24:
            bins[index]["count"] += 1
    return JSONResponse({"bins": bins, "as_of": now.isoformat()}, headers=PRIVATE)


@router.get("/occupancy/{event_id}")
async def occupancy(event_id: Identifier, db: DB, _: Admin):
    rows = await db.execute(
        select(Ticket.seat, Ticket.status).where(
            Ticket.event_id == event_id,
            Ticket.status.in_(["confirmed", "used"]),
            Ticket.seat.is_not(None),
        )
    )
    return JSONResponse({"seats": dict(rows.all())}, headers=PRIVATE)


def workbook(rows):
    output = BytesIO()
    with xlsxwriter.Workbook(
        output,
        {"in_memory": True, "strings_to_formulas": False, "strings_to_urls": False},
    ) as book:
        page = book.add_worksheet("Продажи")
        head = book.add_format(
            {
                "font_color": "#FFFFFF",
                "bg_color": "#343DCE",
                "bold": True,
                "valign": "vcenter",
            }
        )
        cash = book.add_format({"num_format": "#,##0.00"})
        page.freeze_panes(1, 0)
        page.set_row(0, 28)
        for i, (label, width) in enumerate(
            zip(
                [
                    "ID события",
                    "Событие",
                    "Статус",
                    "Валюта",
                    "Количество",
                    "Оборот",
                    "Возвраты",
                ],
                [15, 46, 20, 14, 17, 18, 18],
            )
        ):
            page.set_column(i, i, width)
            page.write_string(0, i, label, head)
        labels = {
            "confirmed": "Оплачено",
            "used": "Использовано",
            "cancelled": "Отменено",
        }
        for i, (eid, title, status, currency, count, amount) in enumerate(rows, 1):
            page.write_number(i, 0, eid)
            page.write_string(i, 1, title or f"№ {eid}")
            page.write_string(i, 2, labels[status])
            page.write_string(i, 3, currency or "TJS")
            page.write_number(i, 4, count)
            page.write_number(i, 5, 0 if status == "cancelled" else float(amount), cash)
            page.write_number(i, 6, float(amount) if status == "cancelled" else 0, cash)
        page.autofilter(0, 0, max(1, len(rows)), 6)
    return output.getvalue()


@router.get("/report.xlsx")
async def export(db: DB, admin: Admin, days: Literal["all", "7", "30"] = "all"):
    query = select(
        Ticket.event_id,
        func.max(Ticket.event_title),
        Ticket.status,
        Ticket.currency,
        func.count(Ticket.id),
        func.sum(Ticket.price),
    ).where(Ticket.status.in_(["confirmed", "cancelled", "used"]))
    if days != "all":
        query = query.where(
            Ticket.created_at >= datetime.now(timezone.utc) - timedelta(days=int(days))
        )
    rows = await db.execute(
        query.group_by(Ticket.event_id, Ticket.status, Ticket.currency).order_by(
            Ticket.event_id, Ticket.status
        )
    )
    data = await asyncio.to_thread(workbook, rows.all())
    db.add(AdminAction(actor=str(admin.uid), action="report.xlsx", target=days))
    await db.commit()
    return Response(
        data,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            **PRIVATE,
            "Content-Disposition": f'attachment; filename="ticketon-{days}.xlsx"',
        },
    )


@router.get("/incidents")
async def incidents(db: DB, _: Admin):
    return (
        await db.scalars(select(Incident).order_by(Incident.id.desc()).limit(50))
    ).all()

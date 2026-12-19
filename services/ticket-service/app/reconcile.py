"""Resolve an uncertain PATCH only after checking the Event Service log."""

import argparse
import asyncio

from sqlalchemy import select

from .db import Ticket, engine, sessions


async def run(operation, result):
    async with sessions.begin() as db:
        query = select(Ticket).where(Ticket.status.in_(["reserving", "returning"]))
        if operation:
            query = query.with_for_update()
        for t in await db.scalars(query):
            key = f"ticket-{t.id}-{t.status}"
            if not operation:
                print(key, "event", t.event_id, "user", t.user_id)
            elif operation == key:
                if t.status == "reserving" and result == "rejected":
                    await db.delete(t)
                else:
                    t.status = (
                        "cancelled"
                        if t.status == "returning" and result == "applied"
                        else "confirmed"
                    )
                return
        if operation:
            raise SystemExit("Pending operation not found")


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--operation")
    parser.add_argument("--result", choices=["applied", "rejected"])
    args = parser.parse_args()
    if bool(args.operation) != bool(args.result):
        parser.error("Specify both --operation and --result")
    try:
        await run(args.operation, args.result)
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(main())

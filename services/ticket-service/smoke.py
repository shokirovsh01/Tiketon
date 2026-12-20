"""Run only against local test data. Creates a user and a cancelled ticket."""

import argparse
import secrets

import httpx


def verify(http, event_id, seat):
    def call(method, path, status=200, **kwargs):
        result = http.request(method, path, **kwargs)
        if result.status_code != status:
            raise RuntimeError(
                f"{method} {path}: expected {status}, got {result.status_code}"
            )
        return result.json()

    account = dict(
        email=f"qa-{secrets.token_hex(8)}@example.com", password=secrets.token_hex(16)
    )
    call("POST", "/register", 201, json=account)
    login = call("POST", "/login", json=account)
    http.headers["Authorization"] = "Bearer " + login["access_token"]

    def info():
        return call("GET", f"/ui/event/{event_id}")

    before = info()
    if not before["available_tickets"] or bool(before.get("seat_layout")) != bool(seat):
        raise ValueError(
            "Choose an available event and supply --seat only for seated events"
        )
    if seat and seat in before["blocked_seats"]:
        raise ValueError("Seat already taken")
    headers = {"Idempotency-Key": secrets.token_hex(16)}

    def buy():
        return call(
            "POST",
            "/tickets",
            201,
            headers=headers,
            json={"event_id": event_id, "seat": seat},
        )

    ticket = buy()
    path = f"/tickets/{ticket['id']}"
    try:
        if buy()["id"] != ticket["id"] or call("GET", path)["status"] != "confirmed":
            raise RuntimeError("Purchase replay mismatch")
        after = info()
        if after["available_tickets"] != before["available_tickets"] - 1:
            raise RuntimeError("Inventory mismatch after purchase")
        if seat and seat not in after["blocked_seats"]:
            raise RuntimeError("Purchased seat still available")
    finally:
        call("DELETE", path)
    restored = info()
    if restored["available_tickets"] != before["available_tickets"] or (
        seat and seat in restored["blocked_seats"]
    ):
        raise RuntimeError("Refund failed to release inventory")
    print("OK: registration, login, purchase, replay, refund", path)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("event_id", type=int)
    parser.add_argument("--seat")
    args = parser.parse_args()
    with httpx.Client(
        base_url="http://127.0.0.1:8080", timeout=15, trust_env=False
    ) as client:
        verify(client, args.event_id, args.seat)

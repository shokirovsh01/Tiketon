"""Issuer-backed passes. Private keys are loaded only by the Ticket Service."""

import asyncio
import hashlib
import json
import time
from io import BytesIO
from pathlib import Path
from typing import Literal
from zipfile import ZIP_DEFLATED, ZipFile

import jwt
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse, Response
from PIL import Image, ImageDraw
from sqlalchemy.ext.asyncio import AsyncSession

from .access import Identifier, find_ticket, identity, pass_code
from .db import get_db, settings

router = APIRouter(prefix="/tickets", tags=["wallet"])
PRIVATE = {"Cache-Control": "private, no-store"}


def ready():
    s = settings
    return {
        "apple": bool(
            s.apple_pass_type_id
            and s.apple_team_id
            and all(
                Path(path).is_file()
                for path in (s.apple_pass_cert, s.apple_pass_key, s.apple_wwdr_cert)
            )
        ),
        "google": bool(
            s.google_wallet_class_id
            and s.google_wallet_origin
            and Path(s.google_wallet_service_account).is_file()
        ),
    }


def icon(size):
    image = Image.new("RGBA", (size, size), "#171d44")
    pen = ImageDraw.Draw(image)
    pen.rounded_rectangle(
        (size * 0.12, size * 0.24, size * 0.88, size * 0.76),
        radius=size * 0.08,
        fill="#d7ff60",
    )
    for x in (0.12, 0.88):
        pen.ellipse(
            ((x - 0.075) * size, size * 0.425, (x + 0.075) * size, size * 0.575),
            fill="#171d44",
        )
    for y in (0.31, 0.47, 0.63):
        pen.rectangle(
            (size * 0.59, size * y, size * 0.62, size * (y + 0.07)), fill="#171d44"
        )
    data = BytesIO()
    image.save(data, "PNG")
    return data.getvalue()


def encode(data):
    return json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode()


def apple(ticket):
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.serialization import pkcs7

    s = settings
    code = pass_code(ticket)
    body = {
        "formatVersion": 1,
        "passTypeIdentifier": s.apple_pass_type_id,
        "teamIdentifier": s.apple_team_id,
        "organizationName": "Ticketon",
        "description": "Ticketon · " + (ticket.event_title or "Ticket"),
        "serialNumber": f"ticketon-{ticket.id}-{ticket.user_id}",
        "logoText": "ticketon",
        "backgroundColor": "rgb(23,29,68)",
        "foregroundColor": "rgb(255,255,255)",
        "labelColor": "rgb(215,255,96)",
        "generic": {
            "primaryFields": [
                {
                    "key": "title",
                    "label": "TICKETON",
                    "value": ticket.event_title or "Ticket",
                }
            ],
            "secondaryFields": [
                {"key": "number", "label": "№", "value": str(ticket.id)},
                {"key": "seat", "label": "МЕСТО / SEAT", "value": ticket.seat or "—"},
            ],
        },
        "barcodes": [
            {
                "format": "PKBarcodeFormatQR",
                "message": code,
                "messageEncoding": "iso-8859-1",
            }
        ],
    }
    files = {
        "pass.json": encode(body),
        "icon.png": icon(29),
        "icon@2x.png": icon(58),
        "icon@3x.png": icon(87),
    }
    # PassKit mandates SHA-1 for manifest entries. The detached signature uses SHA-256.
    manifest = encode(
        {
            key: hashlib.sha1(value, usedforsecurity=False).hexdigest()
            for key, value in files.items()
        }
    )
    signer = x509.load_pem_x509_certificate(Path(s.apple_pass_cert).read_bytes())
    wwdr = x509.load_pem_x509_certificate(Path(s.apple_wwdr_cert).read_bytes())
    key = serialization.load_pem_private_key(
        Path(s.apple_pass_key).read_bytes(),
        password=s.apple_pass_password.encode() or None,
    )
    signature = (
        pkcs7.PKCS7SignatureBuilder()
        .set_data(manifest)
        .add_signer(signer, key, hashes.SHA256())
        .add_certificate(wwdr)
        .sign(
            serialization.Encoding.DER,
            [pkcs7.PKCS7Options.Binary, pkcs7.PKCS7Options.DetachedSignature],
        )
    )
    output = BytesIO()
    with ZipFile(output, "w", ZIP_DEFLATED) as bundle:
        for name, data in files.items():
            bundle.writestr(name, data)
        bundle.writestr("manifest.json", manifest)
        bundle.writestr("signature", signature)
    return output.getvalue()


def google(ticket):
    s = settings
    account = json.loads(Path(s.google_wallet_service_account).read_text("utf-8"))
    issuer, suffix = s.google_wallet_class_id.split(".", 1)
    if not issuer.isdecimal() or not suffix:
        raise ValueError("Invalid Generic Class ID")

    def label(value):
        return {"defaultValue": {"language": "ru", "value": value}}

    obj = {
        "id": f"{issuer}.tk_{ticket.id}_{ticket.user_id}",
        "classId": s.google_wallet_class_id,
        "state": "ACTIVE",
        "cardTitle": label("Ticketon"),
        "header": label(ticket.event_title or "Билет"),
        "hexBackgroundColor": "#171D44",
        "subheader": label(f"№ {ticket.id} · {ticket.seat or 'Входной'}"),
        "barcode": {"type": "QR_CODE", "value": pass_code(ticket)},
    }
    token = jwt.encode(
        {
            "iss": account["client_email"],
            "aud": "google",
            "typ": "savetowallet",
            "origins": [s.google_wallet_origin],
            "iat": int(time.time()),
            "payload": {"genericObjects": [obj]},
        },
        account["private_key"],
        algorithm="RS256",
    )
    return "https://pay.google.com/gp/v/save/" + token


@router.get("/me/wallets")
async def options(_=Depends(identity)):
    return JSONResponse(ready(), headers=PRIVATE)


@router.get("/{id}/wallet/{provider}")
async def save(
    id: Identifier,
    provider: Literal["apple", "google"],
    auth=Depends(identity),
    db: AsyncSession = Depends(get_db),
):
    ticket = await find_ticket(db, auth.uid, id)
    if ticket.status != "confirmed":
        raise HTTPException(409, "INVALID_PASS")
    if not ready()[provider]:
        raise HTTPException(503, "WALLET_DISABLED")
    try:
        if provider == "google":
            return JSONResponse(
                {"url": await asyncio.to_thread(google, ticket)}, headers=PRIVATE
            )
        return Response(
            await asyncio.to_thread(apple, ticket),
            media_type="application/vnd.apple.pkpass",
            headers={
                **PRIVATE,
                "Content-Disposition": f'attachment; filename="ticketon-{id}.pkpass"',
            },
        )
    except (ValueError, KeyError, TypeError, OSError, jwt.PyJWTError, ImportError):
        raise HTTPException(503, "WALLET_DISABLED") from None

"""Optional Windows credential for Ticketon's Gmail SMTP submission only."""
import re

HOST = "smtp.gmail.com"
PORT = 465


def account_name(email: str) -> str:
    email = email.strip().lower()
    if not re.fullmatch(r"[a-z0-9.]+@gmail[.]com", email):
        raise ValueError("Expected a Gmail address")
    return email


def target(email: str) -> str:
    return "Ticketon/smtp.gmail.com/" + account_name(email)


def save_app_password(email: str, password: str) -> None:
    from win32ctypes.pywin32 import win32cred

    win32cred.CredWrite({
        "TargetName": target(email),
        "Type": win32cred.CRED_TYPE_GENERIC,
        "UserName": account_name(email),
        "CredentialBlob": password,
        "Persist": win32cred.CRED_PERSIST_LOCAL_MACHINE,
        "Comment": "Ticketon · Gmail SMTP",
    })


def app_password(email: str) -> str:
    from win32ctypes.pywin32 import win32cred

    from win32ctypes.pywin32 import pywintypes

    try:
        entry = win32cred.CredRead(target(email), win32cred.CRED_TYPE_GENERIC)
    except pywintypes.error as exc:
        raise RuntimeError("Ticketon Gmail credential unavailable") from exc
    if entry["UserName"] != account_name(email):
        raise ValueError("Gmail account mismatch")
    return entry["CredentialBlob"].decode("utf-16-le")

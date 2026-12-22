"""Public HTTP(S) destination validation for the HLS proxy."""
import asyncio
import ipaddress
import socket
from urllib.parse import urlsplit

class UnsafeURL(ValueError):
    pass

def _validate(url: str) -> str:
    try:
        p = urlsplit(url)
        port = p.port
    except (TypeError, ValueError) as exc:
        raise UnsafeURL("Invalid URL") from exc
    if p.scheme.lower() not in ("http", "https") or not p.hostname:
        raise UnsafeURL("Only absolute HTTP(S) URLs are accepted")
    if p.username or p.password:
        raise UnsafeURL("URL credentials are not accepted")
    if port not in (None, 80, 443):
        raise UnsafeURL("Only ports 80 and 443 are accepted")
    host = p.hostname.rstrip(".").lower()
    try:
        addresses = [ipaddress.ip_address(host)]
    except ValueError:
        try:
            rows = socket.getaddrinfo(host, port or (443 if p.scheme == "https" else 80), type=socket.SOCK_STREAM)
            addresses = [ipaddress.ip_address(row[4][0]) for row in rows]
        except (OSError, UnicodeError) as exc:
            raise UnsafeURL("Host could not be resolved") from exc
    if not addresses or any(not address.is_global for address in addresses):
        raise UnsafeURL("Private or reserved network destinations are blocked")
    return url

async def validate_public_url(url: str) -> str:
    return await asyncio.to_thread(_validate, url)

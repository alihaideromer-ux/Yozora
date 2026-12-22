"""Rewrite HLS child playlists, segments, keys and map URIs through the proxy."""
from urllib.parse import quote, urljoin
import re

_URI = re.compile(r'URI="([^"]+)"')

def proxy_url(base: str, absolute: str, referer: str = "") -> str:
    out = base.rstrip("/") + "/proxy/stream?url=" + quote(absolute, safe="")
    if referer:
        out += "&referer=" + quote(referer, safe="")
    return out

def rewrite_playlist(body: str, upstream_url: str, proxy_base: str, referer: str = "") -> str:
    output = []
    for line in body.splitlines():
        stripped = line.strip()
        if not stripped:
            output.append(line)
        elif stripped.startswith("#"):
            def replace(match):
                absolute = urljoin(upstream_url, match.group(1))
                return 'URI="' + proxy_url(proxy_base, absolute, referer) + '"'
            output.append(_URI.sub(replace, line))
        else:
            output.append(proxy_url(proxy_base, urljoin(upstream_url, stripped), referer))
    return "\n".join(output) + "\n"

def is_playlist(url: str, content_type: str) -> bool:
    return url.split("?", 1)[0].lower().endswith(".m3u8") or "mpegurl" in (content_type or "").lower()

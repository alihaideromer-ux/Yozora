"""Standalone HLS proxy adapted from AniKoKo's proxy and playlist approach."""
import os
from urllib.parse import urljoin
import httpx
from fastapi import FastAPI, HTTPException, Request, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response, StreamingResponse
from playlist import is_playlist, rewrite_playlist
from url_guard import UnsafeURL, validate_public_url

APP_NAME = "Yozora HLS Proxy"
PROXY_BASE = os.getenv("PUBLIC_PROXY_BASE", "").rstrip("/")
USER_AGENT = os.getenv("UPSTREAM_USER_AGENT", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124.0 Safari/537.36")
MAX_PLAYLIST_BYTES = 5 * 1024 * 1024
CHUNK_SIZE = 64 * 1024
app = FastAPI(title=APP_NAME, version="0.1.0")
origins = [x.strip() for x in os.getenv("CORS_ORIGINS", "*").split(",") if x.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=False, allow_methods=["GET","OPTIONS"], allow_headers=["*"], expose_headers=["Content-Range","Accept-Ranges","Content-Length","Content-Type"])

@app.get("/")
async def root():
    return {"name": APP_NAME, "version": "0.1.0", "health": "/health", "stream": "/proxy/stream?url=https%3A%2F%2Fexample.com%2Fmaster.m3u8"}

@app.get("/health")
async def health():
    return {"status": "ok", "service": APP_NAME, "version": "0.1.0"}

async def open_upstream(url: str, referer: str, range_header: str | None):
    headers = {"User-Agent": USER_AGENT}
    if referer:
        headers["Referer"] = referer
    if range_header:
        headers["Range"] = range_header
    client = httpx.AsyncClient(timeout=httpx.Timeout(30.0, read=None), follow_redirects=False, headers=headers)
    current = url
    try:
        for hop in range(6):
            await validate_public_url(current)
            response = await client.send(client.build_request("GET", current), stream=True)
            location = response.headers.get("location")
            if response.status_code not in (301,302,303,307,308) or not location:
                return client, response
            await response.aclose()
            if hop == 5:
                raise HTTPException(502, "Too many upstream redirects")
            current = urljoin(str(response.url), location)
        raise HTTPException(502, "Too many upstream redirects")
    except UnsafeURL as exc:
        await client.aclose()
        raise HTTPException(400, str(exc)) from exc
    except Exception:
        await client.aclose()
        raise

@app.get("/proxy/stream")
async def proxy_stream(request: Request, url: str = Query(..., min_length=8), referer: str = ""):
    if not PROXY_BASE:
        # Render/Vercel deployments should set this to their public service URL.
        base = str(request.base_url).rstrip("/")
    else:
        base = PROXY_BASE
    client, upstream = await open_upstream(url, referer, request.headers.get("range", ""))
    if upstream.status_code >= 400 and upstream.status_code != 416:
        status = upstream.status_code
        await upstream.aclose(); await client.aclose()
        raise HTTPException(status, "Upstream returned an error")
    content_type = upstream.headers.get("content-type", "application/octet-stream")
    if is_playlist(str(upstream.url), content_type):
        try:
            raw = await upstream.aread()
            if len(raw) > MAX_PLAYLIST_BYTES:
                raise HTTPException(502, "Playlist exceeds configured size limit")
            body = rewrite_playlist(raw.decode("utf-8-sig", errors="replace"), str(upstream.url), base, referer)
            return Response(body, media_type="application/vnd.apple.mpegurl", headers={"Access-Control-Allow-Origin":"*", "Cache-Control":"no-store"})
        finally:
            await upstream.aclose(); await client.aclose()
    headers = {"Access-Control-Allow-Origin":"*", "Accept-Ranges":"bytes", "Cache-Control":"no-store"}
    for key in ("content-length","content-range","accept-ranges"):
        if key in upstream.headers:
            headers[key.title()] = upstream.headers[key]
    async def stream():
        try:
            async for chunk in upstream.aiter_bytes(CHUNK_SIZE):
                yield chunk
        finally:
            await upstream.aclose(); await client.aclose()
    return StreamingResponse(stream(), status_code=upstream.status_code, media_type=content_type, headers=headers)

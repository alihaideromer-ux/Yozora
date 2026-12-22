# Yozora HLS Proxy — isolated backend v1

This is a small standalone FastAPI service for the HLS playback infrastructure. It adapts the useful proxy pattern from [AniKoKo](https://github.com/faisaljs/AniKoKo): upstream Referer forwarding, Range forwarding, redirect validation, and M3U8 URL rewriting.

It is deliberately separate from the Yozora catalogue and from the production branch. It does not include AniKoKo's DesiDubAnime scraper or embed resolvers; those are a separate integration layer.

## What it provides

- `GET /health` — service health check.
- `GET /proxy/stream?url=<encoded-url>&referer=<optional-url>` — proxy HLS playlists, segments, keys, maps, and direct media.
- Rewrites relative playlist lines and quoted `URI=` attributes to route child requests through this service.
- Forwards browser Range requests and upstream Content-Range / Accept-Ranges headers.
- Validates every upstream and redirect destination as a public HTTP(S) address, blocking private/reserved destinations and nonstandard ports.
- Limits playlist bodies to 5 MiB.

## Run locally

From this directory:

```bash
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --host 127.0.0.1 --port 8000
```

Set `PUBLIC_PROXY_BASE` to the externally reachable service origin when deploying behind a platform proxy, for example `https://your-service.example`. Set `CORS_ORIGINS` to the Yozora origin(s) instead of `*` for a production deployment. The service URL must be HTTPS for browser playback.

## Deployment

The included Dockerfile can be used by a container host. Configure its start command as `uvicorn main:app --host 0.0.0.0 --port $PORT` if the host does not use the Dockerfile. After deployment, verify `/health` before entering the service origin in HLS Lab's Optional Proxy Endpoint field.

## Important boundary

This backend is not deployed or connected to the lab yet. The branch only prepares the deployable service source. Public proxy hosting can incur bandwidth costs and should be restricted to the intended frontend origins and monitored. Do not put secrets or credentials in source control. The public-destination validation is retained to prevent the proxy from becoming a route into private networks.

## Adaptation source

- [AniKoKo proxy implementation](https://github.com/faisaljs/AniKoKo/blob/main/backend/main.py)
- [AniKoKo M3U8 rewriting](https://github.com/faisaljs/AniKoKo/blob/main/backend/utils/m3u8.py)
- [AniKoKo public URL validation](https://github.com/faisaljs/AniKoKo/blob/main/backend/utils/url.py)

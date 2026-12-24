# Yozora Cloudflare HLS Proxy

A Worker-based port of the Yozora FastAPI proxy. It is intentionally isolated from the production Yozora site.

## Endpoints

- `GET /health` — health check
- `GET /proxy/stream?url=<encoded-upstream-url>&referer=<optional-referer>` — proxy a playlist, key, map, or media segment

HLS playlists are rewritten so child playlists, segments, `URI=` key references, and `EXT-X-MAP` resources also pass through this Worker. Media bodies are streamed without buffering the complete segment. Range headers are forwarded.

## Required configuration

Set the Worker secret/variable `ALLOWED_HOSTS` to a comma-separated list of allowed upstream hostnames, for example:

```
stream-provider.example,cdn-provider.example
```

Only these hosts and their subdomains are accepted. This is deliberate: do not deploy an unrestricted public proxy. Add provider hosts only when you have permission to access them.

Set `CORS_ORIGINS` to a comma-separated list of exact application origins. The shared deployment currently allows the Yozora HLS Lab preview, Yozora integration/main previews and current production deployment, plus Tsukiro integration/main previews and current production deployment. Keep this list synchronized with the Vercel branch aliases; do not use `*` for a public deployment. CORS limits browser access by origin but is not authentication, so keep `ALLOWED_HOSTS` narrow.

## Deploy

1. In Cloudflare, open **Workers & Pages** and create a Worker.
2. Connect the GitHub repository `alihaideromer-ux/Yozora`.
3. Select branch `hls-cloudflare-worker-v1` and set the build/deploy directory to `hls-lab/cloudflare-worker`.
4. Deploy, then set `ALLOWED_HOSTS` in Worker Settings → Variables.
5. Verify `/health` returns JSON with `status: ok`.
6. Test a permitted HLS source using `/proxy/stream?url=` with the upstream URL URL-encoded.

## Security and limits

- Only HTTP(S), standard ports, and explicitly allowlisted upstream hosts are accepted.
- Local/private hostnames and common private IPv4 ranges are blocked.
- CORS is not authentication. Keep the upstream allowlist narrow and monitor usage.
- Cloudflare Worker execution, subrequest, and response-size limits apply. Very long live streams and provider-specific anti-bot requirements need separate testing.
- The Worker forwards a supplied Referer; it does not bypass authentication, DRM, geo restrictions, or provider access controls.

## Relationship to the FastAPI reference

The existing `hls-lab/backend-proxy` remains unchanged as the Python reference implementation. This Worker is a separate port for Cloudflare deployment.

## Playlist rewrite tests

The URL-rewriting logic is isolated in `src/playlist.mjs` and can be tested without deploying the Worker:

```sh
node tests/playlist.test.mjs
```

The test covers master-playlist variants, absolute and relative child URLs, preserved query strings, AES-128 key URIs, `EXT-X-MAP` initialization-map URIs, and media segment paths. It tests URL rewriting only; it does not verify upstream availability, decryption, or actual browser decoding.

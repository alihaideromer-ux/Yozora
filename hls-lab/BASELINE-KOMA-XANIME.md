# Yozora HLS Lab — Koma/Xanime playback baseline

Date: 2026-12-23

## Verified on a real mobile browser

- AniList ID: 16498 (Attack on Titan)
- Episode: 1
- Audio type: Sub
- Provider: Koma-compatible Xanime resolver
- Provider result: Xanime Source 1
- CDN host: xanivsrc5.org
- Delivery: Yozora Cloudflare HLS proxy
- Result: video playback confirmed; player displayed the green Playing state.

## Verified pipeline

1. Browser resolves AniList metadata.
2. Worker runs the Xanime provider search and exact episode/source matching.
3. Worker allowlist accepts the returned CDN host.
4. HLS proxy fetches and rewrites the manifest and child media URLs.
5. hls.js plays the proxied stream.

## Known scope

- This confirms one real title/episode/sub source, not every episode or dub.
- HLS audio/subtitle selectors are present; separate external subtitle-file playback has not yet been verified.
- Production main is unchanged. Continue integration work on hls-cloudflare-worker-v1.

## Expanded playback confirmations (user-tested)

- Episode 1 / Sub: playback confirmed through `xanivsrc5.org`.
- Episode 2 / Sub: playback confirmed; consecutive episode resolution works for this title.
- Episode 1 / Dub: playback confirmed through `xanivsrc3.org`.
- Cloudflare Worker `ALLOWED_HOSTS` includes both Xanime CDN hosts.

These are browser playback confirmations reported by the user. They do not establish that every episode, title, source, or subtitle track works.

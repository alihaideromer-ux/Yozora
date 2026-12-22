# Yozora HLS Lab v1

An isolated browser-side HLS playback test page, now using a reusable player adapter based on the playback flow in [AniKoKo](https://github.com/faisaljs/AniKoKo). It remains separate from production Yozora.

## Open

When the `hls-lab-v1` branch is deployed by Vercel, open `/hls-lab/`.

## Adapted from AniKoKo

- Native HLS is attempted first, followed by hls.js when native playback is unavailable.
- hls.js uses worker-backed playback and a 30-second buffer target.
- Manifest and quality-level events are exposed to the lab UI.
- Fatal network errors trigger a load restart; fatal media errors trigger media recovery.
- A playback watchdog reports streams that do not produce playable media.
- Source changes and manual reloads can preserve the current playback position.
- The adapter accepts an optional proxy base and a source object with a `referer` field, matching the URL shape expected by a compatible proxy.

The reusable implementation is in `anikoko-adapter.js`.

## Current boundary

The proxy option is only a client-side integration point. No AniKoKo backend has been deployed or connected here. A static Vercel frontend cannot run AniKoKo's FastAPI proxy by itself. Sources that require Referer forwarding, Range handling, or M3U8 rewriting still need a separately hosted backend. The lab does not bypass CORS or upstream restrictions.

## Test sequence

1. Load a sample stream and verify playback.
2. Check Auto and individual quality levels.
3. Change playback speed.
4. Switch M3U8 sources while playing and check position restoration.
5. Test representative sources from the project's source collection.
6. Save the event log for failures before deciding which backend pieces to deploy.

The production Yozora `index.html` is not modified by this lab.

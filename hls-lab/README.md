# Yozora HLS Lab v1

An isolated browser-side HLS playback test page. It is intentionally separate from the production Yozora entry page.

## Open

When the `hls-lab-v1` branch is deployed by Vercel, open:

`/hls-lab/`

## Included

- hls.js 1.5.15 playback
- Native HLS fallback
- Manual M3U8 URL input and sample streams
- Quality-level selection (hls.js)
- Playback speed controls
- Source reload / source switching with playback-position restoration
- Network and media error recovery attempts
- Playback telemetry and event log

## Current boundary

This is a direct-playback browser test. It does not include a proxy or bypass browser CORS / upstream Referer restrictions. Streams that require request headers or playlist rewriting need a separately hosted backend/proxy. Do not put private API keys or credentials into this page.

## Test sequence

1. Open `/hls-lab/` on the preview deployment.
2. Load a sample stream and verify playback.
3. Check Auto and individual quality levels.
4. Change playback speed.
5. Load another M3U8 while playing and check that the position is restored.
6. Test representative sources from the project's source collection.
7. Record failures with the event log before deciding whether proxy support is needed.

The main Yozora `index.html` is not modified by this lab.

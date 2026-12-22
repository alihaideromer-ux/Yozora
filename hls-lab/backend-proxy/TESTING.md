# Backend verification checklist

Run locally from this directory:

```bash
pip install -r requirements.txt
pytest -q
uvicorn main:app --host 127.0.0.1 --port 8000
```

Then check:

1. `GET /health` returns `{"status":"ok"...}`.
2. A known public HLS master playlist is loaded through `/proxy/stream?url=...`.
3. The returned playlist contains proxy URLs for variants and segments.
4. A segment request returns media bytes and forwards Range when supplied.
5. A private-network URL is rejected.
6. The HLS Lab can play the same source when its Optional Proxy Endpoint is set to the deployed service's `/proxy/stream` URL.

The unit tests cover relative segment rewriting, absolute variant playlists, AES key and EXT-X-MAP URI attributes, and unsafe URL rejection. Real provider testing still needs an accessible source and a deployed backend.

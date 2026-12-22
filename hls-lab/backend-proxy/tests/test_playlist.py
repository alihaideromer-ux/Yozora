from playlist import rewrite_playlist


def test_rewrites_relative_segments_and_keeps_tags():
    body = "#EXTM3U\n#EXT-X-TARGETDURATION:6\n#EXTINF:6,\nsegment_001.ts\n#EXT-X-ENDLIST\n"
    out = rewrite_playlist(body, "https://cdn.example/path/master.m3u8", "https://proxy.example", "")
    assert "#EXT-X-TARGETDURATION:6" in out
    assert "https://proxy.example/proxy/stream?url=https%3A%2F%2Fcdn.example%2Fpath%2Fsegment_001.ts" in out


def test_rewrites_key_and_map_uri_attributes():
    body = '#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="keys/key.bin"\n#EXT-X-MAP:URI="init.mp4"\nseg.m4s\n'
    out = rewrite_playlist(body, "https://cdn.example/vod/index.m3u8", "https://proxy.example", "https://origin.example/watch")
    assert 'URI="https://proxy.example/proxy/stream?url=https%3A%2F%2Fcdn.example%2Fvod%2Fkeys%2Fkey.bin&referer=https%3A%2F%2Forigin.example%2Fwatch"' in out
    assert "https%3A%2F%2Fcdn.example%2Fvod%2Finit.mp4" in out
    assert "https%3A%2F%2Fcdn.example%2Fvod%2Fseg.m4s" in out


def test_rewrites_absolute_variant_playlist():
    body = "#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000\nhttps://other.example/high/index.m3u8\n"
    out = rewrite_playlist(body, "https://cdn.example/master.m3u8", "https://proxy.example")
    assert "https%3A%2F%2Fother.example%2Fhigh%2Findex.m3u8" in out

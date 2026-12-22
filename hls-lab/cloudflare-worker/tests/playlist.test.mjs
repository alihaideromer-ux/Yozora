import assert from "assert";
import { rewritePlaylist } from "../src/playlist.mjs";

const base = "https://cdn.example.test/anime/episode/master.m3u8";
const proxy = "https://proxy.example.test";
const referer = "https://watch.example.test/";

function upstream(proxyUrl) {
  const parsed = new URL(proxyUrl);
  assert.equal(parsed.origin, proxy);
  assert.equal(parsed.pathname, "/proxy/stream");
  assert.equal(parsed.searchParams.get("referer"), referer);
  return parsed.searchParams.get("url");
}

const master = [
  "#EXTM3U",
  "#EXT-X-VERSION:6",
  "#EXT-X-STREAM-INF:BANDWIDTH=1200000,RESOLUTION=1280x720",
  "720/index.m3u8?token=abc",
  "#EXT-X-STREAM-INF:BANDWIDTH=600000,RESOLUTION=640x360",
  "https://media.example.test/360/index.m3u8"
].join("\n");
const rewrittenMaster = rewritePlaylist(master, base, proxy, referer).trim().split("\n");
assert.equal(rewrittenMaster[0], "#EXTM3U");
assert.equal(upstream(rewrittenMaster[3]), "https://cdn.example.test/anime/episode/720/index.m3u8?token=abc");
assert.equal(upstream(rewrittenMaster[5]), "https://media.example.test/360/index.m3u8");

const media = [
  "#EXTM3U",
  "#EXT-X-TARGETDURATION:6",
  "#EXT-X-KEY:METHOD=AES-128,URI=\"../keys/key.bin?auth=1\"",
  "#EXT-X-MAP:URI=\"../init/segment.mp4\"",
  "#EXTINF:6.0,",
  "segments/00001.m4s?sig=xyz",
  "#EXT-X-ENDLIST"
].join("\r\n");
const rewrittenMedia = rewritePlaylist(media, "https://cdn.example.test/path/level/index.m3u8", proxy, referer).trim().split("\n");
assert.equal(rewrittenMedia[0], "#EXTM3U");
assert.ok(rewrittenMedia[2].startsWith("#EXT-X-KEY:METHOD=AES-128,URI="));
assert.equal(upstream(rewrittenMedia[2].match(/URI="([^"]+)"/)[1]), "https://cdn.example.test/path/keys/key.bin?auth=1");
assert.equal(upstream(rewrittenMedia[3].match(/URI="([^"]+)"/)[1]), "https://cdn.example.test/path/init/segment.mp4");
assert.equal(upstream(rewrittenMedia[5]), "https://cdn.example.test/path/level/segments/00001.m4s?sig=xyz");
assert.equal(rewrittenMedia[6], "#EXT-X-ENDLIST");

console.log("Playlist rewrite tests passed: master variants, relative/absolute URLs, query strings, AES key URI, EXT-X-MAP URI, and segment paths.");

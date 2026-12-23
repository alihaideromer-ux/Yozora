import test from "node:test";
import assert from "node:assert/strict";
import { resolveMegaPlay } from "../src/megaplay.mjs";

function withFetch(mock, run) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  return Promise.resolve().then(run).finally(() => { globalThis.fetch = original; });
}

test("MegaPlay resolves AniList ID, episode and language to a source", async () => {
  await withFetch(async (input, options) => {
    const url = new URL(input);
    if (url.pathname === "/stream/ani/154587/1/sub") {
      assert.equal(options.headers.Referer, "https://megaplay.buzz/");
      return new Response("<html><title>File 174608 - MegaPlay</title></html>");
    }
    if (url.pathname === "/stream/getSources" && url.searchParams.get("id") === "174608") {
      assert.equal(options.headers["X-Requested-With"], "XMLHttpRequest");
      return Response.json({ sources: { file: "https://media.example/master.m3u8" }, tracks: [
        { kind: "captions", file: "https://media.example/en.vtt", label: "English" },
        { kind: "thumbnails", file: "https://media.example/thumbs.vtt", label: "Thumbnails" }
      ] });
    }
    throw new Error("Unexpected request " + url.href);
  }, async () => {
    const result = await resolveMegaPlay({ anilistId:154587, ep:1, type:"sub" });
    assert.equal(result.provider, "MegaPlay");
    assert.equal(result.available, true);
    assert.equal(result.sources.length, 1);
    assert.equal(result.sources[0].url, "https://media.example/master.m3u8");
    assert.equal(result.sources[0].subtitles.length, 1);
    assert.equal(result.sources[0].subtitles[0].label, "English");
  });
});

test("MegaPlay distinguishes an unmapped AniList title", async () => {
  await withFetch(async () => new Response("<title>Error - MegaPlay</title>"), async () => {
    const result = await resolveMegaPlay({ anilistId:154587, ep:1, type:"dub" });
    assert.equal(result.found, false);
    assert.equal(result.reason, "mapping_not_found");
  });
});

test("MegaPlay rejects invalid IDs and episode values", async () => {
  await assert.rejects(resolveMegaPlay({ anilistId:0, ep:1, type:"sub" }), /valid AniList ID/);
  await assert.rejects(resolveMegaPlay({ anilistId:154587, ep:0, type:"sub" }), /valid AniList ID/);
});

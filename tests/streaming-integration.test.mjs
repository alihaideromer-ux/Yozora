import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const index = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const watch = fs.readFileSync(new URL("../watch.html", import.meta.url), "utf8");
const adapter = fs.readFileSync(new URL("../streaming/yozora-hls-player.js", import.meta.url), "utf8");

function checkInlineScripts(html, label) {
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1].trim()).filter(Boolean);
  assert.ok(scripts.length, label + " should contain an inline script");
  for (const source of scripts) new vm.Script(source, { filename: label + ".inline.js" });
}

test("Yozora catalogue exposes an episode playback entry point", () => {
  assert.match(index, /data-play-episode=/);
  assert.match(index, /watch\.html\?/);
  assert.match(index, /const VERSION="v90"/);
  assert.match(index, /Continue watching/);
  assert.match(index, /yozora_continue_watching_v1/);
});

test("watch page resolves Xanime sources through the deployed Worker", () => {
  assert.match(watch, /yozora-hls-proxy[.]alihaideromer[.]workers[.]dev/);
  assert.match(watch, /provider\/anime-search/);
  assert.match(watch, /provider\/xanime/);
  assert.match(watch, /provider\/animeparadise/);
  assert.match(watch, /provider\/megaplay/);
  assert.match(watch, /resolveAlternateProviders/);
  assert.match(watch, /AniList identity lookup/);
  assert.match(watch, /MegaPlay found a/);
  assert.match(watch, /Try alternate provider/);
  assert.match(watch, /AnimeParadise found a Sub source/);
  assert.match(watch, /proxy\/stream/);
  assert.match(watch, /Find Sub/);
  assert.match(watch, /Find Dub/);
  assert.match(watch, /setSubtitleTrack/);
  assert.match(watch, /resumeAt/);
  assert.match(watch, /timeupdate/);
  assert.match(watch, /pagehide/);
  assert.ok(watch.indexOf("var $=function(id)") < watch.indexOf('$("video").addEventListener("timeupdate"'), "DOM selector must be initialized before progress listeners");
});

test("catalogue and watch page inline JavaScript parse", () => {
  checkInlineScripts(index, "index.html");
  checkInlineScripts(watch, "watch.html");
});

test("shared HLS adapter JavaScript parses and exposes required controls", () => {
  new vm.Script(adapter, { filename: "yozora-hls-player.js" });
  for (const method of ["loadCandidates", "setQuality", "setAudioTrack", "setSubtitleTrack", "recover"]) {
    assert.ok(adapter.includes("YozoraHLSPlayer.prototype." + method));
  }
});

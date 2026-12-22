import assert from "node:assert/strict";
import { ProviderManager } from "../provider-manager.mjs";

let now = 1000;
const manager = new ProviderManager({ now: () => now, cooldownMs: 5000 });
const params = { animeId: 123, episode: 5, type: "sub" };
const calls = [];
manager.register("primary", { resolve: async p => { calls.push("primary"); throw Object.assign(new Error("blocked"), { status: 403 }); } }, { priority: 10 });
manager.register("backup", { resolve: async p => { calls.push("backup"); return { url: "https://cdn.example/ep5/master.m3u8", animeId: p.animeId, episode: p.episode, type: p.type, subtitles: [{ file: "https://cdn.example/en.vtt", label: "English" }] }; } }, { priority: 1 });

const answer = await manager.resolve(params);
assert.equal(answer.provider, "backup");
assert.equal(answer.source.episode, 5);
assert.equal(answer.source.subtitles[0].lang, "English");
assert.deepEqual(calls, ["primary", "backup"]);

calls.length = 0;
const again = await manager.resolve(params);
assert.equal(again.provider, "backup");
assert.deepEqual(calls, ["backup"], "successful provider should be preferred for the same episode and type");

const mismatch = new ProviderManager();
mismatch.register("wrong-show", { resolve: async () => ({ url: "https://cdn.example/wrong.m3u8", animeId: 999, episode: 5, type: "sub" }) });
await assert.rejects(mismatch.resolve(params), /No provider returned/);
assert.match((await mismatch.resolve(params).catch(e => e.failures[0].message)), /another anime/);

const invalid = new ProviderManager();
invalid.register("bad-url", { resolve: async () => ({ url: "javascript:alert(1)" }) });
await assert.rejects(invalid.resolve(params), /No provider returned/);

const cooldown = new ProviderManager({ now: () => now, cooldownMs: 5000 });
cooldown.register("limited", { resolve: async () => { throw Object.assign(new Error("rate limited"), { status: 429 }); } });
cooldown.register("healthy", { resolve: async () => ({ url: "https://cdn.example/ok.m3u8" }) });
assert.equal((await cooldown.resolve(params)).provider, "healthy");
assert.equal(cooldown.order(params).some(p => p.name === "limited"), false);
now += 5001;
assert.equal(cooldown.order(params).some(p => p.name === "limited"), true);

const controller = new AbortController();
controller.abort(new Error("user cancelled"));
await assert.rejects(manager.resolve(params, { signal: controller.signal }), /user cancelled/);
console.log("Provider manager tests passed: ordered fallback, preferred server, episode/type validation, URL validation, cooldown and cancellation.");

const all = new ProviderManager();
all.register("first", { resolve: async () => ({ url: "https://cdn.example/first.m3u8" }) }, { priority: 2 });
all.register("second", { resolve: async () => ({ url: "https://cdn.example/second.m3u8" }) }, { priority: 1 });
const allResult = await all.resolveAll(params);
assert.deepEqual(allResult.sources.map(source => source.url), ["https://cdn.example/first.m3u8", "https://cdn.example/second.m3u8"]);
assert.equal(allResult.sources[1].provider, "second");

/**
 * Yozora provider manager — Koma-inspired provider orchestration.
 * Provider adapters are injected; this module does not scrape provider sites.
 */
export class ProviderManager {
  constructor(options = {}) {
    this.providers = new Map();
    this.preferred = new Map();
    this.cooldowns = new Map();
    this.now = options.now || (() => Date.now());
    this.cooldownMs = options.cooldownMs || 60000;
  }

  register(name, adapter, options = {}) {
    if (!/^[a-z0-9_-]{2,32}$/i.test(name) || !adapter || typeof adapter.resolve !== "function") {
      throw new TypeError("A provider needs a valid name and resolve(params, signal) adapter.");
    }
    this.providers.set(name, { name, adapter, priority: Number(options.priority) || 0 });
    return this;
  }

  key(params) {
    return [params.animeId, params.episode, params.type || "sub"].join(":");
  }

  order(params, options = {}) {
    const key = this.key(params);
    const preferred = this.preferred.get(key);
    return [...this.providers.values()]
      .filter(provider => provider.name !== options.exclude && (this.cooldowns.get(provider.name) || 0) <= this.now())
      .sort((a, b) => (a.name === preferred ? -1 : b.name === preferred ? 1 : b.priority - a.priority));
  }

  rememberSuccess(params, providerName) {
    if (this.providers.has(providerName)) this.preferred.set(this.key(params), providerName);
  }

  markFailure(providerName, duration = this.cooldownMs) {
    if (this.providers.has(providerName)) this.cooldowns.set(providerName, this.now() + duration);
  }


  async resolveAll(params, options = {}) {
    const animeId = Number(params.animeId), episode = Number(params.episode);
    const type = params.type || "sub";
    if (!Number.isSafeInteger(animeId) || animeId < 1 || !Number.isSafeInteger(episode) || episode < 1 || !["sub", "dub"].includes(type)) throw new TypeError("Invalid anime, episode or audio type.");
    const sources = [], failures = [];
    for (const provider of this.order({ animeId, episode, type }, options)) {
      if (options.signal?.aborted) throw options.signal.reason || new Error("Resolution cancelled");
      try {
        const result = await provider.adapter.resolve({ animeId, episode, type }, options.signal);
        const list = Array.isArray(result) ? result : result ? [result] : [];
        const valid = list.map(source => this.validateSource(source, { animeId, episode, type, provider: provider.name }));
        if (!valid.length) throw new Error("Provider returned no valid sources");
        sources.push(...valid);
      } catch (error) {
        if (options.signal?.aborted) throw options.signal.reason || error;
        failures.push({ provider: provider.name, message: String(error?.message || error).slice(0, 180) });
        if (error?.status === 403 || error?.status === 429) this.markFailure(provider.name);
      }
    }
    if (!sources.length) { const error = new Error("No provider returned a valid source."); error.failures = failures; throw error; }
    this.rememberSuccess({ animeId, episode, type }, sources[0].provider);
    return { sources, failures };
  }

  async resolve(params, options = {}) {
    const animeId = Number(params.animeId), episode = Number(params.episode);
    const type = params.type || "sub";
    if (!Number.isSafeInteger(animeId) || animeId < 1 || !Number.isSafeInteger(episode) || episode < 1 ||
        !["sub", "dub"].includes(type)) throw new TypeError("Invalid anime, episode or audio type.");

    const candidates = this.order({ animeId, episode, type }, options);
    const failures = [];
    for (const provider of candidates) {
      if (options.signal?.aborted) throw options.signal.reason || new Error("Resolution cancelled");
      try {
        const result = await provider.adapter.resolve({ animeId, episode, type }, options.signal);
        const list = Array.isArray(result) ? result : result ? [result] : [];
        const valid = list.map(source => this.validateSource(source, { animeId, episode, type, provider: provider.name }));
        if (!valid.length) throw new Error("Provider returned no valid sources");
        this.rememberSuccess({ animeId, episode, type }, provider.name);
        return { provider: provider.name, source: valid[0], alternatives: valid.slice(1), failures };
      } catch (error) {
        if (options.signal?.aborted) throw options.signal.reason || error;
        failures.push({ provider: provider.name, message: String(error?.message || error).slice(0, 180) });
        if (error?.status === 403 || error?.status === 429) this.markFailure(provider.name);
      }
    }
    const error = new Error("No provider returned a valid source.");
    error.failures = failures;
    throw error;
  }

  validateSource(source, expected) {
    if (!source || typeof source.url !== "string") throw new Error("Source URL is missing");
    let url;
    try { url = new URL(source.url); } catch { throw new Error("Source URL is invalid"); }
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Source URL must be public HTTP(S)");
    if (source.animeId != null && Number(source.animeId) !== expected.animeId) throw new Error("Source belongs to another anime");
    if (source.episode != null && Number(source.episode) !== expected.episode) throw new Error("Source belongs to another episode");
    if (source.type != null && source.type !== expected.type) throw new Error("Source audio type does not match");
    return {
      url: url.href,
      provider: expected.provider,
      animeId: expected.animeId,
      episode: expected.episode,
      type: expected.type,
      referer: typeof source.referer === "string" ? source.referer : "",
      subtitles: Array.isArray(source.subtitles) ? source.subtitles.slice(0, 12).filter(track =>
        track && typeof (track.url || track.file) === "string").map(track => ({
          url: track.url || track.file,
          lang: String(track.lang || track.label || "Unknown").slice(0, 40)
        })) : []
    };
  }
}

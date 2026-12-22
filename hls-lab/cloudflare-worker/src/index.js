const APP = "Yozora HLS Proxy Worker";
const MAX_PLAYLIST_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 5;

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.CORS_ORIGINS || "").split(",").map(x => x.trim()).filter(Boolean);
  const headers = new Headers({
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Range, Content-Type",
    "Access-Control-Expose-Headers": "Content-Range, Accept-Ranges, Content-Length, Content-Type",
    "Vary": "Origin"
  });
  if (allowed.includes("*") || allowed.includes(origin)) headers.set("Access-Control-Allow-Origin", allowed.includes("*") ? "*" : origin);
  return headers;
}

function isAllowedHost(hostname, env) {
  const allowed = (env.ALLOWED_HOSTS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  const host = hostname.toLowerCase();
  return allowed.some(domain => host === domain || host.endsWith("." + domain));
}

function validateUrl(raw, env) {
  let u;
  try { u = new URL(raw); } catch (_) { throw new Error("Invalid upstream URL"); }
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Only HTTP(S) upstream URLs are allowed");
  if (u.username || u.password) throw new Error("URL credentials are not allowed");
  if (u.port && u.port !== "80" && u.port !== "443") throw new Error("Non-standard ports are not allowed");
  const h = u.hostname.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") ||
      h === "0.0.0.0" || h === "::1" || h.startsWith("127.") ||
      h.startsWith("10.") || h.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h) || h === "169.254.169.254" ||
      h.startsWith("169.254.") || h === "[::1]" || h === "[::]") {
    throw new Error("Private or local upstream hosts are blocked");
  }
  if (!isAllowedHost(h, env)) throw new Error("Upstream host is not in ALLOWED_HOSTS");
  return u;
}

function proxiedUrl(base, absolute, referer) {
  const out = new URL("/proxy/stream", base);
  out.searchParams.set("url", absolute);
  if (referer) out.searchParams.set("referer", referer);
  return out.toString();
}

function rewritePlaylist(body, upstreamUrl, proxyBase, referer) {
  return body.split(/\r?\n/).map(line => {
    const s = line.trim();
    if (!s) return line;
    if (s.startsWith("#")) {
      return line.replace(/URI="([^"]+)"/g, (_, uri) =>
        'URI="' + proxiedUrl(proxyBase, new URL(uri, upstreamUrl).toString(), referer) + '"');
    }
    return proxiedUrl(proxyBase, new URL(s, upstreamUrl).toString(), referer);
  }).join("\n") + "\n";
}

function isPlaylist(url, contentType) {
  return new URL(url).pathname.toLowerCase().endsWith(".m3u8") ||
    (contentType || "").toLowerCase().includes("mpegurl");
}

async function fetchUpstream(rawUrl, referer, range, env) {
  let current = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const u = validateUrl(current, env);
    const headers = new Headers({
      "User-Agent": env.UPSTREAM_USER_AGENT || "Mozilla/5.0 (compatible; YozoraHLSProxy/1.0)"
    });
    if (referer) headers.set("Referer", referer);
    if (range) headers.set("Range", range);
    const response = await fetch(u.toString(), { method: "GET", headers, redirect: "manual" });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get("Location");
    if (!location) return response;
    if (hop === MAX_REDIRECTS) throw new Error("Too many upstream redirects");
    current = new URL(location, u).toString();
  }
  throw new Error("Too many upstream redirects");
}

async function handle(request, env) {
  const cors = corsHeaders(request, env);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const url = new URL(request.url);
  if (url.pathname === "/health") {
    return Response.json({ status: "ok", service: APP, version: "1.0.0" }, { headers: cors });
  }
  if (url.pathname !== "/proxy/stream" || request.method !== "GET") {
    return Response.json({ error: "Not found" }, { status: 404, headers: cors });
  }
  const upstreamUrl = url.searchParams.get("url");
  const referer = url.searchParams.get("referer") || "";
  if (!upstreamUrl) return Response.json({ error: "Missing url parameter" }, { status: 400, headers: cors });
  try {
    validateUrl(upstreamUrl, env);
    if (referer) {
      const r = new URL(referer);
      if (r.protocol !== "https:" && r.protocol !== "http:") throw new Error("Invalid Referer URL");
    }
    const upstream = await fetchUpstream(upstreamUrl, referer, request.headers.get("Range"), env);
    if (upstream.status >= 400 && upstream.status !== 416) {
      return Response.json({ error: "Upstream returned an error", status: upstream.status }, { status: upstream.status, headers: cors });
    }
    const headers = new Headers(cors);
    headers.set("Cache-Control", "no-store");
    const contentType = upstream.headers.get("Content-Type") || "application/octet-stream";
    if (isPlaylist(upstream.url || upstreamUrl, contentType)) {
      const body = await upstream.arrayBuffer();
      if (body.byteLength > MAX_PLAYLIST_BYTES) return Response.json({ error: "Playlist exceeds size limit" }, { status: 502, headers });
      const text = new TextDecoder("utf-8").decode(body).replace(/^\uFEFF/, "");
      const rewritten = rewritePlaylist(text, upstream.url || upstreamUrl, url.origin, referer);
      headers.set("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
      return new Response(rewritten, { status: upstream.status, headers });
    }
    for (const key of ["Content-Length", "Content-Range", "Accept-Ranges"]) {
      const value = upstream.headers.get(key);
      if (value) headers.set(key, value);
    }
    headers.set("Content-Type", contentType);
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch (error) {
    return Response.json({ error: error && error.message ? error.message : "Proxy request failed" }, { status: 400, headers: cors });
  }
}

export default {
  async fetch(request, env) {
    return handle(request, env);
  }
};

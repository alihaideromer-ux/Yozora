const BASE_URL = "https://megaplay.buzz";
const ANILIST_API = "https://graphql.anilist.co";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36";

async function fetchWithTimeout(url, options, signal) {
  const response = await fetch(url, { ...options, signal, redirect: "follow" });
  if (!response.ok) throw new Error("MegaPlay upstream HTTP " + response.status);
  return response;
}

function normalizeTracks(tracks) {
  if (!Array.isArray(tracks)) return [];
  return tracks.slice(0, 12).filter(t => t && t.kind === "captions" && typeof t.file === "string" && /^https?:\/\//i.test(t.file))
    .map(t => ({ url: t.file, label: String(t.label || "Subtitles").slice(0, 48) }));
}

export async function resolveMegaPlay({ anilistId, ep, type = "sub" }) {
  const id = Number(anilistId), episode = Number(ep);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647 ||
      !Number.isSafeInteger(episode) || episode < 1 || episode > 2147483647 ||
      !["sub", "dub"].includes(type)) {
    throw new Error("A valid AniList ID, episode number and sub/dub type are required.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort("MegaPlay lookup timed out"), 12000);
  try {
    const embedUrl = BASE_URL + "/stream/ani/" + id + "/" + episode + "/" + type;
    const embedResponse = await fetchWithTimeout(embedUrl, {
      headers: { "User-Agent": UA, "Accept": "text/html", "Referer": BASE_URL + "/" }
    }, controller.signal);
    const html = await embedResponse.text();
    if (html.includes("<title>Error - MegaPlay</title>")) {
      return { provider: "MegaPlay", found: false, available: false, reason: "mapping_not_found",
        message: "MegaPlay has no mapping for AniList ID " + id + ", episode " + episode + " (" + type + ")." };
    }
    const fileId = html.match(/File\s+(\d+)\s+-/)?.[1];
    if (!fileId) throw new Error("MegaPlay embed page did not contain a file ID.");

    const sourcesUrl = BASE_URL + "/stream/getSources?id=" + encodeURIComponent(fileId);
    const sourcesResponse = await fetchWithTimeout(sourcesUrl, {
      headers: {
        "User-Agent": UA,
        "Accept": "application/json, text/javascript, */*; q=0.01",
        "Referer": embedUrl,
        "X-Requested-With": "XMLHttpRequest"
      }
    }, controller.signal);
    const payload = await sourcesResponse.json();
    const file = payload?.sources?.file;
    if (typeof file !== "string" || !/^https?:\/\//i.test(file)) {
      throw new Error("MegaPlay did not return a valid video source.");
    }
    return {
      provider: "MegaPlay", found: true, available: true,
      anilistId: id, episode, type,
      sources: [{
        url: file,
        referer: BASE_URL + "/",
        provider: "MegaPlay",
        subtitles: normalizeTracks(payload.tracks)
      }]
    };
  } finally {
    clearTimeout(timer);
  }
}

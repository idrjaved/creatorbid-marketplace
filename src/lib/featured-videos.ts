export type FeaturedVideoProvider = "TikTok" | "Instagram" | "YouTube";

export type FeaturedVideo = {
  url: string;
  embedUrl: string;
  provider: FeaturedVideoProvider;
};

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const TIKTOK_ID = /^\d{10,25}$/;
const INSTAGRAM_ID = /^[A-Za-z0-9_-]{1,30}$/;

export function parseFeaturedVideoUrl(value: string): FeaturedVideo | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;

  const host = url.hostname.toLowerCase();
  if (["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"].includes(host)) {
    const id =
      host === "youtu.be"
        ? url.pathname.split("/").filter(Boolean)[0]
        : url.pathname === "/watch"
          ? url.searchParams.get("v")
          : url.pathname.match(/^\/(?:shorts|embed|live)\/([A-Za-z0-9_-]{11})\/?$/)?.[1];
    if (!id || !YOUTUBE_ID.test(id)) return null;
    return {
      url: `https://www.youtube.com/watch?v=${id}`,
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
      provider: "YouTube",
    };
  }

  if (["tiktok.com", "www.tiktok.com", "m.tiktok.com"].includes(host)) {
    const match = url.pathname.match(/^\/(@[A-Za-z0-9._-]+\/)?video\/(\d{10,25})\/?$/);
    const id = match?.[2];
    if (!id || !TIKTOK_ID.test(id)) return null;
    const creatorPath = match?.[1] ?? "";
    return {
      url: `https://www.tiktok.com/${creatorPath}video/${id}`,
      embedUrl: `https://www.tiktok.com/player/v1/${id}`,
      provider: "TikTok",
    };
  }

  if (["instagram.com", "www.instagram.com"].includes(host)) {
    const match = url.pathname.match(/^\/(?:p|reel|reels)\/([A-Za-z0-9_-]{1,30})\/?$/);
    const shortcode = match?.[1];
    if (!shortcode || !INSTAGRAM_ID.test(shortcode)) return null;
    const kind = url.pathname.split("/")[1] === "p" ? "p" : "reel";
    return {
      url: `https://www.instagram.com/${kind}/${shortcode}/`,
      embedUrl: `https://www.instagram.com/${kind}/${shortcode}/embed/`,
      provider: "Instagram",
    };
  }

  return null;
}

export function isFeaturedVideoUrl(value: string): boolean {
  return parseFeaturedVideoUrl(value) !== null;
}

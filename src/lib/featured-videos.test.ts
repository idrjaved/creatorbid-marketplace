import { describe, expect, it } from "vitest";
import { isFeaturedVideoUrl, parseFeaturedVideoUrl } from "./featured-videos";

describe("featured video URL validation", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "YouTube"],
    ["https://youtu.be/dQw4w9WgXcQ", "YouTube"],
    ["https://www.youtube.com/shorts/dQw4w9WgXcQ", "YouTube"],
    ["https://www.tiktok.com/@creator/video/1234567890123456789", "TikTok"],
    ["https://www.instagram.com/reel/ABC123xyz/", "Instagram"],
    ["https://www.instagram.com/p/ABC123xyz/", "Instagram"],
  ])("creates a safe %s platform embed from validated IDs", (url, provider) => {
    const video = parseFeaturedVideoUrl(url);
    expect(video?.provider).toBe(provider);
    expect(video?.embedUrl).toMatch(
      /^https:\/\/(www\.youtube-nocookie\.com|www\.tiktok\.com|www\.instagram\.com)\//,
    );
  });

  it.each([
    "javascript:alert(1)",
    "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.attacker.example/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=not-a-valid-id",
    "https://www.tiktok.com/@creator",
  ])("rejects unsafe or unsupported video URL %s", (url) => {
    expect(isFeaturedVideoUrl(url)).toBe(false);
    expect(parseFeaturedVideoUrl(url)).toBeNull();
  });
});

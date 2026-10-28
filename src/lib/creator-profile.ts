import type { z } from "zod";
import { parseFeaturedVideoUrl } from "./featured-videos";
import { creatorProfileSchema } from "./schemas";
import { normalizeCountry } from "./country-options";
import { normalizeNiche } from "./types";

export const CREATOR_AVATAR_BUCKET = "creator-avatars";
export const CREATOR_AVATAR_MAX_SIZE_BYTES = 5 * 1024 * 1024;

const avatarExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

type CreatorProfileValues = z.input<typeof creatorProfileSchema>;

export function getCreatorAvatarError(file: Pick<File, "type" | "size">): string | null {
  if (!Object.hasOwn(avatarExtensions, file.type)) {
    return "Choose a JPG, PNG, or WebP image.";
  }
  if (file.size === 0 || file.size > CREATOR_AVATAR_MAX_SIZE_BYTES) {
    return "Choose an image no larger than 5 MB.";
  }
  return null;
}

export function getCreatorAvatarExtension(file: Pick<File, "type">): string {
  return avatarExtensions[file.type] ?? "";
}

export function getCreatorProfileUpdate(
  id: string,
  values: CreatorProfileValues,
  avatarPath: string | null,
) {
  return {
    id,
    display_name: values.displayName.trim(),
    bio: values.bio.trim(),
    tiktok: values.tiktok,
    instagram: values.instagram,
    youtube: values.youtube,
    niche: values.niches.map(normalizeNiche).join(", "),
    other_niche: values.niches.includes("Other") ? values.otherNiche.trim() : null,
    location_city: values.city.trim() || null,
    location_country: normalizeCountry(values.country) || null,
    featured_videos: values.featuredVideos.flatMap(({ url }) => {
      if (!url.trim()) return [];
      const video = parseFeaturedVideoUrl(url);
      return video ? [video.url] : [];
    }),
    followers: Number(values.followers),
    avg_views: Number(values.avgViews),
    engagement_rate: Number(values.engagementRate),
    portfolio_url: values.portfolioUrl,
    asking_rate_usd: Number(values.askingRateUsd),
    avatar_path: avatarPath,
    updated_at: new Date().toISOString(),
  };
}

export function getPrivateCreatorProfileUpdate(
  id: string,
  values: Pick<CreatorProfileValues, "gender" | "age">,
) {
  return {
    id,
    gender: values.gender || null,
    age: values.age === "" || values.age == null ? null : Number(values.age),
    updated_at: new Date().toISOString(),
  };
}

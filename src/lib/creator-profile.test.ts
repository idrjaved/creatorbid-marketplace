import { describe, expect, it } from "vitest";
import {
  CREATOR_AVATAR_MAX_SIZE_BYTES,
  getCreatorAvatarError,
  getCreatorAvatarExtension,
  getCreatorProfileUpdate,
  getPrivateCreatorProfileUpdate,
} from "./creator-profile";
import { creatorProfileSchema } from "./schemas";

const profile = {
  displayName: " Creator ",
  bio: "A creator profile.",
  city: "London",
  country: "United Kingdom",
  gender: "prefer_not_to_say",
  age: "30",
  tiktok: "",
  instagram: "",
  youtube: "",
  niches: ["Food"],
  otherNiche: "",
  featuredVideos: [{ url: "" }],
  followers: "1200",
  avgViews: "900",
  engagementRate: "4.5",
  portfolioUrl: "",
  askingRateUsd: "100",
};

describe("creator profile updates", () => {
  it("accepts optional private details and validates age", () => {
    expect(creatorProfileSchema.safeParse(profile).success).toBe(true);
    expect(creatorProfileSchema.safeParse({ ...profile, gender: "", age: "" }).success).toBe(true);
    expect(creatorProfileSchema.safeParse({ ...profile, age: "12" }).success).toBe(false);
    expect(creatorProfileSchema.safeParse({ ...profile, age: "30.5" }).success).toBe(false);
  });

  it("maps profile values and allows private details to be cleared", () => {
    const values = creatorProfileSchema.parse(profile);

    expect(getCreatorProfileUpdate("creator-id", values, null)).toMatchObject({
      id: "creator-id",
      display_name: "Creator",
      niche: "Food & Cooking",
      location_city: "London",
      location_country: "United Kingdom",
      followers: 1200,
      avatar_path: null,
    });
    expect(getPrivateCreatorProfileUpdate("creator-id", { gender: "", age: "" })).toMatchObject({
      id: "creator-id",
      gender: null,
      age: null,
    });
  });

  it("requires and persists a custom category only when Other is selected", () => {
    const invalid = { ...profile, niches: ["Other"], otherNiche: "" };
    expect(creatorProfileSchema.safeParse(invalid).success).toBe(false);
    const values = creatorProfileSchema.parse({
      ...profile,
      niches: ["Other", "Food"],
      otherNiche: "Vintage restoration",
    });
    expect(getCreatorProfileUpdate("creator-id", values, null)).toMatchObject({
      niche: "Other, Food & Cooking",
      other_niche: "Vintage restoration",
    });
  });

  it("validates and stores up to three supported featured videos in order", () => {
    const urls = [
      "https://youtu.be/dQw4w9WgXcQ",
      "https://www.instagram.com/reel/ABC123xyz/",
      "https://www.tiktok.com/@creator/video/1234567890123456789",
    ];
    const values = creatorProfileSchema.parse({
      ...profile,
      featuredVideos: urls.map((url) => ({ url })),
    });
    expect(getCreatorProfileUpdate("creator-id", values, null).featured_videos).toEqual([
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "https://www.instagram.com/reel/ABC123xyz/",
      "https://www.tiktok.com/@creator/video/1234567890123456789",
    ]);
    expect(
      creatorProfileSchema.safeParse({
        ...profile,
        featuredVideos: [...urls, "https://youtu.be/aaaaaaaaaaa"].map((url) => ({ url })),
      }).success,
    ).toBe(false);
  });
});

describe("creator avatar validation", () => {
  it.each([
    ["image/jpeg", "jpg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
  ])("accepts %s images", (type, extension) => {
    expect(getCreatorAvatarError({ type, size: CREATOR_AVATAR_MAX_SIZE_BYTES })).toBeNull();
    expect(getCreatorAvatarExtension({ type })).toBe(extension);
  });

  it("rejects unsupported, empty, and oversized images", () => {
    expect(getCreatorAvatarError({ type: "image/gif", size: 1024 })).toContain("JPG, PNG, or WebP");
    expect(getCreatorAvatarError({ type: "image/jpeg", size: 0 })).toContain("5 MB");
    expect(
      getCreatorAvatarError({ type: "image/png", size: CREATOR_AVATAR_MAX_SIZE_BYTES + 1 }),
    ).toContain("5 MB");
  });
});

// Domain types. These mirror the planned database tables.
export const PLATFORMS = [
  "Instagram",
  "TikTok",
  "YouTube",
  "Facebook",
  "Telegram",
  "X (Twitter)",
  "Snapchat",
] as const;
export type Platform = (typeof PLATFORMS)[number];

export const LEGACY_NICHES = ["Tech", "Food", "Beauty", "Fitness", "Finance"] as const;

export const NICHES = [
  "Lifestyle",
  "Fashion",
  "Beauty & Skincare",
  "Fitness & Wellness",
  "Food & Cooking",
  "Travel",
  "Technology",
  "Gaming",
  "Sports",
  "Football",
  "Entertainment",
  "Comedy",
  "Music",
  "Dance",
  "Education",
  "Business & Finance",
  "Parenting & Family",
  "Health & Medical",
  "Automotive",
  "Photography",
  "Art & Design",
  "Books & Literature",
  "Movies & TV",
  "Home & Interior",
  "DIY & Crafts",
  "Pets & Animals",
  "News & Current Affairs",
  "Science",
  "Real Estate",
  "Luxury",
  "Motivation & Self-Development",
  "Sustainability",
  "UGC & Product Reviews",
  "Other",
] as const;
export type Niche = (typeof NICHES)[number] | (typeof LEGACY_NICHES)[number];

const LEGACY_NICHE_ALIASES: Record<(typeof LEGACY_NICHES)[number], Niche> = {
  Tech: "Technology",
  Food: "Food & Cooking",
  Beauty: "Beauty & Skincare",
  Fitness: "Fitness & Wellness",
  Finance: "Business & Finance",
};

export function normalizeNiche(value: string): string {
  return value in LEGACY_NICHE_ALIASES
    ? LEGACY_NICHE_ALIASES[value as keyof typeof LEGACY_NICHE_ALIASES]
    : value;
}

export function getNicheFilterValues(value: string): string[] {
  const canonical = normalizeNiche(value);
  return [canonical, ...LEGACY_NICHES.filter((legacy) => normalizeNiche(legacy) === canonical)];
}

export function getPlatformFilterValues(value: string): string[] {
  return value === "X (Twitter)" ? [value, "Twitter", "X"] : [value];
}

export type UserRole = "brand" | "creator";

export type Campaign = {
  id: string;
  brandId: string;
  brandName: string;
  title: string;
  brief: string;
  platform: Platform;
  niche: Niche;
  region: string;
  budgetUsd: number;
  deliverables: string[];
  requirements: string[];
  deadline: string; // ISO date
  status: "draft" | "published" | "closed";
  bidCount: number;
  isDemo: boolean;
};

export type Bid = {
  id: string;
  campaignId: string;
  creatorId: string;
  creatorHandle: string;
  platform: Platform;
  followers: number;
  engagementRate: number; // percent
  priceUsd: number;
  pitch: string;
  status: "pending" | "shortlisted" | "accepted" | "declined";
  submittedAt: string;
  isDemo: boolean;
};

export type CreatorProfile = {
  id: string;
  displayName: string;
  bio: string;
  niches: Niche[];
  socials: { tiktok?: string; instagram?: string; youtube?: string };
  metrics: { followers: number; avgViews: number; engagementRate: number };
  portfolio: { title: string; url: string }[];
  askingRateUsd: number;
  isDemo: boolean;
};

export type BrandProfile = {
  id: string;
  companyName: string;
  website: string;
  industry: string;
  description: string;
  isDemo: boolean;
};

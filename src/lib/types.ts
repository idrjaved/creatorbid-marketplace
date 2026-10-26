// Domain types. These mirror the planned database tables.
export const PLATFORMS = ["TikTok", "Instagram", "YouTube"] as const;
export type Platform = (typeof PLATFORMS)[number];

export const NICHES = ["Lifestyle", "Food", "Tech", "Travel", "Beauty", "Fitness", "Gaming", "Finance"] as const;
export type Niche = (typeof NICHES)[number];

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

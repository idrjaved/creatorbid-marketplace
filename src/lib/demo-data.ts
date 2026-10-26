// DEMO DATA ONLY — every record is flagged isDemo: true and is never saved.
import type { Bid, BrandProfile, Campaign, CreatorProfile } from "./types";

export const DEMO_BRAND_ID = "demo-brand-northwind";

export const demoCampaigns: Campaign[] = [
  {
    id: "demo-1", brandId: DEMO_BRAND_ID, brandName: "Northwind Coffee", title: "Morning ritual reels",
    brief: "Show how Northwind's single-origin beans fit into your morning routine. Warm, natural light, real moments.",
    platform: "Instagram", niche: "Food", region: "Europe", budgetUsd: 2500,
    deliverables: ["2 Reels (30–60s)", "3 Stories with link sticker"],
    requirements: ["10K+ followers", "Audience mainly in EU", "Coffee or lifestyle content"],
    deadline: "2026-12-15", status: "published", bidCount: 18, isDemo: true,
  },
  {
    id: "demo-2", brandId: "demo-brand-pulse", brandName: "Pulse Audio", title: "Earbuds unboxing challenge",
    brief: "Unbox Pulse One earbuds and test them in a high-energy setting: gym, commute or dance.",
    platform: "TikTok", niche: "Tech", region: "Global", budgetUsd: 4000,
    deliverables: ["3 TikToks (15–45s)", "Usage rights for 90 days"],
    requirements: ["50K+ followers", "5%+ engagement rate"],
    deadline: "2026-11-30", status: "published", bidCount: 42, isDemo: true,
  },
  {
    id: "demo-3", brandId: "demo-brand-atlas", brandName: "Atlas Travel", title: "Hidden gems city guide",
    brief: "A cinematic guide to three lesser-known spots in your city, booked through Atlas.",
    platform: "YouTube", niche: "Travel", region: "Middle East", budgetUsd: 6500,
    deliverables: ["1 dedicated video (8+ min)", "2 Shorts"],
    requirements: ["Based in GCC", "Previous travel content"],
    deadline: "2027-01-20", status: "published", bidCount: 11, isDemo: true,
  },
  {
    id: "demo-4", brandId: DEMO_BRAND_ID, brandName: "Northwind Coffee", title: "Cold brew summer launch",
    brief: "Introduce Northwind Cold Brew with a refreshing, upbeat short-form video.",
    platform: "TikTok", niche: "Lifestyle", region: "North America", budgetUsd: 1800,
    deliverables: ["2 TikToks", "1 duet-ready clip"],
    requirements: ["US/Canada audience", "18+ audience"],
    deadline: "2027-02-10", status: "published", bidCount: 7, isDemo: true,
  },
  {
    id: "demo-5", brandId: "demo-brand-fit", brandName: "Forma Fitness", title: "30-day strength series",
    brief: "Document a 30-day strength journey using the Forma app.",
    platform: "YouTube", niche: "Fitness", region: "Global", budgetUsd: 9000,
    deliverables: ["4 weekly videos", "4 Shorts"],
    requirements: ["Fitness channel", "100K+ subscribers"],
    deadline: "2027-03-01", status: "published", bidCount: 23, isDemo: true,
  },
  {
    id: "demo-6", brandId: "demo-brand-glow", brandName: "Glowlab", title: "Skincare routine GRWM",
    brief: "Get-ready-with-me featuring Glowlab's new serum.",
    platform: "Instagram", niche: "Beauty", region: "Asia Pacific", budgetUsd: 1200,
    deliverables: ["1 Reel", "2 Stories"],
    requirements: ["Beauty focus", "APAC audience"],
    deadline: "2026-12-05", status: "published", bidCount: 31, isDemo: true,
  },
];

export const demoBids: Bid[] = [
  { id: "demo-b1", campaignId: "demo-1", creatorId: "c1", creatorHandle: "@lena.daily", platform: "Instagram", followers: 95000, engagementRate: 4.8, priceUsd: 680, pitch: "Slow-morning aesthetic with a pour-over close-up; my audience loves café content.", status: "pending", submittedAt: "2026-10-20", isDemo: true },
  { id: "demo-b2", campaignId: "demo-1", creatorId: "c2", creatorHandle: "@brewwithsam", platform: "Instagram", followers: 210000, engagementRate: 3.1, priceUsd: 1400, pitch: "Barista-style breakdown of the beans plus a home routine reel.", status: "shortlisted", submittedAt: "2026-10-21", isDemo: true },
  { id: "demo-b3", campaignId: "demo-1", creatorId: "c3", creatorHandle: "@amira.eats", platform: "Instagram", followers: 48000, engagementRate: 7.2, priceUsd: 450, pitch: "Highly engaged EU foodie audience; I'll pair it with a breakfast recipe.", status: "pending", submittedAt: "2026-10-22", isDemo: true },
  { id: "demo-b4", campaignId: "demo-4", creatorId: "c4", creatorHandle: "@maya.moves", platform: "TikTok", followers: 410000, engagementRate: 6.0, priceUsd: 1200, pitch: "Dance transition into a cold brew reveal. Trending audio ready.", status: "pending", submittedAt: "2026-10-23", isDemo: true },
];

export const demoBrand: BrandProfile = {
  id: DEMO_BRAND_ID, companyName: "Northwind Coffee", website: "https://example.com",
  industry: "Food & Beverage", description: "Specialty coffee roaster sourcing single-origin beans.", isDemo: true,
};

export const demoCreator: CreatorProfile = {
  id: "c1", displayName: "Lena Daily", bio: "Slow living, coffee and city mornings.",
  niches: ["Lifestyle", "Food"],
  socials: { instagram: "https://instagram.com/lena.daily", tiktok: "" , youtube: "" },
  metrics: { followers: 95000, avgViews: 22000, engagementRate: 4.8 },
  portfolio: [{ title: "Café series for Bean & Co", url: "https://example.com/work-1" }],
  askingRateUsd: 650, isDemo: true,
};

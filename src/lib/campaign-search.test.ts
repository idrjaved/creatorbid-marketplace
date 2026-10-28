import { describe, expect, it } from "vitest";
import { filterMarketplaceCampaigns } from "./campaign-search";
import { NICHES, PLATFORMS } from "./types";

const campaigns = [
  {
    id: "coffee",
    title: "Morning ritual",
    description: "Show our single-origin coffee in your daily routine.",
    platform: "Instagram",
    niche: "Food",
    budget_usd: 2500,
  },
  {
    id: "audio",
    title: "Earbuds unboxing",
    description: "Test new earbuds during your commute.",
    platform: "TikTok",
    niche: "Tech",
    budget_usd: 4000,
  },
  {
    id: "travel",
    title: "City guide",
    description: "Show hidden places around your city.",
    platform: "YouTube",
    niche: null,
    budget_usd: 6500,
  },
];

const noFilters = {
  query: "",
  platform: "",
  niche: "",
};

describe("campaign marketplace search", () => {
  it("searches titles and campaign brief keywords without case sensitivity", () => {
    expect(
      filterMarketplaceCampaigns(campaigns, { ...noFilters, query: "COFFEE" }).map((c) => c.id),
    ).toEqual(["coffee"]);
    expect(
      filterMarketplaceCampaigns(campaigns, { ...noFilters, query: "commute" }).map((c) => c.id),
    ).toEqual(["audio"]);
  });

  it("combines platform, category, and inclusive budget filters", () => {
    expect(
      filterMarketplaceCampaigns(campaigns, {
        ...noFilters,
        platform: "TikTok",
        niche: "Tech",
        minBudget: 4000,
        maxBudget: 4000,
      }).map((c) => c.id),
    ).toEqual(["audio"]);
  });

  it("matches legacy campaign categories through the canonical filter options", () => {
    expect(
      filterMarketplaceCampaigns(campaigns, {
        ...noFilters,
        niche: "Technology",
      }).map((campaign) => campaign.id),
    ).toEqual(["audio"]);
  });

  it("uses only the approved campaign platform and category options", () => {
    expect(PLATFORMS).toEqual([
      "Instagram",
      "TikTok",
      "YouTube",
      "Facebook",
      "Telegram",
      "X (Twitter)",
      "Snapchat",
    ]);
    expect(NICHES).toContain("Other");
    expect(NICHES).toContain("Beauty & Skincare");
    expect(NICHES).not.toContain("Reddit");
  });

  it("returns all campaigns when filters are cleared", () => {
    expect(filterMarketplaceCampaigns(campaigns, noFilters)).toEqual(campaigns);
  });
});

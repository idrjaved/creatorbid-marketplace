import { describe, expect, it } from "vitest";
import { filterCampaigns, listCampaigns } from "./data";
import { bidSchema } from "./schemas";

describe("marketplace filters", () => {
  it("filters by platform", async () => {
    const r = await listCampaigns({ platform: "TikTok" });
    expect(r.length).toBeGreaterThan(0);
    expect(r.every((c) => c.platform === "TikTok")).toBe(true);
  });
  it("filters by budget range and deadline", async () => {
    const all = await listCampaigns();
    const r = filterCampaigns(all, { minBudget: 2000, maxBudget: 5000, deadlineBefore: "2026-12-31" });
    expect(r.map((c) => c.id).sort()).toEqual(["demo-1", "demo-2"]);
  });
});

describe("bid validation", () => {
  it("rejects a price of 0", () => {
    expect(bidSchema.safeParse({ priceUsd: 0, pitch: "x".repeat(40) }).success).toBe(false);
  });
});

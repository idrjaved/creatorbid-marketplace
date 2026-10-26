// Data access layer. Today it returns DEMO data only.
// Swap each function body for a database query later; pages stay unchanged.
import { queryOptions } from "@tanstack/react-query";
import { demoBids, demoBrand, demoCampaigns, demoCreator, DEMO_BRAND_ID } from "./demo-data";
import type { Campaign, Platform } from "./types";

export type CampaignFilters = {
  platform?: Platform | "";
  niche?: string;
  minBudget?: number;
  maxBudget?: number;
  deadlineBefore?: string;
};

export function filterCampaigns(list: Campaign[], f: CampaignFilters): Campaign[] {
  return list.filter((c) =>
    (!f.platform || c.platform === f.platform) &&
    (!f.niche || c.niche === f.niche) &&
    (f.minBudget == null || c.budgetUsd >= f.minBudget) &&
    (f.maxBudget == null || c.budgetUsd <= f.maxBudget) &&
    (!f.deadlineBefore || c.deadline <= f.deadlineBefore),
  );
}

export async function listCampaigns(f: CampaignFilters = {}) {
  return filterCampaigns(demoCampaigns.filter((c) => c.status === "published"), f);
}
export async function getCampaign(id: string) {
  return demoCampaigns.find((c) => c.id === id) ?? null;
}
export async function listBrandCampaigns(brandId: string) {
  return demoCampaigns.filter((c) => c.brandId === brandId);
}
export async function listBidsForBrand(brandId: string) {
  const ids = new Set(demoCampaigns.filter((c) => c.brandId === brandId).map((c) => c.id));
  return demoBids.filter((b) => ids.has(b.campaignId));
}

export const campaignsQuery = (f: CampaignFilters) =>
  queryOptions({ queryKey: ["campaigns", f], queryFn: () => listCampaigns(f) });
export const campaignQuery = (id: string) =>
  queryOptions({ queryKey: ["campaign", id], queryFn: () => getCampaign(id) });
export const brandCampaignsQuery = () =>
  queryOptions({ queryKey: ["brand-campaigns", DEMO_BRAND_ID], queryFn: () => listBrandCampaigns(DEMO_BRAND_ID) });
export const brandBidsQuery = () =>
  queryOptions({ queryKey: ["brand-bids", DEMO_BRAND_ID], queryFn: () => listBidsForBrand(DEMO_BRAND_ID) });
export const demoBrandQuery = () => queryOptions({ queryKey: ["brand-profile"], queryFn: async () => demoBrand });
export const demoCreatorQuery = () => queryOptions({ queryKey: ["creator-profile"], queryFn: async () => demoCreator });

export const formatUsd = (n: number) => `$${n.toLocaleString("en-US")}`;
export const formatCount = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}K` : String(n));
export const formatDate = (iso: string) =>
  new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

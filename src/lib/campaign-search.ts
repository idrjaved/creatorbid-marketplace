export type MarketplaceCampaign = {
  title: string;
  description: string | null;
  platform: string;
  niche: string | null;
  budget_usd: number;
};

export type CampaignSearchFilters = {
  query: string;
  platform: string;
  niche: string;
  minBudget?: number;
  maxBudget?: number;
};

export function filterMarketplaceCampaigns<T extends MarketplaceCampaign>(
  campaigns: T[],
  filters: CampaignSearchFilters,
): T[] {
  const query = filters.query.trim().toLowerCase();

  return campaigns.filter(
    (campaign) =>
      (!query ||
        `${campaign.title} ${campaign.description ?? ""}`.toLowerCase().includes(query)) &&
      (!filters.platform || campaign.platform === filters.platform) &&
      (!filters.niche || campaign.niche === filters.niche) &&
      (filters.minBudget == null || campaign.budget_usd >= filters.minBudget) &&
      (filters.maxBudget == null || campaign.budget_usd <= filters.maxBudget),
  );
}

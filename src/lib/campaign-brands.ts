export function withCampaignBrandId<T>(brandId: string, campaign: T) {
  return { ...campaign, brand_id: brandId };
}

export function attachCampaignBrandNames<T extends { brand_id: string }>(
  campaigns: T[],
  brandNames: ReadonlyMap<string, string | null | undefined>,
) {
  return campaigns.map((campaign) => ({
    ...campaign,
    brandName: brandNames.get(campaign.brand_id)?.trim() || "Brand not specified",
  }));
}

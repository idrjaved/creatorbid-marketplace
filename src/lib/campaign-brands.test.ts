import { describe, expect, it } from "vitest";
import { attachCampaignBrandNames, withCampaignBrandId } from "./campaign-brands";

describe("campaign brand names", () => {
  it("uses the brand account ID for new campaigns and resolves it for existing campaigns", () => {
    const brandId = "brand-one";
    const newCampaign = withCampaignBrandId(brandId, {
      id: "new-campaign",
      title: "New campaign",
    });
    const existingCampaign = {
      id: "existing-campaign",
      brand_id: brandId,
      title: "Existing campaign",
    };

    expect(newCampaign.brand_id).toBe(brandId);
    expect(
      attachCampaignBrandNames([newCampaign, existingCampaign], new Map([[brandId, "Halal"]])).map(
        ({ id, brandName }) => [id, brandName],
      ),
    ).toEqual([
      ["new-campaign", "Halal"],
      ["existing-campaign", "Halal"],
    ]);
  });

  it("uses each associated company name and a neutral fallback when missing", () => {
    const campaigns = [
      { id: "one", brand_id: "brand-one", title: "Winter campaign" },
      { id: "two", brand_id: "missing-brand", title: "Summer campaign" },
      { id: "three", brand_id: "blank-brand", title: "Spring campaign" },
    ];

    expect(
      attachCampaignBrandNames(
        campaigns,
        new Map([
          ["brand-one", "Halal"],
          ["blank-brand", "  "],
        ]),
      ).map(({ id, brandName }) => [id, brandName]),
    ).toEqual([
      ["one", "Halal"],
      ["two", "Brand not specified"],
      ["three", "Brand not specified"],
    ]);
  });

  it("uses the current profile name for existing campaigns after a company rename", () => {
    const existingCampaign = [{ id: "one", brand_id: "brand-one", title: "Winter campaign" }];

    expect(
      attachCampaignBrandNames(existingCampaign, new Map([["brand-one", "Old name"]]))[0]
        ?.brandName,
    ).toBe("Old name");
    expect(
      attachCampaignBrandNames(existingCampaign, new Map([["brand-one", "Halal"]]))[0]?.brandName,
    ).toBe("Halal");
  });
});

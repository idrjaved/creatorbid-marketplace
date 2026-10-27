import { describe, expect, it } from "vitest";
import { attachCampaignBrandNames } from "./campaign-brands";

describe("campaign brand names", () => {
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
});

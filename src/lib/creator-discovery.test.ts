import { describe, expect, it } from "vitest";
import {
  CREATOR_DISCOVERY_COLUMNS,
  escapeLike,
  getCreatorDiscoveryFilters,
  getCreatorDiscoveryRange,
  getCreatorDiscoveryTotalPages,
  getCreatorPlatforms,
  parseCreatorDiscoverySearch,
  toKeyword,
} from "./creator-discovery";

describe("parseCreatorDiscoverySearch", () => {
  it("keeps valid filters and drops invalid ones", () => {
    expect(
      parseCreatorDiscoverySearch({
        q: " food ",
        country: "uk",
        city: "London",
        niche: "Technology",
        platform: "TikTok",
        minFollowers: "1000",
        maxEngagement: "250",
        maxRate: "500",
        page: "3",
      }),
    ).toEqual({
      q: "food",
      country: "United Kingdom",
      city: "London",
      niche: "Technology",
      platform: "TikTok",
      minFollowers: 1000,
      maxEngagement: 100,
      maxRate: 500,
      page: 3,
    });
    expect(
      parseCreatorDiscoverySearch({
        country: "Atlantis",
        niche: "Nope",
        platform: "Snapchat",
        minFollowers: "-1",
        page: "x",
      }),
    ).toEqual({});
  });
});

describe("getCreatorDiscoveryFilters", () => {
  it("builds database filters for every supported criterion", () => {
    const ops = getCreatorDiscoveryFilters({
      country: "United Kingdom",
      city: "Lon_don",
      platform: "YouTube",
      minFollowers: 1000,
      maxEngagement: 9,
      minRate: 50,
    });
    expect(ops).toContainEqual({ type: "eq", column: "location_country", value: "United Kingdom" });
    expect(ops).toContainEqual({ type: "ilike", column: "location_city", value: "%Lon\\_don%" });
    expect(ops).toContainEqual({ type: "notEmpty", column: "youtube" });
    expect(ops).toContainEqual({ type: "gte", column: "followers", value: 1000 });
    expect(ops).toContainEqual({ type: "lte", column: "engagement_rate", value: 9 });
    expect(ops).toContainEqual({ type: "gte", column: "asking_rate_usd", value: 50 });
  });
  it("matches legacy niche names and strips unsafe keyword characters", () => {
    const [niche] = getCreatorDiscoveryFilters({ niche: "Technology" });
    expect(niche).toMatchObject({ type: "or" });
    expect((niche as { expression: string }).expression).toContain("niche.ilike.*Tech*");
    const [amp] = getCreatorDiscoveryFilters({ niche: "Beauty & Skincare" });
    expect((amp as { expression: string }).expression).toContain("niche.ilike.*Beauty*Skincare*");
    const [keyword] = getCreatorDiscoveryFilters({ q: "a),id.eq.1,(b" });
    expect((keyword as { expression: string }).expression).not.toMatch(/\),id\.eq/);
    expect(toKeyword('x,y(z)"*%')).toBe("x y z");
    expect(escapeLike("50%_\\")).toBe("50\\%\\_\\\\");
  });
  it("selects no private columns", () => {
    const columns = CREATOR_DISCOVERY_COLUMNS.split(",").map((c) => c.trim());
    for (const forbidden of ["gender", "age", "email", "phone", "date_of_birth"])
      expect(columns).not.toContain(forbidden);
  });
});

describe("pagination and display", () => {
  it("caps pages and ranges", () => {
    expect(getCreatorDiscoveryRange(1)).toEqual({ from: 0, to: 23 });
    expect(getCreatorDiscoveryRange(2)).toEqual({ from: 24, to: 47 });
    expect(getCreatorDiscoveryRange(9999).from).toBe(39 * 24);
    expect(getCreatorDiscoveryTotalPages(0)).toBe(1);
    expect(getCreatorDiscoveryTotalPages(50)).toBe(3);
    expect(getCreatorDiscoveryTotalPages(100000)).toBe(40);
  });
  it("lists only platforms with a handle", () => {
    expect(getCreatorPlatforms({ instagram: "x", tiktok: " ", youtube: null })).toEqual([
      "Instagram",
    ]);
  });
});

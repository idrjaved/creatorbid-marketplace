import { describe, expect, it } from "vitest";
import {
  CREATOR_DISCOVERY_COLUMNS,
  getCreatorDirectoryArgs,
  getCreatorDiscoveryRange,
  getCreatorDiscoveryTotalPages,
  getCreatorPlatforms,
  parseCreatorDiscoverySearch,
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

describe("getCreatorDirectoryArgs", () => {
  it("maps filters to server function arguments with null defaults", () => {
    expect(getCreatorDirectoryArgs({})).toMatchObject({
      p_q: null,
      p_niche_patterns: null,
      p_limit: 24,
      p_offset: 0,
    });
    const args = getCreatorDirectoryArgs({
      country: "United Kingdom",
      platform: "YouTube",
      niche: "Technology",
      minFollowers: 1000,
      maxRate: 50,
      page: 2,
    });
    expect(args).toMatchObject({
      p_country: "United Kingdom",
      p_platform: "YouTube",
      p_min_followers: 1000,
      p_max_rate: 50,
      p_offset: 24,
    });
    expect(args.p_niche_patterns).toEqual(["Technology", "Tech"]);
  });
  it("includes legacy niche names", () => {
    expect(getCreatorDirectoryArgs({ niche: "Technology" }).p_niche_patterns).toContain("Tech");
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

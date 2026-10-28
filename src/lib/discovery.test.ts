import { describe, expect, it } from "vitest";
import {
  DISCOVERY_MAX_OFFSET,
  formatCompactNumber,
  formatEngagement,
  getDiscoveryRpcParams,
  getFreshness,
  getProfileKind,
  getTotalPages,
  isDiscoveryNotInstalled,
  parseDiscoverySearch,
} from "./discovery";

describe("parseDiscoverySearch", () => {
  it("keeps valid filters and drops invalid ones", () => {
    expect(
      parseDiscoverySearch({
        q: "  food ",
        country: "uk",
        platform: "TikTok",
        minFollowers: "1000",
        maxEngagement: "250",
        page: "3",
      }),
    ).toEqual({
      q: "food",
      country: "United Kingdom",
      platform: "TikTok",
      minFollowers: 1000,
      maxEngagement: 100,
      page: 3,
    });
    expect(
      parseDiscoverySearch({
        country: "Atlantis",
        platform: "MySpace",
        minFollowers: "-5",
        page: "x",
      }),
    ).toEqual({});
  });
});

describe("getDiscoveryRpcParams", () => {
  it("maps country names to codes and caps the offset", () => {
    const params = getDiscoveryRpcParams({ country: "United Kingdom", page: 1000 });
    expect(params.p_country_code).toBe("GB");
    expect(params.p_offset).toBe(DISCOVERY_MAX_OFFSET);
    expect(params.p_limit).toBe(24);
    expect(getDiscoveryRpcParams({}).p_offset).toBe(0);
  });
});

describe("display helpers", () => {
  it("formats numbers and unavailable values", () => {
    expect(formatCompactNumber(1200000)).toBe("1.2M");
    expect(formatCompactNumber(null)).toBe("N/A");
    expect(formatEngagement(4.86)).toBe("4.9%");
    expect(formatEngagement(null)).toBe("N/A");
  });
  it("flags stale metrics", () => {
    const now = new Date("2026-10-28T00:00:00Z");
    expect(getFreshness("2026-10-01T00:00:00Z", now).stale).toBe(false);
    expect(getFreshness("2026-01-01T00:00:00Z", now).stale).toBe(true);
    expect(getFreshness(null, now).stale).toBe(true);
  });
  it("labels demo, registered and discovered profiles", () => {
    const base = { is_demo: false, source_type: "discovered", claim_status: "unclaimed" };
    expect(getProfileKind({ ...base, is_demo: true }).tone).toBe("demo");
    expect(getProfileKind({ ...base, source_type: "registered" }).tone).toBe("registered");
    expect(getProfileKind(base).tone).toBe("discovered");
  });
  it("limits reachable pages", () => {
    expect(getTotalPages(0)).toBe(1);
    expect(getTotalPages(50)).toBe(3);
    expect(getTotalPages(100000)).toBe(41);
  });
});

describe("isDiscoveryNotInstalled", () => {
  it("detects missing functions and tables only", () => {
    expect(isDiscoveryNotInstalled({ code: "PGRST202" })).toBe(true);
    expect(isDiscoveryNotInstalled({ code: "PGRST205" })).toBe(true);
    expect(isDiscoveryNotInstalled({ code: "42P01" })).toBe(true);
    expect(isDiscoveryNotInstalled({ code: "42501" })).toBe(false);
    expect(isDiscoveryNotInstalled(null)).toBe(false);
  });
});

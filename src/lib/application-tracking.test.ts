import { describe, expect, it } from "vitest";
import {
  countApplicationsByCampaign,
  filterApplications,
  getApplicationStatus,
  getCreatorProfileUrl,
} from "./application-tracking";

const applications = [
  { id: "pending", status: "pending" },
  { id: "accepted", status: "accepted" },
  { id: "rejected", status: "rejected" },
];

describe("creator application filters", () => {
  it("returns all applications for the All filter", () => {
    expect(filterApplications(applications, "all")).toEqual(applications);
  });

  it.each(["pending", "accepted", "rejected"] as const)(
    "filters applications by %s status",
    (status) => {
      expect(filterApplications(applications, status)).toEqual([
        applications.find((application) => application.status === status),
      ]);
    },
  );

  it("treats the legacy declined status as rejected", () => {
    expect(getApplicationStatus("declined")).toBe("rejected");
    expect(filterApplications([{ id: "legacy", status: "declined" }], "rejected")).toEqual([
      { id: "legacy", status: "declined" },
    ]);
  });

  it("uses only safe HTTP URLs for creator profile links", () => {
    expect(
      getCreatorProfileUrl({
        tiktok: "javascript:alert(1)",
        instagram: "https://instagram.com/creator",
        youtube: null,
      }),
    ).toBe("https://instagram.com/creator");
    expect(
      getCreatorProfileUrl({ tiktok: null, instagram: "data:text/html,test", youtube: null }),
    ).toBeNull();
  });

  it("counts applications by campaign", () => {
    expect(
      countApplicationsByCampaign([
        { campaign_id: "campaign-a" },
        { campaign_id: "campaign-a" },
        { campaign_id: "campaign-b" },
      ]),
    ).toEqual(
      new Map([
        ["campaign-a", 2],
        ["campaign-b", 1],
      ]),
    );
  });
});

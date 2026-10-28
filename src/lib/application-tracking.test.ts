import { describe, expect, it } from "vitest";
import {
  countApplicationsByCampaign,
  filterApplications,
  filterCampaignsById,
  filterCampaignsByApplicationStatus,
  filterCampaignsWithApplications,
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

  it("hides campaigns without matching pending or rejected applications", () => {
    const campaigns = [{ id: "campaign-a" }, { id: "campaign-b" }, { id: "campaign-c" }];
    const applications = [
      { campaign_id: "campaign-a", status: "pending" },
      { campaign_id: "campaign-b", status: "accepted" },
      { campaign_id: "campaign-c", status: "declined" },
    ];

    expect(filterCampaignsByApplicationStatus(campaigns, applications, "pending")).toEqual([
      campaigns[0],
    ]);
    expect(filterCampaignsByApplicationStatus(campaigns, applications, "rejected")).toEqual([
      campaigns[2],
    ]);
    expect(filterCampaignsByApplicationStatus(campaigns, [], "rejected")).toEqual([]);
  });

  it("preserves All and filters Accepted campaigns to matching bids", () => {
    const campaigns = [{ id: "campaign-a" }, { id: "campaign-b" }];
    const applications = [{ campaign_id: "campaign-a", status: "accepted" }];

    expect(filterCampaignsByApplicationStatus(campaigns, applications, "all")).toBe(campaigns);
    expect(filterCampaignsByApplicationStatus(campaigns, applications, "accepted")).toEqual([
      campaigns[0],
    ]);
  });
});

describe("brand proposal campaign filters", () => {
  const campaigns = [{ id: "campaign-a" }, { id: "campaign-b" }];

  it("keeps all owned campaigns when no campaign is selected", () => {
    expect(filterCampaignsById(campaigns)).toBe(campaigns);
  });

  it("returns only the selected owned campaign", () => {
    expect(filterCampaignsById(campaigns, "campaign-b")).toEqual([campaigns[1]]);
  });

  it("returns no campaigns for an unknown or unowned campaign ID", () => {
    expect(filterCampaignsById(campaigns, "campaign-other")).toEqual([]);
  });

  it("shows only campaigns with at least one proposal", () => {
    const proposals = [{ campaign_id: "campaign-b" }, { campaign_id: "campaign-b" }];
    expect(filterCampaignsWithApplications(campaigns, proposals)).toEqual([campaigns[1]]);
    expect(filterCampaignsWithApplications(campaigns, [])).toEqual([]);
  });
});

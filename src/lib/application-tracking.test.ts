import { describe, expect, it } from "vitest";
import { filterApplications, getApplicationStatus } from "./application-tracking";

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
});

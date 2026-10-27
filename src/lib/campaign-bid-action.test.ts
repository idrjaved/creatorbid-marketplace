import { describe, expect, it } from "vitest";
import { getCampaignBidActionState } from "./campaign-bid-action";

describe("campaign bid action", () => {
  it("waits while checking whether a bid exists", () => {
    expect(
      getCampaignBidActionState({
        isChecking: true,
        hasSubmittedBid: false,
        hasError: false,
      }),
    ).toBe("checking");
  });

  it("disables bidding after a bid is submitted", () => {
    expect(
      getCampaignBidActionState({
        isChecking: false,
        hasSubmittedBid: true,
        hasError: false,
      }),
    ).toBe("submitted");
  });

  it("does not allow bidding when the existing-bid check fails", () => {
    expect(
      getCampaignBidActionState({
        isChecking: false,
        hasSubmittedBid: false,
        hasError: true,
      }),
    ).toBe("error");
  });

  it("keeps bid submission available when no bid exists", () => {
    expect(
      getCampaignBidActionState({
        isChecking: false,
        hasSubmittedBid: false,
        hasError: false,
      }),
    ).toBe("available");
  });
});

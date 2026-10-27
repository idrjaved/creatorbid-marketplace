export type CampaignBidActionState = "checking" | "submitted" | "error" | "available";

export function getCampaignBidActionState({
  isChecking,
  hasSubmittedBid,
  hasError,
}: {
  isChecking: boolean;
  hasSubmittedBid: boolean;
  hasError: boolean;
}): CampaignBidActionState {
  if (isChecking) return "checking";
  if (hasSubmittedBid) return "submitted";
  if (hasError) return "error";
  return "available";
}

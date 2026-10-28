export const APPLICATION_STATUS_FILTERS = ["all", "pending", "accepted", "rejected"] as const;

export type ApplicationStatusFilter = (typeof APPLICATION_STATUS_FILTERS)[number];

export function getApplicationStatus(status: string): string {
  return status === "declined" ? "rejected" : status;
}

export function getCreatorProfileUrl(profile: {
  tiktok: string | null;
  instagram: string | null;
  youtube: string | null;
}): string | null {
  return (
    [profile.tiktok, profile.instagram, profile.youtube].find((value) => {
      if (!value) return false;

      try {
        const { protocol } = new URL(value);
        return protocol === "https:" || protocol === "http:";
      } catch {
        return false;
      }
    }) ?? null
  );
}

export function countApplicationsByCampaign(
  applications: Array<{ campaign_id: string }>,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const application of applications) {
    counts.set(application.campaign_id, (counts.get(application.campaign_id) ?? 0) + 1);
  }
  return counts;
}

export function filterCampaignsWithApplications<
  T extends { id: string },
  A extends { campaign_id: string },
>(campaigns: T[], applications: A[]): T[] {
  const campaignIds = new Set(applications.map(({ campaign_id }) => campaign_id));
  return campaigns.filter(({ id }) => campaignIds.has(id));
}

export function filterCampaignsById<T extends { id: string }>(
  campaigns: T[],
  campaignId?: string,
): T[] {
  return campaignId ? campaigns.filter((campaign) => campaign.id === campaignId) : campaigns;
}

export function filterCampaignsByApplicationStatus<
  T extends { id: string },
  A extends { campaign_id: string; status: string },
>(campaigns: T[], applications: A[], status: ApplicationStatusFilter): T[] {
  if (status === "all") return campaigns;

  const campaignIds = new Set(
    filterApplications(applications, status).map((application) => application.campaign_id),
  );
  return campaigns.filter((campaign) => campaignIds.has(campaign.id));
}

export function filterApplications<T extends { status: string }>(
  applications: T[],
  status: ApplicationStatusFilter,
): T[] {
  return status === "all"
    ? applications
    : applications.filter((application) => getApplicationStatus(application.status) === status);
}

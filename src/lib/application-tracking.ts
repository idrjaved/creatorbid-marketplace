export const APPLICATION_STATUS_FILTERS = ["all", "pending", "accepted", "rejected"] as const;

export type ApplicationStatusFilter = (typeof APPLICATION_STATUS_FILTERS)[number];

export function getApplicationStatus(status: string): string {
  return status === "declined" ? "rejected" : status;
}

export function filterApplications<T extends { status: string }>(
  applications: T[],
  status: ApplicationStatusFilter,
): T[] {
  return status === "all"
    ? applications
    : applications.filter((application) => getApplicationStatus(application.status) === status);
}

import { useEffect, useState } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import {
  APPLICATION_STATUS_FILTERS,
  filterApplications,
  getApplicationStatus,
  type ApplicationStatusFilter,
} from "@/lib/application-tracking";
import { supabase } from "@/lib/supabase";
import { canMessageApplication } from "@/lib/messaging";

type Application = {
  id: string;
  campaign_id: string;
  price_usd: number;
  status: string;
  created_at: string;
  campaign?: {
    title: string;
    brandName: string;
  };
};

export const Route = createFileRoute("/creator_/applications")({
  ssr: false,
  head: () => ({ meta: [{ title: "My Applications — CreatorBid" }] }),
  loader: async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      throw redirect({ to: "/login" });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;
    if (profile?.role !== "creator") throw redirect({ to: "/login" });

    return { creatorId: user.id };
  },
  component: CreatorApplications,
});

function CreatorApplications() {
  const { creatorId } = Route.useLoaderData();
  const [applications, setApplications] = useState<Application[]>([]);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatusFilter>("all");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadApplications() {
      const { data: bids, error: bidsError } = await supabase
        .from("bids")
        .select("id, campaign_id, price_usd, status, created_at")
        .eq("creator_id", creatorId)
        .order("created_at", { ascending: false });

      if (bidsError) {
        setMessage(`Could not load your applications: ${bidsError.message}`);
        setLoading(false);
        return;
      }

      if (!bids?.length) {
        setLoading(false);
        return;
      }

      const campaignIds = [...new Set(bids.map((bid) => bid.campaign_id))];
      const { data: campaigns, error: campaignsError } = await supabase
        .from("campaigns")
        .select("id, title, brand_id")
        .in("id", campaignIds);

      if (campaignsError) {
        setMessage(`Could not load campaign details: ${campaignsError.message}`);
        setLoading(false);
        return;
      }

      const brandIds = [...new Set((campaigns ?? []).map((campaign) => campaign.brand_id))];
      const { data: brands, error: brandsError } = brandIds.length
        ? await supabase.from("campaign_brand_names").select("id, company_name").in("id", brandIds)
        : { data: [], error: null };

      if (brandsError) {
        setMessage(`Could not load brand names: ${brandsError.message}`);
        setLoading(false);
        return;
      }

      const brandNames = new Map((brands ?? []).map((brand) => [brand.id, brand.company_name]));
      const campaignDetails = new Map(
        (campaigns ?? []).map((campaign) => [
          campaign.id,
          {
            title: campaign.title,
            brandName: brandNames.get(campaign.brand_id) || "Brand",
          },
        ]),
      );

      setApplications(
        bids.map((bid) => ({
          ...bid,
          campaign: campaignDetails.get(bid.campaign_id),
        })),
      );
      setLoading(false);
    }

    void loadApplications();
  }, [creatorId]);

  const filteredApplications = filterApplications(applications, statusFilter);

  return (
    <DashboardShell
      title="My Applications"
      creatorNav
      items={[
        { to: "/creator", label: "Profile" },
        { to: "/creator/applications", label: "My Applications" },
        { to: "/campaigns", label: "Browse campaigns" },
        { to: "/messages", label: "Messages" },
      ]}
    >
      <Panel
        title="Campaign applications"
        action={<span className="text-sm text-muted-foreground">{applications.length} total</span>}
      >
        {loading ? (
          <p>Loading your applications...</p>
        ) : message ? (
          <p role="status">{message}</p>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap gap-2" aria-label="Filter applications by status">
              {APPLICATION_STATUS_FILTERS.map((status) => (
                <button
                  key={status}
                  type="button"
                  aria-pressed={statusFilter === status}
                  onClick={() => setStatusFilter(status)}
                  className={
                    statusFilter === status
                      ? "btn btn-primary py-2 capitalize"
                      : "btn btn-outline py-2 capitalize"
                  }
                >
                  {status}
                </button>
              ))}
            </div>

            {applications.length === 0 ? (
              <div className="space-y-2">
                <p>You haven&apos;t applied to any campaigns yet.</p>
                <Link to="/campaigns" className="text-primary hover:underline">
                  Browse campaigns
                </Link>
              </div>
            ) : filteredApplications.length === 0 ? (
              <p>No applications match this status filter.</p>
            ) : (
              <div className="divide-y rounded-xl border px-4 sm:px-5">
                {filteredApplications.map((application) => (
                  <article
                    key={application.id}
                    className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <h2 className="font-semibold">{application.campaign?.title ?? "Campaign"}</h2>
                      <p className="text-sm text-muted-foreground">
                        {application.campaign?.brandName ?? "Brand"}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Submitted {new Date(application.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-semibold">
                        ${Number(application.price_usd).toLocaleString()}
                      </span>
                      <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold capitalize text-accent-foreground">
                        {getApplicationStatus(application.status)}
                      </span>
                      {application.campaign && (
                        <Link
                          to="/campaigns/$id"
                          params={{ id: application.campaign_id }}
                          className="text-sm text-primary hover:underline"
                        >
                          Campaign details
                        </Link>
                      )}
                      {canMessageApplication(application.status) && (
                        <Link
                          to="/messages"
                          search={{ bidId: application.id }}
                          className="btn btn-outline py-2"
                        >
                          Message Brand
                        </Link>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </Panel>
    </DashboardShell>
  );
}

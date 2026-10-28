import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useState } from "react";
import {
  BRAND_DASHBOARD_ITEMS,
  DashboardShell,
  Panel,
} from "@/components/dashboard/DashboardShell";
import { countApplicationsByCampaign } from "@/lib/application-tracking";
import { formatDate, formatUsd } from "@/lib/data";
import { supabase } from "@/lib/supabase";

type BrandCampaign = {
  id: string;
  title: string;
  description: string;
  platform: string;
  niche: string | null;
  budget_usd: number;
  deadline: string | null;
  status: string;
  bidCount: number;
};

export const Route = createFileRoute("/brand/campaigns/")({
  ssr: false,
  loader: async () => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) throw redirect({ to: "/login" });

    const { data: account, error: accountError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (accountError) throw accountError;
    if (account?.role !== "brand") throw redirect({ to: "/login" });

    const { data: campaigns, error: campaignError } = await supabase
      .from("campaigns")
      .select("id, title, description, platform, niche, budget_usd, deadline, status")
      .eq("brand_id", user.id)
      .order("created_at", { ascending: false });
    if (campaignError) throw campaignError;

    const ids = (campaigns ?? []).map(({ id }) => id);
    const { data: bids, error: bidError } = ids.length
      ? await supabase.from("bids").select("campaign_id").in("campaign_id", ids)
      : { data: [], error: null };
    if (bidError) throw bidError;

    const counts = countApplicationsByCampaign(bids ?? []);
    return {
      campaigns: (campaigns ?? []).map((campaign) => ({
        ...campaign,
        bidCount: counts.get(campaign.id) ?? 0,
      })) as BrandCampaign[],
    };
  },
  component: BrandCampaigns,
});

function BrandCampaigns() {
  const { campaigns: initialCampaigns } = Route.useLoaderData();
  const [campaigns, setCampaigns] = useState(initialCampaigns);
  const [message, setMessage] = useState("");
  const [updating, setUpdating] = useState<string | null>(null);

  async function toggleStatus(campaign: BrandCampaign) {
    const closing = campaign.status === "open";
    if (
      closing &&
      !window.confirm("Close this campaign? Creators will no longer be able to submit bids.")
    ) {
      return;
    }

    setUpdating(campaign.id);
    setMessage("");
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setMessage("Please log in again to update this campaign.");
      setUpdating(null);
      return;
    }

    const { data, error } = await supabase
      .from("campaigns")
      .update({ status: closing ? "closed" : "open" })
      .eq("id", campaign.id)
      .eq("brand_id", user.id)
      .select("id, status")
      .maybeSingle();

    if (error || !data) {
      setMessage(error?.message ?? "This campaign could not be updated. Check that you own it.");
    } else {
      setCampaigns((current) =>
        current.map((item) => (item.id === data.id ? { ...item, status: data.status } : item)),
      );
      setMessage(closing ? "Campaign closed." : "Campaign reopened.");
    }
    setUpdating(null);
  }

  return (
    <DashboardShell title="Campaigns" items={BRAND_DASHBOARD_ITEMS}>
      <Panel
        title="Your campaigns"
        action={
          <Link to="/brand/campaigns/new" className="btn btn-primary py-2">
            New campaign
          </Link>
        }
      >
        {message && (
          <p role="status" className="mb-4 text-sm">
            {message}
          </p>
        )}
        {campaigns.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            You haven&apos;t created any campaigns yet.
          </p>
        ) : (
          <div className="divide-y rounded-xl border px-4 sm:px-5">
            {campaigns.map((campaign) => (
              <article key={campaign.id} className="flex flex-col gap-4 py-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-semibold">{campaign.title}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {campaign.platform} · {campaign.niche || "General"}
                    </p>
                  </div>
                  <span
                    className={
                      campaign.status === "open"
                        ? "rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-800"
                        : "rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700"
                    }
                  >
                    {campaign.status}
                  </span>
                </div>
                <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-3">
                  <span>Budget: {formatUsd(campaign.budget_usd)}</span>
                  <span>
                    Deadline: {campaign.deadline ? formatDate(campaign.deadline) : "Not set"}
                  </span>
                  <span>
                    {campaign.bidCount} {campaign.bidCount === 1 ? "proposal" : "proposals"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    to="/brand/campaigns/$id"
                    params={{ id: campaign.id }}
                    search={{ view: true }}
                    className="btn btn-outline py-2"
                  >
                    View
                  </Link>
                  <Link
                    to="/brand/campaigns/$id"
                    params={{ id: campaign.id }}
                    className="btn btn-outline py-2"
                  >
                    Edit
                  </Link>
                  {(campaign.status === "open" || campaign.status === "closed") && (
                    <button
                      type="button"
                      className="btn btn-outline py-2"
                      disabled={updating === campaign.id}
                      onClick={() => void toggleStatus(campaign)}
                    >
                      {updating === campaign.id
                        ? "Updating..."
                        : campaign.status === "open"
                          ? "Close campaign"
                          : "Reopen campaign"}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>
    </DashboardShell>
  );
}

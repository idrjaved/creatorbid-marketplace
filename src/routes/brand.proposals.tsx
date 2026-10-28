import { useEffect, useState } from "react";
import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import {
  APPLICATION_STATUS_FILTERS,
  filterApplications,
  filterCampaignsById,
  filterCampaignsByApplicationStatus,
  getApplicationStatus,
  getCreatorProfileUrl,
  type ApplicationStatusFilter,
} from "@/lib/application-tracking";
import { supabase } from "@/lib/supabase";
import { canMessageApplication } from "@/lib/messaging";
import { FeaturedVideoCard } from "@/components/dashboard/FeaturedVideoCard";
import {
  formatCreatorLocation,
  normalizeCountry,
  parseLegacyLocation,
} from "@/lib/country-options";
import { parseFeaturedVideoUrl } from "@/lib/featured-videos";
import { normalizeNiche } from "@/lib/types";

type Bid = {
  id: string;
  campaign_id: string;
  creator_id: string;
  price_usd: number;
  pitch: string;
  status: string;
  created_at: string;
  creator_profile?: {
    display_name: string | null;
    tiktok: string | null;
    instagram: string | null;
    youtube: string | null;
    niche: string | null;
    followers: number | null;
    location_city: string | null;
    location_country: string | null;
    location_legacy: string | null;
    other_niche: string | null;
    featured_videos: string[] | null;
  } | null;
};

type Campaign = {
  id: string;
  title: string;
  budget_usd: number;
};

function getCreatorLocation(profile: NonNullable<Bid["creator_profile"]>): string {
  const parsed = parseLegacyLocation(profile.location_legacy ?? "");
  const city = profile.location_city ?? parsed.city;
  const country = normalizeCountry(profile.location_country ?? parsed.country) || "";
  return formatCreatorLocation(city, country) || profile.location_legacy || "";
}

function getCreatorFeaturedVideos(profile: NonNullable<Bid["creator_profile"]>): string[] {
  return (profile.featured_videos ?? [])
    .filter((url): url is string => typeof url === "string")
    .flatMap((url) => {
      const video = parseFeaturedVideoUrl(url);
      return video ? [video.url] : [];
    })
    .slice(0, 3);
}

function getCreatorCategories(profile: NonNullable<Bid["creator_profile"]>): string[] {
  const categories = (profile.niche ?? "")
    .split(",")
    .map((category) => normalizeNiche(category.trim()))
    .filter(Boolean);
  if (profile.other_niche) categories.push(profile.other_niche);
  return [...new Set(categories)];
}

export const Route = createFileRoute("/brand/proposals")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    campaignId:
      typeof search["campaignId"] === "string" && search["campaignId"].length > 0
        ? search["campaignId"]
        : undefined,
  }),
  loader: async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) throw redirect({ to: "/login" });

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;
    if (profile?.role !== "brand") throw redirect({ to: "/login" });
  },
  component: Proposals,
});

function Proposals() {
  const { campaignId } = Route.useSearch();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [bids, setBids] = useState<Bid[]>([]);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatusFilter>("all");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [updating, setUpdating] = useState<string | null>(null);

  async function loadData(selectedCampaignId?: string) {
    setLoading(true);
    setMessage("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setMessage("Please log in with your brand account.");
      setLoading(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || profile?.role !== "brand") {
      setMessage("Please log in with a brand account to review applications.");
      setLoading(false);
      return;
    }

    const { data: campaignData, error: campaignError } = await supabase
      .from("campaigns")
      .select("id, title, budget_usd")
      .eq("brand_id", user.id)
      .order("created_at", { ascending: false });

    if (campaignError) {
      setMessage(campaignError.message);
      setLoading(false);
      return;
    }

    const visibleCampaigns = filterCampaignsById(
      (campaignData ?? []) as Campaign[],
      selectedCampaignId,
    );
    const campaignIds = visibleCampaigns.map((campaign) => campaign.id);
    if (campaignIds.length === 0) {
      setCampaigns([]);
      setBids([]);
      setLoading(false);
      return;
    }

    setCampaigns(visibleCampaigns);

    const { data: bidData, error: bidError } = await supabase
      .from("bids")
      .select("id, campaign_id, creator_id, price_usd, pitch, status, created_at")
      .in("campaign_id", campaignIds)
      .order("created_at", { ascending: false });

    if (bidError) {
      setMessage(bidError.message);
      setLoading(false);
      return;
    }

    const creatorIds = [...new Set((bidData ?? []).map((bid) => bid.creator_id))];

    const { data: creatorProfiles, error: creatorError } = creatorIds.length
      ? await supabase
          .from("creator_profiles")
          .select(
            "id, display_name, tiktok, instagram, youtube, niche, followers, location_city, location_country, location_legacy, other_niche, featured_videos",
          )
          .in("id", creatorIds)
      : { data: [], error: null };

    if (creatorError) {
      setMessage(`Could not load creator profiles: ${creatorError.message}`);
      setLoading(false);
      return;
    }

    const profileMap = new Map((creatorProfiles ?? []).map((profile) => [profile.id, profile]));

    setBids(
      (bidData ?? []).map((bid) => ({
        ...bid,
        creator_profile: profileMap.get(bid.creator_id) ?? null,
      })) as Bid[],
    );
    setLoading(false);
  }

  useEffect(() => {
    void loadData(campaignId);
  }, [campaignId]);

  async function updateBid(bidId: string, status: "accepted" | "rejected") {
    const action = status === "accepted" ? "accept" : "reject";
    if (!window.confirm(`Are you sure you want to ${action} this application?`)) return;

    setUpdating(bidId);
    setMessage("");

    const { error } = await supabase.from("bids").update({ status }).eq("id", bidId);

    if (error) {
      setMessage(`Could not update bid: ${error.message}`);
    } else {
      setBids((current) => current.map((bid) => (bid.id === bidId ? { ...bid, status } : bid)));
      setMessage(`Bid ${status} successfully.`);
    }

    setUpdating(null);
  }

  const filteredBids = filterApplications(bids, statusFilter);
  const filteredCampaigns = filterCampaignsByApplicationStatus(
    campaigns,
    filteredBids,
    statusFilter,
  );

  return (
    <DashboardShell
      title="Proposals"
      items={[
        { to: "/brand", label: "Overview" },
        { to: "/brand/proposals", label: "Proposals" },
        { to: "/messages", label: "Messages" },
      ]}
    >
      {campaignId && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold">
            {loading
              ? "Loading campaign..."
              : (campaigns.find((campaign) => campaign.id === campaignId)?.title ??
                "Campaign unavailable")}
          </h2>
          <Link
            to="/brand/proposals"
            search={(previous) => ({ ...previous, campaignId: undefined })}
            className="btn btn-outline py-2"
          >
            View All Proposals
          </Link>
        </div>
      )}

      {loading ? (
        <Panel title="Loading proposals">
          <p>Loading your campaigns and bids...</p>
        </Panel>
      ) : message && campaigns.length === 0 ? (
        <Panel title="Proposals">
          <p role="status">{message}</p>
        </Panel>
      ) : campaigns.length === 0 ? (
        <Panel title="Proposals">
          <p>
            {campaignId
              ? "This campaign isn't available."
              : "You haven't created any campaigns yet."}
          </p>
        </Panel>
      ) : (
        <>
          {message && (
            <p role="status" className="mb-4 text-sm">
              {message}
            </p>
          )}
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
          {filteredCampaigns.length === 0 &&
          statusFilter !== "all" &&
          statusFilter !== "accepted" ? (
            <p className="text-sm text-muted-foreground">No {statusFilter} applications found.</p>
          ) : (
            filteredCampaigns.map((campaign) => {
              const campaignBids = filteredBids.filter((bid) => bid.campaign_id === campaign.id);

              return (
                <Panel
                  key={campaign.id}
                  title={campaign.title}
                  action={
                    <span className="text-sm text-muted-foreground">
                      Budget: ${Number(campaign.budget_usd).toLocaleString()}
                    </span>
                  }
                >
                  {campaignBids.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {bids.some((bid) => bid.campaign_id === campaign.id)
                        ? "No applications match this status filter."
                        : "No applications yet."}
                    </p>
                  ) : (
                    <div className="divide-y rounded-xl border px-4 sm:px-5">
                      {campaignBids.map((bid) => (
                        <article key={bid.id} className="space-y-3 py-5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold">
                                {bid.creator_profile?.display_name ||
                                  `Creator ${bid.creator_id.slice(0, 8)}`}
                              </p>
                              {bid.creator_profile && getCreatorProfileUrl(bid.creator_profile) && (
                                <a
                                  className="text-sm text-primary hover:underline"
                                  href={getCreatorProfileUrl(bid.creator_profile)!}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Open creator profile
                                </a>
                              )}

                              {bid.creator_profile && (
                                <div className="mt-1 space-y-1 text-sm text-muted-foreground">
                                  {getCreatorLocation(bid.creator_profile) && (
                                    <p>Location: {getCreatorLocation(bid.creator_profile)}</p>
                                  )}

                                  {getCreatorCategories(bid.creator_profile).length > 0 && (
                                    <p>
                                      Categories:{" "}
                                      {getCreatorCategories(bid.creator_profile).join(", ")}
                                    </p>
                                  )}

                                  {bid.creator_profile.followers != null && (
                                    <p>
                                      Total Followers:{" "}
                                      {Number(bid.creator_profile.followers).toLocaleString()}
                                    </p>
                                  )}

                                  {bid.creator_profile.tiktok && (
                                    <p>TikTok: {bid.creator_profile.tiktok}</p>
                                  )}

                                  {bid.creator_profile.instagram && (
                                    <p>Instagram: {bid.creator_profile.instagram}</p>
                                  )}

                                  {bid.creator_profile.youtube && (
                                    <p>YouTube: {bid.creator_profile.youtube}</p>
                                  )}
                                  {getCreatorFeaturedVideos(bid.creator_profile).length > 0 && (
                                    <div className="grid gap-3 pt-2 sm:grid-cols-2">
                                      {getCreatorFeaturedVideos(bid.creator_profile).map((url) => (
                                        <FeaturedVideoCard key={url} url={url} />
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                              <p className="text-xs text-muted-foreground">
                                Submitted: {new Date(bid.created_at).toLocaleDateString()}
                              </p>
                            </div>
                            <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold capitalize text-accent-foreground">
                              {getApplicationStatus(bid.status)}
                            </span>
                          </div>

                          <p className="text-lg font-semibold">
                            ${Number(bid.price_usd).toLocaleString()}
                          </p>
                          <p className="whitespace-pre-wrap text-sm">{bid.pitch}</p>

                          {canMessageApplication(bid.status) && (
                            <Link
                              to="/messages"
                              search={{ bidId: bid.id }}
                              className="btn btn-outline py-2"
                            >
                              Message Creator
                            </Link>
                          )}

                          {bid.status === "pending" && (
                            <div className="flex gap-2">
                              <button
                                className="btn btn-outline flex-1"
                                disabled={updating === bid.id}
                                onClick={() => void updateBid(bid.id, "rejected")}
                              >
                                Reject
                              </button>
                              <button
                                className="btn btn-primary flex-1"
                                disabled={updating === bid.id}
                                onClick={() => void updateBid(bid.id, "accepted")}
                              >
                                {updating === bid.id ? "Updating..." : "Accept"}
                              </button>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </Panel>
              );
            })
          )}
        </>
      )}
    </DashboardShell>
  );
}

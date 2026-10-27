
import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { supabase } from "@/lib/supabase";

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
  } | null;
};

type Campaign = {
  id: string;
  title: string;
  budget_usd: number;
};

export const Route = createFileRoute("/brand/proposals")({
  ssr: false,
  component: Proposals,
});

function Proposals() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [bids, setBids] = useState<Bid[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [updating, setUpdating] = useState<string | null>(null);

  async function loadData() {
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

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role !== "brand") {
      setMessage("Please log in with a brand account to review proposals.");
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

  const { data: bidData, error: bidError } = await supabase
  .from("bids")
  .select("id, campaign_id, creator_id, price_usd, pitch, status, created_at")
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
      .select("id, display_name, tiktok, instagram, youtube, niche, followers")
      .in("id", creatorIds)
  : { data: [], error: null };

if (creatorError) {
  setMessage(`Could not load creator profiles: ${creatorError.message}`);
  setLoading(false);
  return;
}

const profileMap = new Map(
  (creatorProfiles ?? []).map((profile) => [profile.id, profile])
);

setCampaigns((campaignData ?? []) as Campaign[]);
setBids(
  (bidData ?? []).map((bid) => ({
    ...bid,
    creator_profile: profileMap.get(bid.creator_id) ?? null,
  })) as Bid[]
);
setLoading(false);


  }

  useEffect(() => {
    void loadData();
  }, []);

  async function updateBid(bidId: string, status: "accepted" | "rejected") {
    setUpdating(bidId);
    setMessage("");

    const { error } = await supabase
      .from("bids")
      .update({ status })
      .eq("id", bidId);

    if (error) {
      setMessage(`Could not update bid: ${error.message}`);
    } else {
      setBids((current) =>
        current.map((bid) => bid.id === bidId ? { ...bid, status } : bid)
      );
      setMessage(`Bid ${status} successfully.`);
    }

    setUpdating(null);
  }

  return (
    <DashboardShell
      title="Proposals"
      items={[
        { to: "/brand", label: "Overview" },
        { to: "/brand/proposals", label: "Proposals" },
      ]}
    >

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
          <p>You haven't created any campaigns yet.</p>
        </Panel>
      ) : (
        <>
          {message && <p role="status" className="mb-4 text-sm">{message}</p>}
          {campaigns.map((campaign) => {
            const campaignBids = bids.filter(
              (bid) => bid.campaign_id === campaign.id
            );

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
                  <p className="text-sm text-muted-foreground">No bids yet.</p>
                ) : (
                  <div className="divide-y">
                    {campaignBids.map((bid) => (
                      <article key={bid.id} className="space-y-3 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold">
  {bid.creator_profile?.display_name || `Creator ${bid.creator_id.slice(0, 8)}`}
</p>

{bid.creator_profile && (
  <div className="mt-1 space-y-1 text-sm text-muted-foreground">
    {bid.creator_profile.niche && (
      <p>Niche: {bid.creator_profile.niche}</p>
    )}

    {bid.creator_profile.followers != null && (
      <p>Followers: {Number(bid.creator_profile.followers).toLocaleString()}</p>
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
  </div>
)}
                            <p className="text-xs text-muted-foreground">
                              Submitted: {new Date(bid.created_at).toLocaleDateString()}
                            </p>
                          </div>
                          <span className="rounded bg-secondary px-2 py-1 text-xs capitalize">
                            {bid.status}
                          </span>
                        </div>

                        <p className="text-lg font-semibold">
                          ${Number(bid.price_usd).toLocaleString()}
                        </p>
                        <p className="whitespace-pre-wrap text-sm">{bid.pitch}</p>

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
          })}
        </>
      )}
    </DashboardShell>
  );
}

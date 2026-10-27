import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { getCampaignBidActionState } from "@/lib/campaign-bid-action";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/campaigns/$id")({
  ssr: false,
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("campaigns")
      .select("id, title, description, platform, niche, budget_usd, deadline, status")
      .eq("id", params.id)
      .eq("status", "open")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw notFound();

    return data;
  },
  component: CampaignDetail,
  notFoundComponent: () => (
    <div className="p-16 text-center">
      <p className="text-lg font-semibold">Campaign not found</p>
      <Link to="/campaigns/" className="mt-4 inline-block text-primary hover:underline">
        Back to marketplace
      </Link>
    </div>
  ),
  errorComponent: () => (
    <p className="p-10 text-center">This campaign could not load. Please try again.</p>
  ),
});

function CampaignDetail() {
  const campaign = Route.useLoaderData();
  const {
    data: hasSubmittedBid = false,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["campaign-bid", campaign.id],
    queryFn: async () => {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;
      if (!user) return false;

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .maybeSingle();

      if (profileError) throw profileError;
      if (profile?.role !== "creator") return false;

      const { data: bid, error: bidError } = await supabase
        .from("bids")
        .select("id")
        .eq("campaign_id", campaign.id)
        .eq("creator_id", user.id)
        .maybeSingle();

      if (bidError) throw bidError;
      return Boolean(bid);
    },
    staleTime: 0,
    refetchOnMount: "always",
  });
  const bidActionState = getCampaignBidActionState({
    isChecking: isFetching,
    hasSubmittedBid,
    hasError: isError,
  });

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-5 py-10">
      <Link to="/campaigns/" className="text-sm text-muted-foreground hover:text-foreground">
        ← All campaigns
      </Link>

      <div className="grid gap-8 md:grid-cols-[1fr_300px]">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded bg-secondary px-2 py-1 font-semibold">
              {campaign.platform}
            </span>
            <span className="rounded bg-accent px-2 py-1 font-semibold">
              {campaign.niche || "General"}
            </span>
          </div>

          <h1 className="text-3xl font-semibold sm:text-4xl">{campaign.title}</h1>

          <section>
            <h2 className="mb-3 text-xl font-semibold">Campaign brief</h2>
            <p className="leading-relaxed">{campaign.description}</p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold">Deadline</h2>
            <p>{campaign.deadline || "Not specified"}</p>
          </section>
        </div>

        <aside className="h-fit space-y-4 rounded-xl border bg-card p-6">
          <div>
            <p className="text-xs text-muted-foreground">Budget</p>
            <p className="text-2xl font-semibold">
              ${Number(campaign.budget_usd).toLocaleString()}
            </p>
          </div>

          {bidActionState === "submitted" ? (
            <button type="button" disabled className="btn btn-primary w-full">
              Bid Submitted
            </button>
          ) : bidActionState === "checking" ? (
            <button type="button" disabled className="btn btn-primary w-full">
              Checking bid status...
            </button>
          ) : bidActionState === "error" ? (
            <div className="space-y-2">
              <p role="status" className="text-sm text-destructive">
                Could not verify whether you have already submitted a bid.
              </p>
              <button
                type="button"
                onClick={() => void refetch()}
                className="btn btn-outline w-full"
              >
                Check again
              </button>
            </div>
          ) : (
            <Link
              to="/campaigns/$id/bid"
              params={{ id: campaign.id }}
              className="btn btn-primary w-full"
            >
              Submit a bid
            </Link>
          )}
        </aside>
      </div>
    </div>
  );
}

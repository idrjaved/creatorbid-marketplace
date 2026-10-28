import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { getCampaignBidActionState } from "@/lib/campaign-bid-action";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/campaigns/$id")({
  ssr: false,
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("campaigns")
      .select("id, brand_id, title, description, platform, niche, budget_usd, deadline, status")
      .eq("id", params.id)
      .maybeSingle();

    if (error) throw error;
    if (!data) throw notFound();

    const { data: brandProfile, error: brandProfileError } = await supabase
      .from("campaign_brand_names")
      .select("company_name")
      .eq("id", data.brand_id)
      .maybeSingle();

    if (brandProfileError) throw brandProfileError;

    return { ...data, brandName: brandProfile?.company_name?.trim() || "Brand not specified" };
  },
  component: CampaignDetail,
  notFoundComponent: () => (
    <div className="p-16 text-center">
      <p className="text-lg font-semibold">Campaign not found</p>
      <Link to="/campaigns" className="mt-4 inline-block text-primary hover:underline">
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
    <div className="mx-auto max-w-7xl space-y-7 px-5 py-8 sm:py-12 lg:px-8">
      <Link to="/campaigns" className="text-sm text-muted-foreground hover:text-foreground">
        ← All campaigns
      </Link>

      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_340px] md:gap-10">
        <div className="space-y-7">
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-md bg-secondary px-2.5 py-1.5 font-semibold">
              {campaign.platform}
            </span>
            <span className="rounded-md bg-accent px-2.5 py-1.5 font-semibold text-accent-foreground">
              {campaign.niche || "General"}
            </span>
          </div>

          <h1 className="text-3xl font-semibold leading-tight sm:text-4xl">{campaign.title}</h1>
          <p className="text-sm text-muted-foreground">
            Posted by <span className="font-semibold text-foreground">{campaign.brandName}</span>
          </p>

          <section className="rounded-2xl border bg-card p-5 shadow-card sm:p-7">
            <h2 className="mb-3 text-lg font-semibold">Campaign brief</h2>
            <p className="leading-7 text-muted-foreground">{campaign.description}</p>
          </section>

          <section className="rounded-2xl border bg-card p-5 sm:p-7">
            <h2 className="mb-2 text-lg font-semibold">Deadline</h2>
            <p className="text-muted-foreground">{campaign.deadline || "Not specified"}</p>
          </section>
        </div>

        <aside className="h-fit space-y-5 rounded-2xl border bg-card p-6 shadow-card md:sticky md:top-28">
          <div>
            <p className="text-sm text-muted-foreground">Campaign budget</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">
              ${Number(campaign.budget_usd).toLocaleString()}
            </p>
          </div>

          <div className="border-t pt-5">
          {campaign.status !== "open" ? (
            <button type="button" disabled className="btn btn-outline w-full">
              Campaign closed
            </button>
          ) : bidActionState === "submitted" ? (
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
          </div>
        </aside>
      </div>
    </div>
  );
}

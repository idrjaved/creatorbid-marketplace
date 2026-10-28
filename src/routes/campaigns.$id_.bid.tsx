import { useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/campaigns/$id_/bid")({
  ssr: false,
  loader: async ({ params }) => {
    const { data, error } = await supabase
      .from("campaigns")
      .select("id, title, budget_usd, status")
      .eq("id", params.id)
      .eq("status", "open")
      .maybeSingle();

    if (error) throw error;
    if (!data) throw notFound();

    return data;
  },
  component: BidPage,
  notFoundComponent: () => <p className="p-10 text-center">Campaign not found or closed.</p>,
  errorComponent: () => (
    <p className="p-10 text-center">This page could not load. Please try again.</p>
  ),
});

function BidPage() {
  const campaign = Route.useLoaderData();
  const [price, setPrice] = useState("");
  const [pitch, setPitch] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setSuccess(false);

    const proposedPrice = Number(price);

    if (!Number.isFinite(proposedPrice) || proposedPrice <= 0) {
      setMessage("Enter a valid price greater than zero.");
      return;
    }

    if (!pitch.trim() || pitch.trim().length > 2000) {
      setMessage("Your pitch must contain between 1 and 2000 characters.");
      return;
    }

    setSaving(true);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setMessage("Please log in with your creator account before submitting a bid.");
      setSaving(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError || profile?.role !== "creator") {
      setMessage("Only creator accounts can submit bids.");
      setSaving(false);
      return;
    }

    const { error } = await supabase.from("bids").insert({
      campaign_id: campaign.id,
      creator_id: user.id,
      price_usd: proposedPrice,
      pitch: pitch.trim(),
    });

    setSaving(false);

    if (error) {
      if (error.code === "23505") {
        setMessage("You have already submitted a bid for this campaign.");
      } else if (error.code === "23514") {
        setMessage("This campaign is no longer accepting bids.");
      } else {
        setMessage(`Could not submit your bid: ${error.message}`);
      }
      return;
    }

    setSuccess(true);
    setMessage("Your bid was submitted successfully!");
    setPrice("");
    setPitch("");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-7 px-5 py-8 sm:py-12">
      <Link
        to="/campaigns/$id"
        params={{ id: campaign.id }}
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← Back to campaign
      </Link>

      <div>
        <p className="mb-2 text-sm font-semibold text-primary">Campaign proposal</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">Submit a bid</h1>
        <p className="mt-2 text-muted-foreground">
          {campaign.title} · Campaign budget: ${Number(campaign.budget_usd).toLocaleString()}
        </p>
      </div>

      <form
        className="space-y-5 rounded-2xl border bg-card p-6 shadow-card sm:p-8"
        onSubmit={handleSubmit}
      >
        <div>
          <label htmlFor="price" className="mb-1 block text-sm font-medium">
            Proposed price (USD)
          </label>
          <input
            id="price"
            name="price"
            type="number"
            min="0.01"
            step="0.01"
            required
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            className="field-input w-full"
            placeholder="e.g. 250"
          />
        </div>

        <div>
          <label htmlFor="pitch" className="mb-1 block text-sm font-medium">
            Your pitch
          </label>
          <textarea
            id="pitch"
            name="pitch"
            rows={7}
            maxLength={2000}
            required
            value={pitch}
            onChange={(event) => setPitch(event.target.value)}
            className="field-input w-full"
            placeholder="Explain your content idea and why your audience is a good fit."
          />
          <p className="mt-1 text-xs text-muted-foreground">{pitch.length}/2000 characters</p>
        </div>

        {message && (
          <p role="status" className={success ? "text-sm text-green-600" : "text-sm"}>
            {message}
          </p>
        )}

        <button type="submit" disabled={saving} className="btn btn-primary w-full">
          {saving ? "Submitting..." : "Submit bid"}
        </button>
      </form>
    </div>
  );
}

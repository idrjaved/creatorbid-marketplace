import { zodResolver } from "@hookform/resolvers/zod";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { DemoBadge, NotConnectedNotice } from "@/components/demo/Notices";
import { Field } from "@/components/forms/Field";
import { campaignQuery, formatUsd } from "@/lib/data";
import { bidSchema } from "@/lib/schemas";

export const Route = createFileRoute("/campaigns/$id_/bid")({
  loader: async ({ context, params }) => {
    const c = await context.queryClient.ensureQueryData(campaignQuery(params.id));
    if (!c) throw notFound();
    return { title: c.title };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData ? `Bid on ${loaderData.title} — CreatorBid` : "Submit a bid — CreatorBid" },
      { name: "description", content: "Submit your proposed price and pitch for this campaign." },
      { property: "og:title", content: "Submit a bid — CreatorBid" },
      { property: "og:description", content: "Pitch your idea and name your price." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: BidPage,
  errorComponent: () => <p className="p-10 text-center">This page could not load.</p>,
  notFoundComponent: () => <p className="p-10 text-center">Campaign not found.</p>,
});

type BidInput = z.input<typeof bidSchema>;

function BidPage() {
  const { id } = Route.useParams();
  const { data: c } = useSuspenseQuery(campaignQuery(id));
  const { register, watch, formState: { errors } } = useForm<BidInput>({ resolver: zodResolver(bidSchema), mode: "onTouched" });
  const pitchLen = String(watch("pitch") ?? "").length;
  if (!c) return null;
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-5 py-10">
      <Link to="/campaigns/$id" params={{ id }} className="text-sm text-muted-foreground hover:text-foreground">← Back to campaign</Link>
      <div>
        <h1 className="text-3xl font-semibold">Submit a bid</h1>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-muted-foreground">
          {c.title} · {c.brandName} · budget {formatUsd(c.budgetUsd)} {c.isDemo && <DemoBadge />}
        </p>
      </div>
      <form className="space-y-5 rounded-xl border bg-card p-6 shadow-card" onSubmit={(e) => e.preventDefault()} noValidate>
        <Field label="Proposed price (USD)" htmlFor="price" error={errors.priceUsd?.message} help="What you'll charge for all deliverables.">
          <input id="price" type="number" min={1} inputMode="numeric" className="field-input" {...register("priceUsd")} />
        </Field>
        <Field label="Your pitch" htmlFor="pitch" error={errors.pitch?.message} help={`${pitchLen}/2000 — explain your idea and why your audience fits.`}>
          <textarea id="pitch" rows={7} className="field-input" {...register("pitch")} />
        </Field>
        <NotConnectedNotice action="Submitting bids" />
        <button type="submit" disabled className="btn btn-primary w-full">Submit bid</button>
      </form>
    </div>
  );
}

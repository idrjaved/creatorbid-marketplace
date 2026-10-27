import { Link } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { DemoBadge } from "@/components/demo/Notices";
import { formatDate, formatUsd } from "@/lib/data";
import type { Campaign } from "@/lib/types";

export function CampaignCard({ c }: { c: Campaign }) {
  return (
    <Link to="/campaigns/$id" params={{ id: c.id }} className="group flex flex-col rounded-2xl border bg-card p-5 shadow-card transition-all hover:-translate-y-1 hover:border-primary/30 hover:shadow-lg sm:p-6">
      <div className="flex items-center justify-between text-xs">
        <span className="flex gap-2">
          <span className="rounded-md bg-secondary px-2.5 py-1 font-semibold">{c.platform}</span>
          <span className="rounded-md bg-accent px-2.5 py-1 font-semibold text-accent-foreground">{c.niche}</span>
        </span>
        {c.isDemo && <DemoBadge />}
      </div>
      <h3 className="mt-5 text-lg font-semibold leading-snug group-hover:text-primary">{c.title}</h3>
      <p className="text-sm text-muted-foreground">{c.brandName} · {c.region}</p>
      <ul className="mt-4 flex-1 space-y-2 text-sm text-muted-foreground">
        {c.deliverables.map((d) => <li key={d}>• {d}</li>)}
      </ul>
      <div className="mt-5 flex items-end justify-between border-t pt-4">
        <div>
          <p className="text-xs text-muted-foreground">Budget</p>
          <p className="mt-1 text-xl font-semibold tracking-tight">{formatUsd(c.budgetUsd)}</p>
        </div>
        <p className="flex items-center gap-1 text-xs text-muted-foreground">
          <CalendarDays className="h-3.5 w-3.5" /> {formatDate(c.deadline)}
        </p>
      </div>
    </Link>
  );
}

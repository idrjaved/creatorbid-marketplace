import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { DemoBanner } from "@/components/demo/Notices";

type Item = { to: "/creator" | "/brand" | "/brand/proposals" | "/campaigns"; label: string };

export function DashboardShell({ title, items, children }: { title: string; items: Item[]; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <div className="grid gap-8 md:grid-cols-[200px_1fr]">
        <nav className="flex gap-2 overflow-x-auto md:flex-col">
          {items.map((i) => (
            <Link key={i.to} to={i.to} activeOptions={{ exact: true }}
              className="whitespace-nowrap rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-secondary"
              activeProps={{ className: "bg-accent font-semibold text-accent-foreground" }}>
              {i.label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0 space-y-6">
          <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
          <DemoBanner>Preview: sample data. This dashboard shows demo content until accounts and storage are connected.</DemoBanner>
          {children}
        </div>
      </div>
    </div>
  );
}

export function Panel({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-6 shadow-card">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

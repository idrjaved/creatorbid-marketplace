import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { UnreadMessagesBadge } from "./UnreadMessagesBadge";

type Item = {
  to:
    | "/creator"
    | "/creator/applications"
    | "/brand"
    | "/brand/proposals"
    | "/campaigns"
    | "/messages";
  label: string;
};

export function DashboardShell({
  title,
  items,
  children,
}: {
  title: string;
  items: Item[];
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-7xl px-5 py-8 sm:py-10 lg:px-8">
      <div className="grid gap-6 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10">
        <nav aria-label="Dashboard navigation" className="flex gap-2 overflow-x-auto rounded-xl border bg-card p-2 md:flex-col md:self-start">
          {items.map((i) => (
            <Link
              key={i.to}
              to={i.to}
              activeOptions={{ exact: true }}
              className="whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
              activeProps={{ className: "bg-accent font-semibold text-accent-foreground" }}
            >
              {i.label}
              {i.to === "/messages" && <UnreadMessagesBadge />}
            </Link>
          ))}
        </nav>
        <div className="min-w-0 space-y-6">
          <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>
          {children}
        </div>
      </div>
    </div>
  );
}

export function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border bg-card p-5 shadow-card sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold tracking-tight sm:text-xl">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

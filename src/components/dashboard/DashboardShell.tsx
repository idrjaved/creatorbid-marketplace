import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  Building2,
  ClipboardCheck,
  ClipboardList,
  MessageSquareText,
  Search,
  UserRound,
} from "lucide-react";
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

const itemIcons = {
  "/creator": UserRound,
  "/creator/applications": ClipboardList,
  "/brand": Building2,
  "/brand/proposals": ClipboardCheck,
  "/campaigns": Search,
  "/messages": MessageSquareText,
} as const;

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
      <div className="grid gap-6 md:grid-cols-[240px_minmax(0,1fr)] md:gap-10">
        <nav
          aria-label="Dashboard navigation"
          className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-800 bg-slate-950 p-3 shadow-lg shadow-slate-950/10 md:flex md:flex-col md:self-start md:p-4"
        >
          {items.map((i) => {
            const Icon = itemIcons[i.to];
            return (
              <Link
                key={i.to}
                to={i.to}
                activeOptions={{ exact: true }}
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold tracking-wide text-slate-200 transition-all duration-200 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                activeProps={{
                  className:
                    "bg-indigo-600 text-white shadow-md shadow-indigo-950/30 ring-1 ring-white/10 hover:bg-indigo-500 hover:text-white",
                  "aria-current": "page",
                }}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0 text-teal-300" />
                <span className="min-w-0 flex-1">{i.label}</span>
                {i.to === "/messages" && <UnreadMessagesBadge />}
              </Link>
            );
          })}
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

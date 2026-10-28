import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  Bookmark,
  Building2,
  ClipboardCheck,
  ClipboardList,
  MessageSquareText,
  Search,
  UserRound,
  Users,
} from "lucide-react";
import { UnreadMessagesBadge } from "./UnreadMessagesBadge";

type Item = {
  to:
    | "/creator"
    | "/creator/applications"
    | "/brand"
    | "/brand/campaigns"
    | "/brand/proposals"
    | "/discover"
    | "/brand/shortlists"
    | "/campaigns"
    | "/messages";
  label: string;
};

export const CREATOR_DASHBOARD_ITEMS: Item[] = [
  { to: "/creator", label: "Profile" },
  { to: "/creator/applications", label: "My Applications" },
  { to: "/campaigns", label: "Browse Campaigns" },
  { to: "/messages", label: "Messages" },
];

export const BRAND_DASHBOARD_ITEMS: Item[] = [
  { to: "/brand", label: "Overview" },
  { to: "/brand/campaigns", label: "Campaigns" },
  { to: "/brand/proposals", label: "Proposals" },
  { to: "/discover", label: "Discover Creators" },
  { to: "/brand/shortlists", label: "Shortlists" },
  { to: "/messages", label: "Messages" },
];

const itemIcons = {
  "/creator": UserRound,
  "/creator/applications": ClipboardList,
  "/brand": Building2,
  "/brand/campaigns": ClipboardList,
  "/brand/proposals": ClipboardCheck,
  "/discover": Users,
  "/brand/shortlists": Bookmark,
  "/campaigns": Search,
  "/messages": MessageSquareText,
} as const;

export function DashboardShell({
  title,
  items,
  creatorNav = false,
  hideTitle = false,
  children,
}: {
  title: string;
  items: Item[];
  creatorNav?: boolean;
  hideTitle?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-7xl px-5 py-8 sm:py-10 lg:px-8">
      <div className="grid gap-6 md:grid-cols-[240px_minmax(0,1fr)] md:gap-10">
        <nav
          aria-label="Dashboard navigation"
          className="grid grid-cols-2 gap-2 rounded-2xl border border-[#E4DFFF] bg-[#F1EEFF] p-3 shadow-card md:flex md:flex-col md:self-start md:p-4"
        >
          {(creatorNav ? CREATOR_DASHBOARD_ITEMS : items).map((i) => {
            const Icon = itemIcons[i.to];
            return (
              <Link
                key={i.to}
                to={i.to}
                activeOptions={{ exact: i.to !== "/brand/campaigns" }}
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium tracking-wide text-slate-700 transition-all duration-200 hover:bg-white/75 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 focus-visible:ring-offset-[#F1EEFF]"
                activeProps={{
                  className:
                    "bg-[#4F46E5] text-white shadow-md shadow-indigo-950/15 hover:bg-indigo-600 hover:text-white",
                  "aria-current": "page",
                }}
              >
                <Icon aria-hidden="true" className="size-5 shrink-0 text-current" />
                <span className="min-w-0 flex-1">{i.label}</span>
                {i.to === "/messages" && <UnreadMessagesBadge />}
              </Link>
            );
          })}
        </nav>
        <div className="min-w-0 space-y-6">
          {!hideTitle && <h1 className="text-3xl font-semibold sm:text-4xl">{title}</h1>}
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

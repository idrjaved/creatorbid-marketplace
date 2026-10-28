import { Link } from "@tanstack/react-router";
import {
  ArrowUpRight,
  BriefcaseBusiness,
  DollarSign,
  Eye,
  Heart,
  Instagram,
  Music2,
  Users,
  Youtube,
} from "lucide-react";
import { Panel } from "./DashboardShell";
import { FeaturedVideoCard } from "./FeaturedVideoCard";
import { safeExternalUrl } from "@/lib/utils";
import type { Niche } from "@/lib/types";

type CreatorProfileSummary = {
  displayName: string;
  avatarUrl: string | null;
  bio: string;
  location: string;
  niches: Niche[];
  otherNiche: string;
  socials: { tiktok: string; instagram: string; youtube: string };
  metrics: { followers: number; avgViews: number; engagementRate: number };
  portfolio: { title: string; url: string }[];
  featuredVideos: string[];
  askingRateUsd: number;
};

export function CreatorProfileOverview({
  profile,
  pendingApplications,
  acceptedApplications,
}: {
  profile: CreatorProfileSummary;
  pendingApplications: number;
  acceptedApplications: number;
}) {
  const socialLinks = [
    { label: "TikTok", url: profile.socials.tiktok, Icon: Music2 },
    { label: "Instagram", url: profile.socials.instagram, Icon: Instagram },
    { label: "YouTube", url: profile.socials.youtube, Icon: Youtube },
    { label: "Portfolio", url: profile.portfolio[0]?.url ?? "", Icon: BriefcaseBusiness },
  ].flatMap(({ label, url, Icon }) => {
    const safeUrl = safeExternalUrl(url);
    return safeUrl ? [{ label, url: safeUrl, Icon }] : [];
  });

  const metrics = [
    {
      label: "Total Followers",
      value: Number(profile.metrics.followers).toLocaleString(),
      Icon: Users,
    },
    { label: "Average Views", value: Number(profile.metrics.avgViews).toLocaleString(), Icon: Eye },
    {
      label: "Engagement Rate",
      value: `${profile.metrics.engagementRate}%`,
      Icon: Heart,
    },
    {
      label: "Rate Per Post",
      value: `$${Number(profile.askingRateUsd).toLocaleString()}`,
      Icon: DollarSign,
    },
  ];
  const categories = [
    ...profile.niches,
    ...(profile.otherNiche ? [profile.otherNiche] : []),
  ];

  return (
    <div className="space-y-6">
      <section
        aria-label="Creator identity"
        className="rounded-2xl border bg-card p-5 shadow-card sm:p-8"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          {profile.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={`${profile.displayName || "Creator"} profile`}
              className="size-20 shrink-0 rounded-2xl object-cover"
            />
          ) : (
            <div
              aria-hidden="true"
              className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-accent text-3xl font-semibold text-accent-foreground"
            >
              {profile.displayName.trim().charAt(0).toUpperCase() || "C"}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {profile.displayName || "Creator name not set"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {profile.location || "Location not added"}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {categories.length > 0 ? (
                categories.map((niche) => (
                  <span
                    key={niche}
                    className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground"
                  >
                    {niche}
                  </span>
                ))
              ) : (
                <span className="text-sm text-muted-foreground">No categories added</span>
              )}
            </div>
          </div>
        </div>
        <div className="mt-6 border-t pt-5">
          <h3 className="text-sm font-semibold">About</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
            {profile.bio || "Add a short bio to introduce yourself to brands."}
          </p>
        </div>
      </section>

      <Panel title="Social profiles & portfolio">
        {socialLinks.length > 0 ? (
          <div className="flex flex-wrap gap-3">
            {socialLinks.map(({ label, url, Icon }) => (
              <a
                key={label}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E4DFFF] bg-[#F1EEFF] px-4 py-2 text-sm font-medium text-indigo-800 transition-colors hover:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Icon aria-hidden="true" className="size-4" />
                {label}
                <ArrowUpRight aria-hidden="true" className="size-3.5 text-indigo-500" />
              </a>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Add your social profiles or portfolio link to help brands discover your work.
          </p>
        )}
      </Panel>

      <Panel title="Performance">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map(({ label, value, Icon }) => (
            <div key={label} className="rounded-xl border bg-white p-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Icon aria-hidden="true" className="size-4 text-primary" />
                <span>{label}</span>
              </div>
              <p className="mt-3 text-2xl font-semibold tracking-tight">{value}</p>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Featured work">
        {profile.featuredVideos.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {profile.featuredVideos.slice(0, 3).map((url) => (
              <FeaturedVideoCard key={url} url={url} />
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed bg-secondary/50 px-5 py-8 text-center">
            <BriefcaseBusiness aria-hidden="true" className="mx-auto size-8 text-primary" />
            <h3 className="mt-3 font-semibold">Your best work will shine here</h3>
            <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-muted-foreground">
              Add up to three TikTok, Instagram, or YouTube videos or Shorts from Edit Profile.
            </p>
          </div>
        )}
      </Panel>

      <Panel title="Collaboration overview">
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            to="/creator/applications"
            className="group rounded-xl border bg-white p-4 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="text-sm text-muted-foreground">Pending applications</span>
            <span className="mt-2 flex items-center justify-between text-2xl font-semibold">
              {pendingApplications}
              <ArrowUpRight
                aria-hidden="true"
                className="size-5 text-muted-foreground transition-colors group-hover:text-primary"
              />
            </span>
          </Link>
          <Link
            to="/creator/applications"
            className="group rounded-xl border bg-white p-4 transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="text-sm text-muted-foreground">Accepted applications</span>
            <span className="mt-2 flex items-center justify-between text-2xl font-semibold">
              {acceptedApplications}
              <ArrowUpRight
                aria-hidden="true"
                className="size-5 text-muted-foreground transition-colors group-hover:text-primary"
              />
            </span>
          </Link>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Active collaborations aren&apos;t shown because the current application statuses
          don&apos;t reliably distinguish ongoing work.
        </p>
      </Panel>
    </div>
  );
}

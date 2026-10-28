import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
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
import { CreatorListControls } from "@/components/creators/CreatorListControls";
import { useCreatorLists } from "@/hooks/use-creator-lists";
import {
  BRAND_DASHBOARD_ITEMS,
  DashboardShell,
  Panel,
} from "@/components/dashboard/DashboardShell";
import { FeaturedVideoCard } from "@/components/dashboard/FeaturedVideoCard";
import {
  formatCreatorLocation,
  normalizeCountry,
  parseLegacyLocation,
} from "@/lib/country-options";
import { parseFeaturedVideoUrl } from "@/lib/featured-videos";
import { normalizeNiche } from "@/lib/types";
import { safeExternalUrl } from "@/lib/utils";
import { CREATOR_AVATAR_BUCKET } from "@/lib/creator-profile";
import { supabase } from "@/lib/supabase";

const CREATOR_PROFILE_COLUMNS =
  "id, display_name, bio, tiktok, instagram, youtube, niche, other_niche, followers, avg_views, engagement_rate, portfolio_url, asking_rate_usd, avatar_path, location_city, location_country, location_legacy, featured_videos";

type CreatorProfileRow = {
  id: string;
  display_name: string | null;
  bio: string | null;
  tiktok: string | null;
  instagram: string | null;
  youtube: string | null;
  niche: string | null;
  other_niche: string | null;
  followers: number | null;
  avg_views: number | null;
  engagement_rate: number | null;
  portfolio_url: string | null;
  asking_rate_usd: number | null;
  avatar_path: string | null;
  location_city: string | null;
  location_country: string | null;
  location_legacy: string | null;
  featured_videos: unknown;
};

export const Route = createFileRoute("/creators/$id")({
  ssr: false,
  loader: async ({ params }) => {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) throw redirect({ to: "/login" });

    const { data: account, error: accountError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (accountError) throw accountError;
    if (account?.role !== "brand") throw redirect({ to: "/login" });

    const rpc = await supabase.rpc("get_creator_directory_profile", { p_creator_id: params.id });
    let data = (rpc.data as unknown as CreatorProfileRow[] | null)?.[0] ?? null;
    let error = rpc.error;
    if (error && (error.code === "PGRST202" || error.code === "42883")) {
      // Directory function not installed yet: fall back to the existing RLS-protected read.
      const direct = await supabase
        .from("creator_profiles")
        .select(CREATOR_PROFILE_COLUMNS)
        .eq("id", params.id)
        .maybeSingle();
      data = direct.data as unknown as CreatorProfileRow | null;
      error = direct.error;
    }
    if (error) throw error;
    if (!data) throw notFound();

    const legacyLocation = data.location_legacy ?? "";
    const parsedLocation = parseLegacyLocation(legacyLocation);
    const city = data.location_city ?? parsedLocation.city;
    const country = normalizeCountry(data.location_country ?? parsedLocation.country) || "";
    const categories: string[] = (data.niche ?? "")
      .split(",")
      .map((category: string) => normalizeNiche(category.trim()))
      .filter(Boolean);
    if (typeof data.other_niche === "string" && data.other_niche) {
      categories.push(data.other_niche);
    }
    const videos: string[] = (Array.isArray(data.featured_videos) ? data.featured_videos : [])
      .filter((url: unknown): url is string => typeof url === "string")
      .flatMap((url) => {
        const video = parseFeaturedVideoUrl(url);
        return video ? [video.url] : [];
      })
      .slice(0, 3);

    return {
      ...data,
      location: formatCreatorLocation(city, country) || legacyLocation,
      categories: [...new Set(categories)],
      videos,
      avatarUrl: data.avatar_path
        ? supabase.storage.from(CREATOR_AVATAR_BUCKET).getPublicUrl(data.avatar_path).data.publicUrl
        : null,
    };
  },
  component: BrandCreatorProfile,
  notFoundComponent: () => <p className="p-10 text-center">Creator profile not found.</p>,
});

function BrandCreatorProfile() {
  const creator = Route.useLoaderData();
  const lists = useCreatorLists();
  const socialLinks = [
    { label: "TikTok", url: creator.tiktok, Icon: Music2 },
    { label: "Instagram", url: creator.instagram, Icon: Instagram },
    { label: "YouTube", url: creator.youtube, Icon: Youtube },
    { label: "Portfolio", url: creator.portfolio_url, Icon: BriefcaseBusiness },
  ].flatMap(({ label, url, Icon }) => {
    const safeUrl = safeExternalUrl(url);
    return safeUrl ? [{ label, url: safeUrl, Icon }] : [];
  });
  const metrics = [
    {
      label: "Total Followers",
      value: Number(creator.followers ?? 0).toLocaleString(),
      Icon: Users,
    },
    { label: "Average Views", value: Number(creator.avg_views ?? 0).toLocaleString(), Icon: Eye },
    { label: "Engagement Rate", value: `${Number(creator.engagement_rate ?? 0)}%`, Icon: Heart },
    {
      label: "Rate Per Post",
      value: `$${Number(creator.asking_rate_usd ?? 0).toLocaleString()}`,
      Icon: DollarSign,
    },
  ];

  return (
    <DashboardShell title="Creator profile" items={BRAND_DASHBOARD_ITEMS}>
      <div className="space-y-6">
        <section
          aria-label="Creator identity"
          className="rounded-2xl border bg-card p-5 shadow-card sm:p-8"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            {creator.avatarUrl ? (
              <img src={creator.avatarUrl} alt="" className="size-20 rounded-2xl object-cover" />
            ) : (
              <div className="flex size-20 items-center justify-center rounded-2xl bg-accent text-3xl font-semibold text-accent-foreground">
                {creator.display_name?.trim().charAt(0).toUpperCase() || "C"}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold sm:text-3xl">
                {creator.display_name || "Creator"}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {creator.location || "Location not added"}
              </p>
              <div className="mt-3">
                <CreatorListControls
                  creatorId={creator.id}
                  creatorName={creator.display_name || "Creator"}
                  lists={lists}
                />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {creator.categories.map((category) => (
                  <span
                    key={category}
                    className="rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-foreground"
                  >
                    {category}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-6 border-t pt-5">
            <h2 className="text-sm font-semibold">About</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
              {creator.bio || "This creator hasn’t added a bio yet."}
            </p>
          </div>
        </section>

        <Panel title="Social profiles & portfolio">
          {socialLinks.length ? (
            <div className="flex flex-wrap gap-3">
              {socialLinks.map(({ label, url, Icon }) => (
                <a
                  key={label}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#E4DFFF] bg-[#F1EEFF] px-4 py-2 text-sm font-medium text-indigo-800 hover:bg-indigo-100"
                >
                  <Icon aria-hidden="true" className="size-4" />
                  {label}
                  <ArrowUpRight aria-hidden="true" className="size-3.5 text-indigo-500" />
                </a>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No social or portfolio links added.</p>
          )}
        </Panel>

        <Panel title="Performance">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {metrics.map(({ label, value, Icon }) => (
              <div key={label} className="rounded-xl border bg-white p-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Icon aria-hidden="true" className="size-4 text-primary" />
                  {label}
                </div>
                <p className="mt-3 text-2xl font-semibold">{value}</p>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Featured work">
          {creator.videos.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {creator.videos.map((url: string) => (
                <FeaturedVideoCard key={url} url={url} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No featured videos added.</p>
          )}
        </Panel>
      </div>
    </DashboardShell>
  );
}

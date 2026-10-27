import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { Field } from "@/components/forms/Field";
import { supabase } from "@/lib/supabase";
import { creatorProfileSchema } from "@/lib/schemas";
import { NICHES } from "@/lib/types";
import type { Niche } from "@/lib/types";
import { safeExternalUrl } from "@/lib/utils";

export const Route = createFileRoute("/creator")({
  ssr: false,
  loader: async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      throw redirect({ to: "/login" });
    }

    const { data: account, error: accountError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (accountError) throw accountError;
    if (account?.role !== "creator") {
      throw redirect({ to: "/login" });
    }

    const { data, error: profileError } = await supabase
      .from("creator_profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) throw profileError;

    const niches = (data?.niche ?? "")
      .split(",")
      .map((niche: string) => niche.trim())
      .filter((niche: string): niche is Niche => NICHES.includes(niche as Niche));

    return {
      id: user.id,
      displayName: data?.display_name || user.user_metadata?.["full_name"] || "",
      bio: typeof user.user_metadata?.["bio"] === "string" ? user.user_metadata["bio"] : "",
      location:
        typeof user.user_metadata?.["location"] === "string" ? user.user_metadata["location"] : "",
      socials: {
        tiktok: data?.tiktok || "",
        instagram: data?.instagram || "",
        youtube: data?.youtube || "",
      },
      niches,
      metrics: {
        followers: data?.followers ?? 0,
        avgViews: data?.avg_views ?? 0,
        engagementRate: Number(data?.engagement_rate ?? 0),
      },
      portfolio: data?.portfolio_url ? [{ title: "Portfolio", url: data.portfolio_url }] : [],
      askingRateUsd: Number(data?.asking_rate_usd ?? 0),
    };
  },
  head: () => ({
    meta: [
      { title: "Creator dashboard — CreatorBid" },
      {
        name: "description",
        content: "Manage your creator profile, socials, metrics, portfolio and rate.",
      },
      { property: "og:title", content: "Creator dashboard — CreatorBid" },
      { property: "og:description", content: "Your CreatorBid creator profile." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CreatorDashboard,
  errorComponent: ({ error }) => (
    <pre className="m-6 whitespace-pre-wrap text-red-600">
      {error instanceof Error ? error.message : String(error)}
    </pre>
  ),
  notFoundComponent: () => <p className="p-10 text-center">Profile not found.</p>,
});

type Input = z.input<typeof creatorProfileSchema>;

function CreatorDashboard() {
  const profile = Route.useLoaderData();
  const [savedProfile, setSavedProfile] = useState(profile);
  const [isEditing, setIsEditing] = useState(false);
  const [message, setMessage] = useState("");
  const {
    register,
    watch,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Input>({
    resolver: zodResolver(creatorProfileSchema),
    mode: "onTouched",
    defaultValues: getProfileFormValues(profile),
  });

  const onSubmit = handleSubmit(async (values) => {
    setMessage("");

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setMessage("Please log in again to save your profile.");
      return;
    }

    const { data: account, error: accountError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (accountError || account?.role !== "creator") {
      setMessage("Only creator accounts can edit a creator profile.");
      return;
    }

    const { error: profileError } = await supabase.from("creator_profiles").upsert(
      {
        id: user.id,
        display_name: values.displayName.trim(),
        tiktok: values.tiktok,
        instagram: values.instagram,
        youtube: values.youtube,
        niche: values.niches.join(", "),
        followers: Number(values.followers),
        avg_views: Number(values.avgViews),
        engagement_rate: Number(values.engagementRate),
        portfolio_url: values.portfolioUrl,
        asking_rate_usd: Number(values.askingRateUsd),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );

    if (profileError) {
      setMessage(`Could not save profile: ${profileError.message}`);
      return;
    }

    const { error: metadataError } = await supabase.auth.updateUser({
      data: { bio: values.bio.trim(), location: values.location.trim() },
    });

    if (metadataError) {
      setMessage(
        `Your profile details were saved, but your bio and location could not be saved: ${metadataError.message}`,
      );
      return;
    }

    setSavedProfile({
      ...savedProfile,
      displayName: values.displayName.trim(),
      bio: values.bio.trim(),
      location: values.location.trim(),
      socials: {
        tiktok: values.tiktok,
        instagram: values.instagram,
        youtube: values.youtube,
      },
      niches: values.niches,
      metrics: {
        followers: Number(values.followers),
        avgViews: Number(values.avgViews),
        engagementRate: Number(values.engagementRate),
      },
      portfolio: values.portfolioUrl ? [{ title: "Portfolio", url: values.portfolioUrl }] : [],
      askingRateUsd: Number(values.askingRateUsd),
    });
    reset(values);
    setIsEditing(false);
    setMessage("Creator profile saved successfully.");
  });

  const values = watch();
  const checks = [
    values.displayName,
    values.bio.trim(),
    values.location.trim(),
    values.tiktok || values.instagram || values.youtube,
    values.niches.length > 0,
    Number(values.followers) > 0,
    values.portfolioUrl,
    Number(values.askingRateUsd) > 0,
  ];
  const completion = Math.round((checks.filter(Boolean).length / checks.length) * 100);

  return (
    <DashboardShell
      title="Creator dashboard"
      items={[
        { to: "/creator", label: "Profile" },
        { to: "/creator/applications", label: "My Applications" },
        { to: "/campaigns", label: "Browse campaigns" },
        { to: "/messages", label: "Messages" },
      ]}
    >
      <Panel
        title="Profile completion"
        action={
          completion < 100 && !isEditing ? (
            <button type="button" className="btn btn-primary py-2" onClick={() => setIsEditing(true)}>
              Complete Profile
            </button>
          ) : (
            <span className="rounded-full bg-accent px-3 py-1 text-sm font-semibold text-accent-foreground">
              {completion}%
            </span>
          )
        }
      >
        <div
          className="h-2.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Profile completion"
          aria-valuenow={completion}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div className="h-full bg-primary transition-all" style={{ width: `${completion}%` }} />
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          Add your bio, location, a social link, categories, metrics, portfolio and rate to reach
          100%.
        </p>
      </Panel>

      {message && (
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}

      {!isEditing ? (
        <Panel
          title="Creator profile"
          action={
            <button type="button" className="btn btn-outline py-2" onClick={() => setIsEditing(true)}>
              Edit Profile
            </button>
          }
        >
          <div className="flex flex-col gap-5 border-b pb-5 sm:flex-row sm:items-center">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-xl font-bold text-accent-foreground">
              {savedProfile.displayName.trim().charAt(0).toUpperCase() || "C"}
            </div>
            <div className="min-w-0">
              <h3 className="text-xl font-semibold">{savedProfile.displayName || "Creator name not set"}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{savedProfile.location || "Location not added"}</p>
            </div>
          </div>
          <div className="grid gap-6 py-6 md:grid-cols-2">
            <section>
              <h3 className="text-sm font-semibold">About</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">
                {savedProfile.bio || "Add a short bio to introduce yourself to brands."}
              </p>
            </section>
            <section>
              <h3 className="text-sm font-semibold">Social profiles</h3>
              <div className="mt-2 space-y-2 text-sm">
                {([
                  ["TikTok", savedProfile.socials.tiktok],
                  ["Instagram", savedProfile.socials.instagram],
                  ["YouTube", savedProfile.socials.youtube],
                ] as const).map(([label, url]) => (
                  <p key={label}>
                    <span className="text-muted-foreground">{label}: </span>
                    {safeExternalUrl(url) ? (
                      <a href={safeExternalUrl(url)} target="_blank" rel="noreferrer" className="break-all font-medium text-primary hover:underline">
                        {url}
                      </a>
                    ) : (
                      <span className="text-muted-foreground">Not added</span>
                    )}
                  </p>
                ))}
              </div>
            </section>
          </div>
          <section className="border-t py-5">
            <h3 className="text-sm font-semibold">Content categories</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {savedProfile.niches.length > 0 ? savedProfile.niches.map((niche: Niche) => (
                <span key={niche} className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
                  {niche}
                </span>
              )) : <span className="text-sm text-muted-foreground">No categories added</span>}
            </div>
          </section>
          <section className="border-t pt-5">
            <h3 className="text-sm font-semibold">Audience & rates</h3>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Followers", Number(savedProfile.metrics.followers).toLocaleString()],
                ["Avg. views", Number(savedProfile.metrics.avgViews).toLocaleString()],
                ["Engagement", `${savedProfile.metrics.engagementRate}%`],
                ["Rate per post", `$${Number(savedProfile.askingRateUsd).toLocaleString()}`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-secondary/70 p-3">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-1 font-semibold">{value}</p>
                </div>
              ))}
            </div>
            <div className="mt-5">
              <h4 className="text-sm font-semibold">Portfolio</h4>
              {safeExternalUrl(savedProfile.portfolio[0]?.url) ? (
                <a
                  href={safeExternalUrl(savedProfile.portfolio[0]?.url)}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-block break-all text-sm text-primary hover:underline"
                >
                  {savedProfile.portfolio[0]?.title || savedProfile.portfolio[0]?.url}
                </a>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">No portfolio link added</p>
              )}
            </div>
          </section>
        </Panel>
      ) : (
      <form className="space-y-6" onSubmit={onSubmit} noValidate>
        <Panel title="About you">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Display name"
              htmlFor="displayName"
              {...(errors.displayName?.message ? { error: errors.displayName.message } : {})}
            >
              <input
                id="displayName"
                autoComplete="name"
                className="field-input"
                {...register("displayName")}
              />
            </Field>
            <Field
              label="Location"
              htmlFor="location"
              {...(errors.location?.message ? { error: errors.location.message } : {})}
            >
              <input
                id="location"
                autoComplete="address-level2"
                placeholder="City, Country"
                className="field-input"
                {...register("location")}
              />
            </Field>
          </div>
          <div className="mt-4">
            <Field
              label="Bio"
              htmlFor="bio"
              {...(errors.bio?.message ? { error: errors.bio.message } : {})}
            >
              <textarea
                id="bio"
                rows={4}
                maxLength={1000}
                className="field-input resize-y"
                placeholder="Tell brands about your content and audience."
                {...register("bio")}
              />
            </Field>
          </div>
        </Panel>

        <Panel title="Social media">
          <div className="grid gap-4 sm:grid-cols-3">
            {(["tiktok", "instagram", "youtube"] as const).map((platform) => (
              <Field
                key={platform}
                label={
                  {
                    tiktok: "TikTok",
                    instagram: "Instagram",
                    youtube: "YouTube",
                  }[platform]
                }
                htmlFor={platform}
                {...(errors[platform]?.message ? { error: errors[platform].message } : {})}
              >
                <input
                  id={platform}
                  type="url"
                  placeholder="https://"
                  className="field-input"
                  {...register(platform)}
                />
              </Field>
            ))}
          </div>
        </Panel>

        <Panel title="Content categories & audience">
          <fieldset>
            <legend className="mb-3 text-sm font-semibold">Select your content categories</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {NICHES.map((niche) => (
                <label
                  key={niche}
                  className="flex items-center gap-2 text-sm"
                  htmlFor={`niche-${niche}`}
                >
                  <input
                    id={`niche-${niche}`}
                    type="checkbox"
                    value={niche}
                    className="accent-primary"
                    {...register("niches")}
                  />
                  {niche}
                </label>
              ))}
            </div>
            {errors.niches?.message && (
              <p className="mt-2 text-xs text-destructive" role="alert">
                {errors.niches.message}
              </p>
            )}
          </fieldset>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <Field
              label="Followers"
              htmlFor="followers"
              {...(errors.followers?.message ? { error: errors.followers.message } : {})}
            >
              <input
                id="followers"
                type="number"
                min="0"
                className="field-input"
                {...register("followers")}
              />
            </Field>
            <Field
              label="Avg. views"
              htmlFor="avgViews"
              {...(errors.avgViews?.message ? { error: errors.avgViews.message } : {})}
            >
              <input
                id="avgViews"
                type="number"
                min="0"
                className="field-input"
                {...register("avgViews")}
              />
            </Field>
            <Field
              label="Engagement %"
              htmlFor="engagementRate"
              {...(errors.engagementRate?.message ? { error: errors.engagementRate.message } : {})}
            >
              <input
                id="engagementRate"
                type="number"
                min="0"
                max="100"
                step="0.1"
                className="field-input"
                {...register("engagementRate")}
              />
            </Field>
          </div>
        </Panel>

        <Panel title="Portfolio & rate">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Portfolio link"
              htmlFor="portfolioUrl"
              {...(errors.portfolioUrl?.message ? { error: errors.portfolioUrl.message } : {})}
            >
              <input
                id="portfolioUrl"
                type="url"
                className="field-input"
                {...register("portfolioUrl")}
              />
            </Field>
            <Field
              label="Asking rate (USD per post)"
              htmlFor="askingRateUsd"
              {...(errors.askingRateUsd?.message ? { error: errors.askingRateUsd.message } : {})}
            >
              <input
                id="askingRateUsd"
                type="number"
                min="0"
                className="field-input"
                {...register("askingRateUsd")}
              />
            </Field>
          </div>
        </Panel>

        <div className="flex flex-wrap gap-3">
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? "Saving changes..." : "Save Changes"}
          </button>
          <button
            type="button"
            className="btn btn-outline"
            disabled={isSubmitting}
            onClick={() => {
              reset(getProfileFormValues(savedProfile));
              setIsEditing(false);
              setMessage("");
            }}
          >
            Cancel
          </button>
        </div>
      </form>
      )}
    </DashboardShell>
  );
}

function getProfileFormValues(profile: ReturnType<typeof Route.useLoaderData>): Input {
  return {
    displayName: profile.displayName,
    bio: profile.bio,
    location: profile.location,
    tiktok: profile.socials.tiktok,
    instagram: profile.socials.instagram,
    youtube: profile.socials.youtube,
    niches: profile.niches,
    followers: profile.metrics.followers,
    avgViews: profile.metrics.avgViews,
    engagementRate: profile.metrics.engagementRate,
    portfolioUrl: profile.portfolio[0]?.url ?? "",
    askingRateUsd: profile.askingRateUsd,
  };
}

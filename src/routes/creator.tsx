import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import type { z } from "zod";
import { DashboardShell, Panel } from "@/components/dashboard/DashboardShell";
import { CreatorProfileOverview } from "@/components/dashboard/CreatorProfileOverview";
import { FeaturedVideoCard } from "@/components/dashboard/FeaturedVideoCard";
import { ProfileCompletion } from "@/components/dashboard/ProfileCompletion";
import { Field } from "@/components/forms/Field";
import {
  COUNTRIES,
  formatCreatorLocation,
  normalizeCountry,
  parseLegacyLocation,
} from "@/lib/country-options";
import { parseFeaturedVideoUrl } from "@/lib/featured-videos";
import {
  CREATOR_AVATAR_BUCKET,
  getCreatorAvatarError,
  getCreatorAvatarExtension,
  getCreatorProfileUpdate,
  getPrivateCreatorProfileUpdate,
} from "@/lib/creator-profile";
import { supabase } from "@/lib/supabase";
import { creatorProfileSchema } from "@/lib/schemas";
import { NICHES, normalizeNiche } from "@/lib/types";
import type { Niche } from "@/lib/types";

export const Route = createFileRoute("/creator")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({
    ...(search["edit"] === true || search["edit"] === "true" ? { edit: true } : {}),
  }),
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

    const { data: privateProfile, error: privateProfileError } = await supabase
      .from("creator_private_profiles")
      .select("gender, age")
      .eq("id", user.id)
      .maybeSingle();

    if (privateProfileError) throw privateProfileError;

    const { data: applications, error: applicationsError } = await supabase
      .from("bids")
      .select("status")
      .eq("creator_id", user.id);

    if (applicationsError) throw applicationsError;

    const niches = (data?.niche ?? "")
      .split(",")
      .map((niche: string) => niche.trim())
      .map(normalizeNiche)
      .filter((niche: string): niche is Niche => NICHES.includes(niche as (typeof NICHES)[number]));
    const legacyLocation =
      data?.location_legacy ||
      (typeof user.user_metadata?.["location"] === "string" ? user.user_metadata["location"] : "");
    const parsedLocation = parseLegacyLocation(legacyLocation);
    const locationCity = data?.location_city ?? parsedLocation.city;
    const locationCountry =
      normalizeCountry(data?.location_country ?? parsedLocation.country) || "";
    const featuredVideos = Array.isArray(data?.featured_videos)
      ? data.featured_videos
          .filter((url: unknown): url is string => typeof url === "string")
          .flatMap((url: string) => {
            const video = parseFeaturedVideoUrl(url);
            return video ? [video.url] : [];
          })
          .slice(0, 3)
      : [];

    return {
      id: user.id,
      displayName: data?.display_name || user.user_metadata?.["full_name"] || "",
      avatarPath: data?.avatar_path ?? null,
      avatarUrl: data?.avatar_path
        ? supabase.storage.from(CREATOR_AVATAR_BUCKET).getPublicUrl(data.avatar_path).data.publicUrl
        : null,
      bio:
        data?.bio ||
        (typeof user.user_metadata?.["bio"] === "string" ? user.user_metadata["bio"] : ""),
      city: locationCity,
      country: locationCountry,
      location: formatCreatorLocation(locationCity, locationCountry) || legacyLocation,
      gender: privateProfile?.gender ?? "",
      age: privateProfile?.age == null ? "" : String(privateProfile.age),
      socials: {
        tiktok: data?.tiktok || "",
        instagram: data?.instagram || "",
        youtube: data?.youtube || "",
      },
      niches,
      otherNiche: data?.other_niche ?? "",
      featuredVideos,
      metrics: {
        followers: data?.followers ?? 0,
        avgViews: data?.avg_views ?? 0,
        engagementRate: Number(data?.engagement_rate ?? 0),
      },
      portfolio: data?.portfolio_url ? [{ title: "Portfolio", url: data.portfolio_url }] : [],
      askingRateUsd: Number(data?.asking_rate_usd ?? 0),
      applicationCounts: {
        pending: (applications ?? []).filter(({ status }) => status === "pending").length,
        accepted: (applications ?? []).filter(({ status }) => status === "accepted").length,
      },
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
  const { edit: editingFromUrl } = Route.useSearch();
  const navigate = useNavigate();
  const [savedProfile, setSavedProfile] = useState(profile);
  const [isEditing, setIsEditing] = useState(Boolean(editingFromUrl));
  const [message, setMessage] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState<File | null>(null);
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [nicheSearch, setNicheSearch] = useState("");
  const {
    register,
    watch,
    handleSubmit,
    reset,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Input>({
    resolver: zodResolver(creatorProfileSchema),
    mode: "onTouched",
    defaultValues: getProfileFormValues(profile),
  });
  const videoFields = useFieldArray({ control, name: "featuredVideos" });
  const values = watch();
  const selectedNiches = values.niches ?? [];
  const visibleNiches = NICHES.filter((niche) =>
    niche.toLocaleLowerCase().includes(nicheSearch.trim().toLocaleLowerCase()),
  );

  useEffect(() => {
    if (!selectedAvatar) {
      setAvatarPreview(null);
      return;
    }

    const previewUrl = URL.createObjectURL(selectedAvatar);
    setAvatarPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [selectedAvatar]);

  useEffect(() => {
    if (editingFromUrl) {
      setSelectedAvatar(null);
      setAvatarRemoved(false);
      setMessage("");
      setIsEditing(true);
    } else {
      setIsEditing(false);
    }
  }, [editingFromUrl]);

  function startEditing() {
    setSelectedAvatar(null);
    setAvatarRemoved(false);
    setMessage("");
    setIsEditing(true);
    void navigate({ to: "/creator", search: { edit: true }, replace: true });
  }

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

    let nextAvatarPath = avatarRemoved ? null : savedProfile.avatarPath;
    let uploadedAvatarPath: string | null = null;
    if (selectedAvatar) {
      const avatarPath = `${user.id}/${crypto.randomUUID()}.${getCreatorAvatarExtension(selectedAvatar)}`;
      const { error: uploadError } = await supabase.storage
        .from(CREATOR_AVATAR_BUCKET)
        .upload(avatarPath, selectedAvatar, {
          cacheControl: "31536000",
          contentType: selectedAvatar.type,
          upsert: false,
        });

      if (uploadError) {
        setMessage(`Could not upload profile picture: ${uploadError.message}`);
        return;
      }

      uploadedAvatarPath = avatarPath;
      nextAvatarPath = avatarPath;
    }

    const { error: privateProfileError } = await supabase
      .from("creator_private_profiles")
      .upsert(getPrivateCreatorProfileUpdate(user.id, values), { onConflict: "id" });

    if (privateProfileError) {
      if (uploadedAvatarPath) {
        await supabase.storage.from(CREATOR_AVATAR_BUCKET).remove([uploadedAvatarPath]);
      }
      setMessage(`Could not save your private details: ${privateProfileError.message}`);
      return;
    }

    const { error: profileError } = await supabase
      .from("creator_profiles")
      .upsert(getCreatorProfileUpdate(user.id, values, nextAvatarPath), { onConflict: "id" });

    if (profileError) {
      if (uploadedAvatarPath) {
        await supabase.storage.from(CREATOR_AVATAR_BUCKET).remove([uploadedAvatarPath]);
      }
      setMessage(`Could not save profile: ${profileError.message}`);
      return;
    }

    const avatarUrl = nextAvatarPath
      ? supabase.storage.from(CREATOR_AVATAR_BUCKET).getPublicUrl(nextAvatarPath).data.publicUrl
      : null;
    setSavedProfile({
      ...savedProfile,
      displayName: values.displayName.trim(),
      avatarPath: nextAvatarPath,
      avatarUrl,
      bio: values.bio.trim(),
      city: values.city.trim(),
      country: normalizeCountry(values.country) || "",
      location:
        formatCreatorLocation(values.city, normalizeCountry(values.country) || "") ||
        values.city.trim(),
      gender: values.gender,
      age: values.age === "" ? "" : String(values.age),
      socials: {
        tiktok: values.tiktok,
        instagram: values.instagram,
        youtube: values.youtube,
      },
      niches: values.niches.map(normalizeNiche) as Niche[],
      otherNiche: values.niches.includes("Other") ? values.otherNiche.trim() : "",
      metrics: {
        followers: Number(values.followers),
        avgViews: Number(values.avgViews),
        engagementRate: Number(values.engagementRate),
      },
      portfolio: values.portfolioUrl ? [{ title: "Portfolio", url: values.portfolioUrl }] : [],
      featuredVideos: values.featuredVideos.flatMap(({ url }) => {
        const video = parseFeaturedVideoUrl(url);
        return video ? [video.url] : [];
      }),
      askingRateUsd: Number(values.askingRateUsd),
    });

    let cleanupMessage = "";
    if (savedProfile.avatarPath && savedProfile.avatarPath !== nextAvatarPath) {
      const { error: removeError } = await supabase.storage
        .from(CREATOR_AVATAR_BUCKET)
        .remove([savedProfile.avatarPath]);
      if (removeError) {
        cleanupMessage = `Your profile was saved, but the previous picture could not be removed: ${removeError.message}`;
      }
    }

    setSelectedAvatar(null);
    setAvatarRemoved(false);

    const { error: metadataError } = await supabase.auth.updateUser({
      data: {
        bio: values.bio.trim(),
        location:
          formatCreatorLocation(values.city, normalizeCountry(values.country) || "") ||
          values.city.trim(),
      },
    });

    if (metadataError) {
      setMessage(
        `Your profile was saved, but your bio and location could not be saved: ${metadataError.message}`,
      );
      return;
    }

    reset(values);
    setIsEditing(false);
    void navigate({ to: "/creator", search: { edit: false }, replace: true });
    setMessage(cleanupMessage || "Creator profile saved successfully.");
  });

  const checks = [
    values.displayName,
    values.bio.trim(),
    values.city.trim() || values.country.trim(),
    values.tiktok || values.instagram || values.youtube,
    values.niches.length > 0,
    Number(values.followers) > 0,
    values.portfolioUrl,
    Number(values.askingRateUsd) > 0,
  ];
  const completion = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  const avatarImageUrl = avatarRemoved ? null : avatarPreview || savedProfile.avatarUrl;

  return (
    <DashboardShell
      title="Creator dashboard"
      hideTitle
      creatorNav
      items={[
        { to: "/creator", label: "Profile" },
        { to: "/creator/applications", label: "My Applications" },
        { to: "/campaigns", label: "Browse campaigns" },
        { to: "/messages", label: "Messages" },
      ]}
    >
      {message && (
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
          {message}
        </p>
      )}

      {!isEditing ? (
        <>
          <CreatorProfileOverview
            profile={savedProfile}
            pendingApplications={savedProfile.applicationCounts.pending}
            acceptedApplications={savedProfile.applicationCounts.accepted}
          />
          <ProfileCompletion
            completion={completion}
            isEditing={isEditing}
            onCompleteProfile={startEditing}
          />
        </>
      ) : (
        <form className="space-y-6" onSubmit={onSubmit} noValidate>
          <ProfileCompletion
            completion={completion}
            isEditing={isEditing}
            onCompleteProfile={startEditing}
          />
          <Panel title="Profile picture">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              {avatarImageUrl ? (
                <img
                  src={avatarImageUrl}
                  alt=""
                  className="h-20 w-20 shrink-0 rounded-2xl object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-accent text-2xl font-bold text-accent-foreground">
                  {savedProfile.displayName.trim().charAt(0).toUpperCase() || "C"}
                </div>
              )}
              <div className="space-y-3">
                <div className="flex flex-wrap gap-3">
                  <input
                    id="avatarUpload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="peer sr-only"
                    aria-describedby="avatarHelp"
                    onChange={(event) => {
                      const input = event.currentTarget;
                      const file = input.files?.[0];
                      if (!file) return;
                      input.value = "";
                      const error = getCreatorAvatarError(file);
                      if (error) {
                        setMessage(error);
                        return;
                      }
                      setMessage("");
                      setSelectedAvatar(file);
                      setAvatarRemoved(false);
                    }}
                  />
                  <label
                    htmlFor="avatarUpload"
                    className="btn btn-outline cursor-pointer py-2 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring"
                  >
                    {selectedAvatar ? "Replace picture" : "Upload picture"}
                  </label>
                  {(selectedAvatar || savedProfile.avatarPath) && (
                    <button
                      type="button"
                      className="btn btn-outline py-2"
                      onClick={() => {
                        setSelectedAvatar(null);
                        setAvatarRemoved(true);
                      }}
                    >
                      Remove picture
                    </button>
                  )}
                </div>
                <p id="avatarHelp" className="text-sm text-muted-foreground">
                  JPG, PNG, or WebP. Maximum file size 5 MB.
                </p>
              </div>
            </div>
          </Panel>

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
                label="Country"
                htmlFor="country"
                {...(errors.country?.message ? { error: errors.country.message } : {})}
              >
                <input
                  id="country"
                  list="creator-country-options"
                  autoComplete="country-name"
                  placeholder="Search countries..."
                  className="field-input"
                  {...register("country")}
                />
                <datalist id="creator-country-options">
                  {COUNTRIES.map((country) => (
                    <option key={country} value={country} />
                  ))}
                </datalist>
              </Field>
              <Field label="City (optional)" htmlFor="city">
                <input
                  id="city"
                  autoComplete="address-level2"
                  placeholder="Enter your city"
                  className="field-input"
                  {...register("city")}
                />
              </Field>
              <Field label="Gender (optional)" htmlFor="gender">
                <select id="gender" className="field-input" {...register("gender")}>
                  <option value="">Select an option</option>
                  <option value="woman">Female</option>
                  <option value="man">Male</option>
                  <option value="non_binary">Non-binary</option>
                  <option value="genderqueer">Genderqueer</option>
                  <option value="another_identity">Another gender identity</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </Field>
              <Field
                label="Age (optional)"
                htmlFor="age"
                {...(errors.age?.message ? { error: errors.age.message } : {})}
              >
                <input
                  id="age"
                  type="number"
                  min="13"
                  max="120"
                  step="1"
                  className="field-input"
                  aria-describedby="privateDetailsHelp"
                  {...register("age")}
                />
              </Field>
            </div>
            <p id="privateDetailsHelp" className="mt-2 text-xs text-muted-foreground">
              Gender and age are private and visible only to you.
            </p>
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
              <input
                type="search"
                aria-label="Search content categories"
                placeholder="Search categories..."
                value={nicheSearch}
                onChange={(event) => setNicheSearch(event.target.value)}
                className="field-input mb-3"
              />
              <div className="grid max-h-72 gap-2 overflow-y-auto rounded-xl border p-3 sm:grid-cols-2 lg:grid-cols-3">
                {visibleNiches.map((niche) => (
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
                      checked={selectedNiches.includes(niche)}
                      onChange={(event) => {
                        const nextNiches = event.target.checked
                          ? [...selectedNiches, niche]
                          : selectedNiches.filter((selected) => selected !== niche);
                        setValue("niches", nextNiches, { shouldDirty: true, shouldValidate: true });
                      }}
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
              {selectedNiches.includes("Other") && (
                <div className="mt-4">
                  <Field
                    label="Specify your content category"
                    htmlFor="otherNiche"
                    {...(errors.otherNiche?.message ? { error: errors.otherNiche.message } : {})}
                  >
                    <input
                      id="otherNiche"
                      maxLength={80}
                      className="field-input"
                      placeholder="Describe your niche"
                      {...register("otherNiche")}
                    />
                  </Field>
                </div>
              )}
            </fieldset>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <Field
                label="Total Followers"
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
                {...(errors.engagementRate?.message
                  ? { error: errors.engagementRate.message }
                  : {})}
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

          <Panel title="Featured work">
            <div className="space-y-4">
              {videoFields.fields.map((field, index) => (
                <div
                  key={field.id}
                  className="flex flex-col gap-2 rounded-xl border p-3 sm:flex-row"
                >
                  <div className="min-w-0 flex-1">
                    <Field
                      label={`Video ${index + 1} URL`}
                      htmlFor={`featuredVideos.${index}.url`}
                      {...(errors.featuredVideos?.[index]?.url?.message
                        ? { error: errors.featuredVideos[index]?.url?.message }
                        : {})}
                    >
                      <input
                        id={`featuredVideos.${index}.url`}
                        type="url"
                        placeholder="https://"
                        className="field-input"
                        {...register(`featuredVideos.${index}.url`)}
                      />
                    </Field>
                  </div>
                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      className="btn btn-outline py-2"
                      aria-label={`Move video ${index + 1} up`}
                      disabled={index === 0}
                      onClick={() => videoFields.move(index, index - 1)}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline py-2"
                      aria-label={`Move video ${index + 1} down`}
                      disabled={index === videoFields.fields.length - 1}
                      onClick={() => videoFields.move(index, index + 1)}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline py-2"
                      onClick={() => videoFields.remove(index)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
              {videoFields.fields.length < 3 && (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => videoFields.append({ url: "" })}
                >
                  Add featured video
                </button>
              )}
              <p className="text-sm text-muted-foreground">
                Add TikTok videos, Instagram Reels or video posts, YouTube videos, or Shorts. Links
                display in this order on your profile.
              </p>
              {videoFields.fields.some((_, index) => {
                const url = values.featuredVideos[index]?.url;
                return Boolean(url && parseFeaturedVideoUrl(url));
              }) && (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {values.featuredVideos.flatMap(({ url }, index) => {
                    const video = parseFeaturedVideoUrl(url);
                    return video ? (
                      <FeaturedVideoCard key={`${video.url}-${index}`} url={video.url} />
                    ) : (
                      []
                    );
                  })}
                </div>
              )}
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
                setSelectedAvatar(null);
                setAvatarRemoved(false);
                setIsEditing(false);
                void navigate({ to: "/creator", search: { edit: false }, replace: true });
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
    city: profile.city,
    country: profile.country,
    gender: profile.gender,
    age: profile.age,
    tiktok: profile.socials.tiktok,
    instagram: profile.socials.instagram,
    youtube: profile.socials.youtube,
    niches: profile.niches,
    otherNiche: profile.otherNiche,
    featuredVideos: profile.featuredVideos.map((url: string) => ({ url })),
    followers: profile.metrics.followers,
    avgViews: profile.metrics.avgViews,
    engagementRate: profile.metrics.engagementRate,
    portfolioUrl: profile.portfolio[0]?.url ?? "",
    askingRateUsd: profile.askingRateUsd,
  };
}

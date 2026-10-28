import { createFileRoute, redirect } from "@tanstack/react-router";
import { SavedCreatorsManager } from "@/components/creators/SavedCreatorsManager";
import { BRAND_DASHBOARD_ITEMS, DashboardShell } from "@/components/dashboard/DashboardShell";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/brand/saved")({
  ssr: false,
  loader: async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) throw redirect({ to: "/login" });
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (profile?.role !== "brand") throw redirect({ to: "/login" });
  },
  component: () => (
    <DashboardShell title="Saved Creators" items={BRAND_DASHBOARD_ITEMS}>
      <SavedCreatorsManager />
    </DashboardShell>
  ),
});

import { createFileRoute, redirect } from "@tanstack/react-router";
import { ExternalCreatorImport } from "@/components/creators/ExternalCreatorImport";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/admin/creator-import")({
  ssr: false,
  loader: async () => {
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) throw redirect({ to: "/login" });
    // Administrator membership is verified again inside the component and,
    // authoritatively, inside the SECURITY DEFINER import RPC itself.
  },
  component: ExternalCreatorImport,
});

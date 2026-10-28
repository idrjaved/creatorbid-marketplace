import { getFreshness, getProfileKind, METRICS_ORIGIN_LABELS } from "@/lib/discovery";
import type { MetricsOrigin } from "@/lib/discovery";

const tones = {
  demo: "bg-amber-100 text-amber-900",
  registered: "bg-emerald-100 text-emerald-900",
  discovered: "bg-slate-100 text-slate-800",
} as const;

export function ProfileKindBadge(props: {
  is_demo: boolean;
  source_type: string;
  claim_status: string;
}) {
  const kind = getProfileKind(props);
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[kind.tone]}`}>
      {kind.label}
    </span>
  );
}

export function MetricsProvenance({
  origin,
  updatedAt,
}: {
  origin: MetricsOrigin | null;
  updatedAt: string | null;
}) {
  const freshness = getFreshness(updatedAt);
  return (
    <span className="text-xs text-muted-foreground">
      {origin ? METRICS_ORIGIN_LABELS[origin] : "Source unknown"} · {freshness.label}
      {freshness.stale ? " (may be outdated)" : ""}
    </span>
  );
}

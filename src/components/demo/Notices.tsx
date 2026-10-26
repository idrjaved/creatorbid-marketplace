import { FlaskConical, PlugZap } from "lucide-react";
import type { ReactNode } from "react";

export function DemoBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-highlight px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-foreground">
      Demo
    </span>
  );
}

export function DemoBanner({ children }: { children?: ReactNode }) {
  return (
    <div role="note" className="flex items-start gap-3 rounded-lg border border-highlight/60 bg-highlight/10 px-4 py-3 text-sm">
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{children ?? "Preview: sample data. Everything shown here is demo content, not real campaigns, creators or bids."}</p>
    </div>
  );
}

export function NotConnectedNotice({ action = "Saving" }: { action?: string }) {
  return (
    <div role="note" className="flex items-start gap-3 rounded-lg border bg-muted px-4 py-3 text-sm text-muted-foreground">
      <PlugZap className="mt-0.5 h-4 w-4 shrink-0" />
      <p>{action} will be enabled once accounts and storage are connected. Nothing you enter here is stored.</p>
    </div>
  );
}

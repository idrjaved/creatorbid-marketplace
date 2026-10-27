import { Panel } from "./DashboardShell";

export function ProfileCompletion({
  completion,
  isEditing,
  onCompleteProfile,
}: {
  completion: number;
  isEditing: boolean;
  onCompleteProfile: () => void;
}) {
  if (completion >= 100) return null;

  return (
    <Panel
      title="Profile completion"
      action={
        !isEditing ? (
          <button type="button" className="btn btn-primary py-2" onClick={onCompleteProfile}>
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
  );
}

export function SaveCampaignButton({
  campaignTitle,
  isSaved,
  isSaving,
  onToggle,
}: {
  campaignTitle: string;
  isSaved: boolean;
  isSaving: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`${isSaved ? "Saved" : "Save"} ${campaignTitle}`}
      aria-pressed={isSaved}
      disabled={isSaving}
      onClick={onToggle}
      className="btn btn-outline"
    >
      {isSaving ? "Saving..." : isSaved ? "Saved" : "Save"}
    </button>
  );
}

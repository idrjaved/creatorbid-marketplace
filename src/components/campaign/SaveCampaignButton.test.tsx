import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SaveCampaignButton } from "./SaveCampaignButton";

describe("SaveCampaignButton", () => {
  it("saves and unsaves a campaign with an accessible state", () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <SaveCampaignButton
        campaignTitle="Spring launch"
        isSaved={false}
        isSaving={false}
        onToggle={onToggle}
      />,
    );

    const saveButton = screen.getByRole("button", { name: "Save Spring launch" });
    expect(saveButton).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(saveButton);
    expect(onToggle).toHaveBeenCalledOnce();

    rerender(
      <SaveCampaignButton
        campaignTitle="Spring launch"
        isSaved
        isSaving={false}
        onToggle={onToggle}
      />,
    );

    expect(screen.getByRole("button", { name: "Unsave Spring launch" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("disables the button while a save is in progress", () => {
    render(
      <SaveCampaignButton
        campaignTitle="Spring launch"
        isSaved={false}
        isSaving
        onToggle={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Save Spring launch" })).toBeDisabled();
    expect(screen.getByText("Saving...")).toBeInTheDocument();
  });
});

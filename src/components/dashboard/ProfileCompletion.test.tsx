import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProfileCompletion } from "./ProfileCompletion";

vi.mock("./UnreadMessagesBadge", () => ({ UnreadMessagesBadge: () => null }));

describe("ProfileCompletion", () => {
  it("hides the entire section when the profile is complete", () => {
    render(<ProfileCompletion completion={100} isEditing={false} onCompleteProfile={vi.fn()} />);

    expect(screen.queryByText("Profile completion")).not.toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("offers a completion action for an incomplete profile", () => {
    const onCompleteProfile = vi.fn();
    render(
      <ProfileCompletion completion={75} isEditing={false} onCompleteProfile={onCompleteProfile} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Complete Profile" }));
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "75");
    expect(onCompleteProfile).toHaveBeenCalledOnce();
  });
});

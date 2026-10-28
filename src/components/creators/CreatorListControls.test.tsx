import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CreatorListControls } from "./CreatorListControls";
import type { CreatorLists } from "@/hooks/use-creator-lists";

function makeLists(overrides: Partial<CreatorLists> = {}): CreatorLists {
  return {
    loading: false,
    error: "",
    actionError: "",
    pending: null,
    shortlists: [{ id: "l1", name: "Summer" }],
    members: [],
    savedIds: [],
    isSaved: () => false,
    isInShortlist: () => false,
    reload: vi.fn(),
    toggleSave: vi.fn(),
    toggleShortlist: vi.fn(),
    createList: vi.fn().mockResolvedValue(null),
    renameList: vi.fn(),
    deleteList: vi.fn(),
    ...overrides,
  } as unknown as CreatorLists;
}

describe("CreatorListControls", () => {
  it("toggles save and shows the saved state", () => {
    const lists = makeLists();
    const { rerender } = render(
      <CreatorListControls creatorId="c1" creatorName="Ava" lists={lists} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Save Ava" }));
    expect(lists.toggleSave).toHaveBeenCalledWith("c1");
    rerender(
      <CreatorListControls
        creatorId="c1"
        creatorName="Ava"
        lists={makeLists({ isSaved: () => true })}
      />,
    );
    expect(screen.getByRole("button", { name: "Unsave Ava" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("adds a creator to a shortlist and creates a new one", () => {
    const lists = makeLists();
    render(<CreatorListControls creatorId="c1" creatorName="Ava" lists={lists} />);
    fireEvent.click(screen.getByRole("button", { name: "Shortlists for Ava" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Summer" }));
    expect(lists.toggleShortlist).toHaveBeenCalledWith("l1", "c1");
    fireEvent.change(screen.getByLabelText("New shortlist name"), { target: { value: "Fall" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(lists.createList).toHaveBeenCalledWith("Fall", "c1");
  });

  it("shows loading and error states", () => {
    const { rerender } = render(
      <CreatorListControls creatorId="c1" creatorName="Ava" lists={makeLists({ loading: true })} />,
    );
    expect(screen.getByText("Loading lists...")).toBeInTheDocument();
    rerender(
      <CreatorListControls creatorId="c1" creatorName="Ava" lists={makeLists({ error: "Boom" })} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Boom");
  });
});

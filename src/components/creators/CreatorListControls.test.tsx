import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    toggleShortlist: vi.fn().mockResolvedValue(true),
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

  const openMenu = () =>
    fireEvent.click(screen.getByRole("button", { name: "Shortlists for Ava" }));
  const menuOpen = () => screen.queryByLabelText("New shortlist name") !== null;

  it("closes and resets after creating a shortlist", async () => {
    render(<CreatorListControls creatorId="c1" creatorName="Ava" lists={makeLists()} />);
    openMenu();
    fireEvent.change(screen.getByLabelText("New shortlist name"), { target: { value: "Fall" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(menuOpen()).toBe(false));
    openMenu();
    expect(screen.getByLabelText("New shortlist name")).toHaveValue("");
  });

  it("stays open with an error when creating fails", async () => {
    const createList = vi.fn().mockResolvedValue("Could not create the shortlist.");
    render(
      <CreatorListControls creatorId="c1" creatorName="Ava" lists={makeLists({ createList })} />,
    );
    openMenu();
    fireEvent.change(screen.getByLabelText("New shortlist name"), { target: { value: "Fall" } });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not create");
    expect(menuOpen()).toBe(true);
  });

  it("closes after toggling a shortlist and stays open on failure", async () => {
    const { unmount } = render(
      <CreatorListControls creatorId="c1" creatorName="Ava" lists={makeLists()} />,
    );
    openMenu();
    fireEvent.click(screen.getByRole("checkbox", { name: "Summer" }));
    await waitFor(() => expect(menuOpen()).toBe(false));
    unmount();
    const toggleShortlist = vi.fn().mockResolvedValue(false);
    render(
      <CreatorListControls
        creatorId="c1"
        creatorName="Ava"
        lists={makeLists({ toggleShortlist })}
      />,
    );
    openMenu();
    fireEvent.click(screen.getByRole("checkbox", { name: "Summer" }));
    await waitFor(() => expect(toggleShortlist).toHaveBeenCalled());
    expect(menuOpen()).toBe(true);
  });

  it("closes on Escape and outside click", () => {
    render(<CreatorListControls creatorId="c1" creatorName="Ava" lists={makeLists()} />);
    openMenu();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(menuOpen()).toBe(false);
    openMenu();
    fireEvent.mouseDown(document.body);
    expect(menuOpen()).toBe(false);
  });
});

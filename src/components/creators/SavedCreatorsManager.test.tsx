import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { SavedCreatorsManager } from "./SavedCreatorsManager";

const hook = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}));
vi.mock("@/components/dashboard/DashboardShell", () => ({
  Panel: ({ title, children }: { title: string; children: ReactNode }) => (
    <section aria-label={title}>{children}</section>
  ),
}));
vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: vi.fn().mockResolvedValue({
      data: [{ id: "c1", display_name: "Ava", followers: 1200 }],
      error: null,
    }),
  },
}));
vi.mock("@/hooks/use-creator-lists", () => ({ useCreatorLists: () => hook.value }));

function lists(overrides: Record<string, unknown> = {}) {
  return {
    loading: false,
    error: "",
    actionError: "",
    pending: null,
    savedIds: [],
    shortlists: [],
    members: [],
    reload: vi.fn(),
    toggleSave: vi.fn(),
    toggleShortlist: vi.fn(),
    createList: vi.fn().mockResolvedValue(null),
    renameList: vi.fn().mockResolvedValue(null),
    deleteList: vi.fn(),
    ...overrides,
  };
}

describe("SavedCreatorsManager", () => {
  it("shows loading, error and empty states", () => {
    hook.value = lists({ loading: true });
    const { rerender } = render(<SavedCreatorsManager />);
    expect(screen.getByText("Loading saved creators...")).toBeInTheDocument();

    hook.value = lists({ error: "Could not load your saved creators." });
    rerender(<SavedCreatorsManager />);
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load");

    hook.value = lists();
    rerender(<SavedCreatorsManager />);
    expect(screen.getByText(/haven't saved any creators/)).toBeInTheDocument();
    expect(screen.getByText(/No shortlists yet/)).toBeInTheDocument();
  });

  it("creates, renames and deletes shortlists", async () => {
    const value = lists({
      shortlists: [{ id: "l1", name: "Summer" }],
      members: [{ shortlist_id: "l1", creator_id: "c1" }],
      savedIds: ["c1"],
    });
    hook.value = value;
    render(<SavedCreatorsManager />);

    fireEvent.change(screen.getByLabelText("New shortlist name"), { target: { value: "Fall" } });
    fireEvent.click(screen.getByRole("button", { name: "Create shortlist" }));
    expect(value.createList).toHaveBeenCalledWith("Fall");

    expect(await screen.findAllByText("Ava")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Remove Ava" }));
    expect(value.toggleShortlist).toHaveBeenCalledWith("l1", "c1");

    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    fireEvent.change(screen.getByLabelText("Rename Summer"), { target: { value: "Winter" } });
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    expect(value.renameList).toHaveBeenCalledWith("l1", "Winter");

    fireEvent.click(await screen.findByRole("button", { name: "Delete Summer" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
    expect(value.deleteList).toHaveBeenCalledWith("l1");
  });
});

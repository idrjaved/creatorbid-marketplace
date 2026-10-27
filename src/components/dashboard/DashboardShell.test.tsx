import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { DashboardShell } from "./DashboardShell";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, className }: { children: ReactNode; to: string; className: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

vi.mock("./UnreadMessagesBadge", () => ({ UnreadMessagesBadge: () => null }));

describe("DashboardShell navigation", () => {
  it("renders labeled, keyboard-focusable navigation links", () => {
    render(
      <DashboardShell
        title="Creator dashboard"
        items={[
          { to: "/creator", label: "Profile" },
          { to: "/creator/applications", label: "My Applications" },
        ]}
      >
        <p>Profile content</p>
      </DashboardShell>,
    );

    const navigation = screen.getByRole("navigation", { name: "Dashboard navigation" });
    const profileLink = screen.getByRole("link", { name: "Profile" });

    expect(navigation).toHaveClass("bg-slate-950");
    expect(profileLink).toHaveAttribute("href", "/creator");
    expect(profileLink).toHaveClass("focus-visible:ring-2");
    expect(navigation.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});

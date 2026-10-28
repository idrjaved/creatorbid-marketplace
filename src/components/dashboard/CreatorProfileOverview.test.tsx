import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { CreatorProfileOverview } from "./CreatorProfileOverview";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, className }: { children: ReactNode; to: string; className?: string }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

vi.mock("./UnreadMessagesBadge", () => ({ UnreadMessagesBadge: () => null }));

const profile = {
  displayName: "Taylor Creator",
  avatarUrl: null,
  bio: "Food and travel creator.",
  location: "London",
  niches: ["Food" as const],
  otherNiche: "",
  socials: {
    tiktok: "javascript:alert(1)",
    instagram: "https://instagram.com/taylor",
    youtube: "",
  },
  metrics: { followers: 1200, avgViews: 900, engagementRate: 4.5 },
  portfolio: [{ title: "Portfolio", url: "https://example.com/work" }],
  featuredVideos: [],
  askingRateUsd: 100,
};

describe("CreatorProfileOverview", () => {
  it("shows identity, links, live metrics and application counts in the intended order", () => {
    const { container } = render(
      <CreatorProfileOverview profile={profile} pendingApplications={2} acceptedApplications={1} />,
    );

    expect(screen.getByText("Taylor Creator")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "My Profile" })).not.toBeInTheDocument();
    expect(screen.getByText("Total Followers")).toBeInTheDocument();
    expect(screen.getByText("1,200")).toBeInTheDocument();
    expect(screen.getByText("Average Views")).toBeInTheDocument();
    expect(screen.getByText("900")).toBeInTheDocument();
    expect(screen.getByText("Engagement Rate")).toBeInTheDocument();
    expect(screen.getByText("4.5%")).toBeInTheDocument();
    expect(screen.getByText("Rate Per Post")).toBeInTheDocument();
    expect(screen.getByText("$100")).toBeInTheDocument();
    expect(screen.getByText("2", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("1", { selector: "span" })).toBeInTheDocument();

    expect(screen.queryByRole("link", { name: /TikTok/ })).not.toBeInTheDocument();
    const instagramLink = screen.getByRole("link", { name: /Instagram/ });
    expect(instagramLink).toHaveAttribute("href", "https://instagram.com/taylor");
    expect(instagramLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: /Portfolio/ })).toHaveAttribute(
      "href",
      "https://example.com/work",
    );

    const identity = container.querySelector('[aria-label="Creator identity"]');
    const social = screen
      .getByRole("heading", { name: "Social profiles & portfolio" })
      .closest("section");
    const performance = screen.getByRole("heading", { name: "Performance" }).closest("section");
    const featuredWork = screen.getByRole("heading", { name: "Featured work" }).closest("section");
    const collaboration = screen
      .getByRole("heading", { name: "Collaboration overview" })
      .closest("section");

    expect(
      identity!.compareDocumentPosition(social!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      social!.compareDocumentPosition(performance!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      performance!.compareDocumentPosition(featuredWork!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      featuredWork!.compareDocumentPosition(collaboration!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByText("Your best work will shine here")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /applications/i })).toHaveLength(2);
  });

  it("shows an empty state when no social or portfolio links are saved", () => {
    render(
      <CreatorProfileOverview
        profile={{
          ...profile,
          socials: { tiktok: "", instagram: "", youtube: "" },
          portfolio: [],
        }}
        pendingApplications={0}
        acceptedApplications={0}
      />,
    );

    expect(screen.getByText(/Add your social profiles or portfolio link/)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /TikTok|Instagram|YouTube|Portfolio/ }),
    ).not.toBeInTheDocument();
  });
});

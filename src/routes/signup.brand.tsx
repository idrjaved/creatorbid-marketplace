import { createFileRoute } from "@tanstack/react-router";
import { SignupForm } from "@/components/auth/SignupForm";

export const Route = createFileRoute("/signup/brand")({
  head: () => ({
    meta: [
      { title: "Brand sign up — CreatorBid" },
      { name: "description", content: "Create a CreatorBid brand account to publish influencer campaigns." },
      { property: "og:title", content: "Brand sign up — CreatorBid" },
      { property: "og:description", content: "Publish TikTok, Instagram and YouTube campaigns and compare bids." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <SignupForm role="brand" />,
});

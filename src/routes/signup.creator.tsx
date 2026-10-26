import { createFileRoute } from "@tanstack/react-router";
import { SignupForm } from "@/components/auth/SignupForm";

export const Route = createFileRoute("/signup/creator")({
  head: () => ({
    meta: [
      { title: "Creator sign up — CreatorBid" },
      { name: "description", content: "Create a CreatorBid creator profile and bid on brand campaigns." },
      { property: "og:title", content: "Creator sign up — CreatorBid" },
      { property: "og:description", content: "Build your creator profile and bid on campaigns worldwide." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <SignupForm role="creator" />,
});

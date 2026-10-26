// DEMO DATA ONLY. Shape mirrors a future `campaigns` table.
export type Campaign = {
  id: string; brand: string; title: string; platform: "TikTok" | "Instagram" | "YouTube";
  region: string; budget: string; deliverables: string[]; bids: number;
};

export const demoCampaigns: Campaign[] = [
  { id: "d1", brand: "Northwind Coffee", title: "Morning ritual reels", platform: "Instagram", region: "Europe", budget: "$2,500", deliverables: ["2 Reels (30–60s)", "3 Stories with link"], bids: 18 },
  { id: "d2", brand: "Pulse Audio", title: "Earbuds unboxing challenge", platform: "TikTok", region: "Global", budget: "$4,000", deliverables: ["3 TikToks", "Usage rights 90 days"], bids: 42 },
  { id: "d3", brand: "Atlas Travel", title: "Hidden gems city guide", platform: "YouTube", region: "Middle East", budget: "$6,500", deliverables: ["1 dedicated video (8+ min)", "2 Shorts"], bids: 11 },
];

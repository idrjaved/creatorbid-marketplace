import { describe, expect, it } from "vitest";
import { canMessageApplication, countUnreadMessages } from "./messaging";

describe("accepted bid messaging", () => {
  it.each(["pending", "rejected", "declined", "shortlisted"])(
    "does not allow messaging for %s applications",
    (status) => {
      expect(canMessageApplication(status)).toBe(false);
    },
  );

  it("allows messaging only for accepted applications", () => {
    expect(canMessageApplication("accepted")).toBe(true);
  });

  it("counts unread messages from the other participant only", () => {
    expect(
      countUnreadMessages(
        [
          { sender_id: "creator", read_at: null },
          { sender_id: "brand", read_at: null },
          { sender_id: "creator", read_at: "2026-01-01T00:00:00Z" },
        ],
        "brand",
      ),
    ).toBe(1);
  });
});

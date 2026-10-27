import { describe, expect, it } from "vitest";
import {
  buildAttachmentPath,
  canMessageApplication,
  countUnreadMessages,
  formatFileSize,
  getReadReceipt,
  isPreviewableImage,
  validateAttachment,
} from "./messaging";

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

describe("message attachments", () => {
  const pdf = { name: "brief.pdf", type: "application/pdf", size: 1024 };

  it("accepts supported images, documents and videos", () => {
    expect(validateAttachment({ name: "a.JPG", type: "image/jpeg", size: 1000 })).toBe("");
    expect(validateAttachment({ name: "a.webp", type: "image/webp", size: 1000 })).toBe("");
    expect(validateAttachment(pdf)).toBe("");
    expect(validateAttachment({ name: "a.mov", type: "video/quicktime", size: 1000 })).toBe("");
  });

  it("rejects unsupported types and mismatched extensions", () => {
    expect(
      validateAttachment({ name: "a.exe", type: "application/x-msdownload", size: 1 }),
    ).toMatch(/Unsupported/);
    expect(validateAttachment({ name: "a.exe", type: "application/pdf", size: 1 })).toMatch(
      /Unsupported/,
    );
    expect(validateAttachment({ name: "a.gif", type: "image/gif", size: 1 })).toMatch(
      /Unsupported/,
    );
  });

  it("enforces size limits per file type", () => {
    expect(validateAttachment({ ...pdf, size: 26 * 1024 * 1024 })).toMatch(/too large/);
    expect(
      validateAttachment({ name: "a.png", type: "image/png", size: 11 * 1024 * 1024 }),
    ).toMatch(/10 MB/);
    expect(validateAttachment({ name: "a.mp4", type: "video/mp4", size: 40 * 1024 * 1024 })).toBe(
      "",
    );
    expect(validateAttachment({ ...pdf, size: 0 })).toMatch(/empty/);
  });

  it("builds conversation-scoped storage paths without user file names", () => {
    expect(buildAttachmentPath("conv", "My Brief.PDF", "uuid")).toBe("conv/uuid.pdf");
  });

  it("formats file sizes", () => {
    expect(formatFileSize(500)).toBe("500 B");
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(5 * 1024 * 1024)).toBe("5 MB");
  });

  it("previews images only", () => {
    expect(isPreviewableImage("image/png")).toBe(true);
    expect(isPreviewableImage("application/pdf")).toBe(false);
    expect(isPreviewableImage(null)).toBe(false);
  });
});

describe("read receipts", () => {
  it("shows Sent or Seen for the sender's own messages only", () => {
    expect(getReadReceipt({ sender_id: "me", read_at: null }, "me")).toBe("Sent");
    expect(getReadReceipt({ sender_id: "me", read_at: "2026-01-01T00:00:00Z" }, "me")).toBe("Seen");
    expect(getReadReceipt({ sender_id: "other", read_at: null }, "me")).toBeNull();
  });
});

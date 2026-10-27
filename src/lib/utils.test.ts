import { describe, expect, it } from "vitest";
import { safeExternalUrl } from "./utils";

describe("safeExternalUrl", () => {
  it("allows web links and rejects other schemes or malformed values", () => {
    expect(safeExternalUrl("https://creator.example/profile")).toBe(
      "https://creator.example/profile",
    );
    expect(safeExternalUrl("http://creator.example/profile")).toBe(
      "http://creator.example/profile",
    );
    expect(safeExternalUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeExternalUrl("not a url")).toBeUndefined();
  });
});

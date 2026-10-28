import { describe, expect, it } from "vitest";
import {
  COUNTRIES,
  formatCreatorLocation,
  normalizeCountry,
  parseLegacyLocation,
} from "./country-options";

describe("creator country and location options", () => {
  it("provides searchable standard country names and normalizes common legacy aliases", () => {
    expect(COUNTRIES).toContain("United Arab Emirates");
    expect(COUNTRIES).toContain("United Kingdom");
    expect(normalizeCountry("UAE")).toBe("United Arab Emirates");
    expect(normalizeCountry("Great Britain")).toBe("United Kingdom");
    expect(normalizeCountry("not a country")).toBeNull();
  });

  it("preserves and formats legacy city-country locations", () => {
    const location = parseLegacyLocation("Dubai, UAE");
    expect(location).toEqual({ city: "Dubai", country: "United Arab Emirates" });
    expect(formatCreatorLocation(location.city, location.country)).toBe(
      "Dubai, United Arab Emirates",
    );
    expect(parseLegacyLocation("Somewhere, Unknown")).toEqual({
      city: "Somewhere, Unknown",
      country: "",
    });
  });
});

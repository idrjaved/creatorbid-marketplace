import { describe, expect, it } from "vitest";
import type { CsvDataRow } from "./external-creator-csv";
import {
  buildPlatformRegistry,
  canonicalizeProfileUrl,
  describeIngestionError,
  payloadLimitError,
  validateImportRows,
} from "./external-creator-import";
import type { ImportRow } from "./external-creator-import";

const registry = buildPlatformRegistry(
  [
    { slug: "x", display_name: "X" },
    { slug: "tiktok", display_name: "TikTok" },
  ],
  [
    { platform: "x", hostname: "x.com" },
    { platform: "x", hostname: "www.x.com" },
    { platform: "x", hostname: "twitter.com" },
    { platform: "x", hostname: "www.twitter.com" },
    { platform: "tiktok", hostname: "www.tiktok.com" },
    { platform: "tiktok", hostname: "tiktok.com" },
  ],
);

let nextRecord = 2;
function row(cells: Partial<CsvDataRow["cells"]>): CsvDataRow {
  const record = nextRecord++;
  return {
    ordinal: record - 1,
    record,
    cells: {
      source_record_key: "",
      creator_name: "",
      country_code: "",
      city: "",
      niche: "",
      last_verified_on: "",
      accounts: "",
      ...cells,
    },
  };
}

function issuesFor(cells: Partial<CsvDataRow["cells"]>): string[] {
  const { issues } = validateImportRows([row(cells)], registry);
  return issues.map((issue) => `${issue.field}: ${issue.message}`);
}

describe("buildPlatformRegistry", () => {
  it("picks the shortest hostname as the canonical host", () => {
    expect(registry.get("x")?.canonicalHost).toBe("x.com");
    expect(registry.get("tiktok")?.canonicalHost).toBe("tiktok.com");
  });
});

describe("canonicalizeProfileUrl", () => {
  const x = registry.get("x")!;
  it("canonicalizes host aliases, strips tracking params and trailing slashes", () => {
    expect(
      canonicalizeProfileUrl("https://www.twitter.com/Some_Name/?utm_source=a&s=20&t=xyz", x),
    ).toEqual({
      url: "https://x.com/Some_Name",
      error: null,
    });
  });
  it.each([
    ["http://x.com/name", /https/],
    ["https://user:pw@x.com/name", /credentials/],
    ["https://x.com:8443/name", /port/],
    ["https://x.com:443/name", /port/],
    ["https://@x.com/name", /credentials/],
    ["https://x.com/name#", /fragment/],
    ["https://instagram.com/name", /registered X host/],
    ["https://x.com/name?page=2", /query parameters/],
    ["https://x.com/name#bio", /fragment/],
    ["https://x.com/", /path/],
    ["not a url", /valid URL/],
   ] as [string, RegExp][])("rejects %s", (url, pattern) => {
    expect(canonicalizeProfileUrl(url, x).error).toMatch(pattern);
  });
});

describe("validateImportRows", () => {
  it("canonicalizes a valid row: trims, uppercases country, lowercases handles, blanks become null", () => {
    const { rows, issues } = validateImportRows(
      [
        row({
          source_record_key: "  synth-1  ",
          creator_name: " Synthetic Person ",
          country_code: "us",
          last_verified_on: "2026-01-02",
          accounts: '[{"platform":"X","handle":"@Synth_Name","followers":1000}]',
        }),
      ],
      registry,
    );
    expect(issues).toEqual([]);
    expect(rows[0]).toEqual({
      source_record_key: "synth-1",
      creator_name: "Synthetic Person",
      country_code: "US",
      city: null,
      niche: null,
      last_verified_on: "2026-01-02",
      accounts: [{ platform: "x", handle: "synth_name", followers: 1000 }],
    });
  });

  it.each([
    [{ source_record_key: "" }, /source_record_key: Required/],
    [{ country_code: "ZZ" }, /not an ISO 3166-1/],
    [{ last_verified_on: "2026-02-30" }, /real YYYY-MM-DD/],
    [{ last_verified_on: "0000-01-01" }, /real YYYY-MM-DD/],
    [{ last_verified_on: "2999-01-01" }, /future/],
    [{ accounts: "not json" }, /Not valid JSON/],
    [{ accounts: '{"platform":"x"}' }, /Expected a JSON array/],
    [{ accounts: "[]" }, /1 to 20 accounts/],
    [
      {
        accounts: JSON.stringify(
          Array.from({ length: 21 }, () => ({ platform: "x", handle: "h" })),
        ),
      },
      /1 to 20 accounts/,
    ],
    [{ accounts: '[{"platform":"myspace","handle":"a"}]' }, /Unknown platform/],
    [{ accounts: '[{"platform":"x","email":"a@b.c"}]' }, /Unsupported account field/],
    [{ accounts: '[{"platform":"x","handle":"bad handle!"}]' }, /Handles may use/],
    [{ accounts: '[{"platform":"x"}]' }, /handle, platform account ID or profile URL/],
    [{ accounts: '[{"platform":"x","handle":"a","followers":10.5}]' }, /whole numbers/],
    [{ accounts: '[{"platform":"x","handle":"a","followers":-1}]' }, /nonnegative/],
    [
      { accounts: '[{"platform":"x","handle":"a","engagement_rate_percent":101}]' },
      /between 0 and 100/,
    ],
    [
      { accounts: '[{"platform":"x","handle":"a","followers":"1000"}]' },
      /finite nonnegative number/,
    ],
    [
      { accounts: '[{"platform":"x","profile_url":"https://x.com/a?page=2","handle":"a"}]' },
      /query parameters/,
    ],
   ] as [Partial<CsvDataRow["cells"]>, RegExp][])("flags %j", (cells, pattern) => {
    const issues = issuesFor({
      source_record_key: "k",
      accounts: '[{"platform":"x","handle":"ok"}]',
      ...cells,
    });
    expect(issues.join("\n")).toMatch(pattern);
  });

  it("detects in-file duplicates on record keys and account uniqueness keys", () => {
    const { issues } = validateImportRows(
      [
        row({ source_record_key: "dup", accounts: '[{"platform":"x","handle":"same"}]' }),
        row({ source_record_key: "dup", accounts: '[{"platform":"x","handle":"@SAME"}]' }),
        row({
          source_record_key: "other",
          accounts: '[{"platform":"x","profile_url":"https://twitter.com/p"}]',
        }),
        row({
          source_record_key: "other2",
          accounts: '[{"platform":"x","profile_url":"https://x.com/p/"}]',
        }),
      ],
      registry,
    );
    const text = issues.map((issue) => `${issue.field}: ${issue.message}`).join("\n");
    expect(text).toMatch(/source_record_key: Duplicates CSV record/);
    expect(text).toMatch(/handle: Duplicates CSV record/);
    expect(text).toMatch(/profile_url: Duplicates CSV record/);
  });
});

describe("payloadLimitError", () => {
  const ok: ImportRow = {
    source_record_key: "k",
    creator_name: null,
    country_code: null,
    city: null,
    niche: null,
    last_verified_on: null,
    accounts: [{ platform: "x", handle: "h" }],
  };
  it("enforces the 1-500 row and 2 MiB JSON limits", () => {
    expect(payloadLimitError([])).toMatch(/Nothing to import/);
    expect(payloadLimitError([ok])).toBeNull();
    expect(payloadLimitError(Array.from({ length: 501 }, () => ok))).toMatch(/500 creator rows/);
    const huge = { ...ok, creator_name: "x".repeat(3 * 1024 * 1024) };
    expect(payloadLimitError([huge])).toMatch(/2 MiB/);
  });
});

describe("describeIngestionError", () => {
  it("maps authorization, missing-migration and structural errors", () => {
    expect(describeIngestionError({ code: "42501" }, "f")).toMatch(/not provisioned/);
    expect(describeIngestionError({ code: "42P01" }, "f")).toMatch(
      /migration has not been applied/,
    );
    expect(describeIngestionError({ code: "22023" }, "f")).toMatch(/structural checks/);
    expect(describeIngestionError({ code: "XX000" }, "fallback")).toBe("fallback");
  });
});

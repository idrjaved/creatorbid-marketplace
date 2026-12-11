import { describe, expect, it } from "vitest";
import type { ImportRow, ImportRowResult } from "./external-creator-import";
import {
  buildErrorReportCsv,
  hasCompleteBatchResults,
  describeRowError,
  escapeSpreadsheetCell,
  summarizeOutcomes,
} from "./external-creator-report";

const submitted: ImportRow[] = [
  {
    source_record_key: "ok-key",
    creator_name: null,
    country_code: null,
    city: null,
    niche: null,
    last_verified_on: null,
    accounts: [{ platform: "x", handle: "a" }],
  },
  {
    source_record_key: "=cmd(),withcomma",
    creator_name: null,
    country_code: null,
    city: null,
    niche: null,
    last_verified_on: null,
    accounts: [{ platform: "x", handle: "b" }],
  },
];

const results: ImportRowResult[] = [
  { row_number: 1, outcome: "inserted", error_code: null, error_field: null },
  {
    row_number: 2,
    outcome: "duplicate",
    error_code: "23505",
    error_field: "external_creator_accounts_handle_key",
  },
];

describe("hasCompleteBatchResults", () => {
  it("rejects missing, repeated or out-of-order row outcomes", () => {
    expect(hasCompleteBatchResults(results, 2)).toBe(true);
    expect(hasCompleteBatchResults([], 2)).toBe(false);
    expect(hasCompleteBatchResults(results.slice(0, 1), 2)).toBe(false);
    expect(hasCompleteBatchResults([results[0]!, results[0]!], 2)).toBe(false);
    expect(hasCompleteBatchResults([...results].reverse(), 2)).toBe(false);
  });
});

describe("summarizeOutcomes", () => {
  it("counts each outcome", () => {
    expect(summarizeOutcomes(results)).toEqual({ inserted: 1, duplicate: 1, invalid: 0 });
  });
});

describe("describeRowError", () => {
  it("prefers constraint-specific messages, then SQLSTATE, then a generic fallback", () => {
    expect(describeRowError("23505", "external_creator_accounts_handle_key")).toMatch(
      /platform handle already exists/,
    );
    expect(describeRowError("22023", null)).toMatch(/structure was rejected/);
    expect(describeRowError("23514", "some_check")).toMatch(/validity check.*some_check/);
    expect(describeRowError("55000", null)).toMatch(/SQLSTATE 55000/);
    expect(describeRowError(null, null)).toBe("");
  });
});

describe("escapeSpreadsheetCell", () => {
  it("prefixes formula-triggering cells and leaves safe cells unchanged", () => {
    for (const dangerous of ["=1+1", "+SUM(A1)", "-2", "@cmd", "\tx", "\rx", "  =1", "\n=1"]) {
      expect(escapeSpreadsheetCell(dangerous)).toBe(`'${dangerous}`);
    }
    expect(escapeSpreadsheetCell("plain")).toBe("plain");
  });
});

describe("buildErrorReportCsv", () => {
  it("exports only non-inserted rows with CSV record numbers, quoting and formula escaping", () => {
    const csv = buildErrorReportCsv(results, submitted);
    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("csv_record,source_record_key,outcome,error_code,error_field,message");
    expect(lines).toHaveLength(3); // header + one error row + trailing newline
    // Data row 2 is CSV record 3; the key is formula-escaped then RFC-quoted.
    expect(lines[1]).toContain('3,"\'=cmd(),withcomma",duplicate,23505');
    expect(csv).not.toContain("ok-key");
  });
});

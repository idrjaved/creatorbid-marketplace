// Phase 3 Task 2: import result mapping and the downloadable error report.
// Results come from external_creator_import_rows (SQLSTATE + constraint name
// only); raw PostgreSQL messages are never stored or shown. Report cells are
// escaped against spreadsheet formula injection before export.
import type { ImportRow, ImportRowResult } from "@/lib/external-creator-import";

export type OutcomeSummary = { inserted: number; duplicate: number; invalid: number };

/** Refuse to display success or export an incomplete/mismatched batch. */
export function hasCompleteBatchResults(results: ImportRowResult[], expected: number): boolean {
  return expected > 0 && results.length === expected && results.every((row, index) =>
    row.row_number === index + 1 &&
    (row.outcome === "inserted" || row.outcome === "duplicate" || row.outcome === "invalid"),
  );
}

export function summarizeOutcomes(results: ImportRowResult[]): OutcomeSummary {
  const summary: OutcomeSummary = { inserted: 0, duplicate: 0, invalid: 0 };
  for (const row of results) summary[row.outcome] += 1;
  return summary;
}

const CONSTRAINT_MESSAGES: Record<string, string> = {
  external_creators_source_id_source_record_key_key:
    "This source record key was already imported for this source.",
  external_creator_accounts_handle_key: "An account with this platform handle already exists.",
  external_creator_accounts_platform_id_key:
    "An account with this platform account ID already exists.",
  external_creator_accounts_url_key: "An account with this profile URL already exists.",
};

const SQLSTATE_MESSAGES: Record<string, string> = {
  "23505": "Duplicate of an existing record.",
  "23514": "A value failed a database validity check.",
  "23502": "A required value was missing.",
  "23503": "Unknown platform or unregistered profile host.",
  "22023": "The row structure was rejected (unsupported fields or shapes).",
  "22007": "Invalid date value.",
  "22008": "Date value out of range.",
  "22003": "Numeric value out of range.",
  "22P02": "A value had an invalid format.",
};

/** Human-readable description from the stored SQLSTATE and optional constraint name. */
export function describeRowError(code: string | null, field: string | null): string {
  if (!code) return "";
  const byConstraint = field ? CONSTRAINT_MESSAGES[field] : undefined;
  if (byConstraint) return byConstraint;
  const byCode = SQLSTATE_MESSAGES[code];
  const suffix = field ? ` (${field})` : "";
  if (byCode) return `${byCode}${suffix}`;
  return `Rejected by the database (SQLSTATE ${code})${suffix}`;
}

/**
 * Neutralizes spreadsheet formula injection: cells beginning with `=`, `+`,
 * `-`, `@`, tab or carriage return are prefixed with a single quote.
 */
export function escapeSpreadsheetCell(value: string): string {
  return /^(?:[\s\uFEFF]*[=+\-@]|[\t\r\n])/.test(value) ? `'${value}` : value;
}

function quoteCsvCell(value: string): string {
  const escaped = escapeSpreadsheetCell(value);
  return /[",\r\n]/.test(escaped) ? `"${escaped.replace(/"/g, '""')}"` : escaped;
}

export const ERROR_REPORT_HEADERS = [
  "csv_record",
  "source_record_key",
  "outcome",
  "error_code",
  "error_field",
  "message",
] as const;

/**
 * Builds a CSV report of the non-inserted rows, mapped back to 1-based CSV
 * record numbers (header = record 1), with formula-safe RFC 4180 cells.
 */
export function buildErrorReportCsv(results: ImportRowResult[], submitted: ImportRow[]): string {
  const lines = [ERROR_REPORT_HEADERS.join(",")];
  for (const row of results) {
    if (row.outcome === "inserted") continue;
    const source = submitted[row.row_number - 1];
    lines.push(
      [
        // Submitted row N is CSV data row N, i.e. CSV record N + 1 after the header.
        String(row.row_number + 1),
        quoteCsvCell(source?.source_record_key ?? ""),
        row.outcome,
        quoteCsvCell(row.error_code ?? ""),
        quoteCsvCell(row.error_field ?? ""),
        quoteCsvCell(describeRowError(row.error_code, row.error_field)),
      ].join(","),
    );
  }
  return lines.join("\r\n") + "\r\n";
}

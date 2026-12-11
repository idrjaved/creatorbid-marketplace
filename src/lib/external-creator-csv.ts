// Phase 3 Task 2: strict RFC 4180 CSV parsing for the external creator import
// adapter. Parsing is intentionally unforgiving: malformed quoting, duplicate
// or unknown headers, and inconsistent row widths reject the file instead of
// being silently repaired. Raw uploads are never logged or persisted.

/** Maximum accepted upload size, imposed before parsing (matches the RPC's 2 MiB JSON cap). */
export const CSV_MAX_FILE_BYTES = 2 * 1024 * 1024;
/** Maximum data rows per file (matches the RPC's 500-row cap). */
export const CSV_MAX_DATA_ROWS = 500;

export const CSV_HEADERS = [
  "source_record_key",
  "creator_name",
  "country_code",
  "city",
  "niche",
  "last_verified_on",
  "accounts",
] as const;
export type CsvHeader = (typeof CSV_HEADERS)[number];
/** Columns that must be present; the rest may be omitted entirely. */
export const CSV_REQUIRED_HEADERS: readonly CsvHeader[] = ["source_record_key", "accounts"];

export type CsvDataRow = {
  /** 1-based data-row ordinal; equals the RPC `row_number` for submitted rows. */
  ordinal: number;
  /** 1-based CSV record number including the header record (quoted cells may span lines). */
  record: number;
  /** Raw cell text keyed by header; headers missing from the file read as "". */
  cells: Record<CsvHeader, string>;
};

export type CsvParseResult =
  | { ok: true; headers: CsvHeader[]; rows: CsvDataRow[] }
  | { ok: false; error: string; record?: number };

function emptyCells(): Record<CsvHeader, string> {
  return {
    source_record_key: "",
    creator_name: "",
    country_code: "",
    city: "",
    niche: "",
    last_verified_on: "",
    accounts: "",
  };
}

/**
 * Parses strict UTF-8 RFC 4180 text (optional BOM, CRLF or LF record breaks,
 * `""` escapes, quoted commas/newlines). The first structural problem rejects
 * the whole file with its record number.
 */
export function parseExternalCreatorCsv(text: string): CsvParseResult {
  if (new TextEncoder().encode(text).length > CSV_MAX_FILE_BYTES) {
    return { ok: false, error: `File exceeds ${CSV_MAX_FILE_BYTES / (1024 * 1024)} MiB.` };
  }
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  if (input.trim() === "") return { ok: false, error: "The file is empty." };

  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let quotedField = false;
  let recordNumber = 1;
  let i = 0;

  const endField = () => {
    row.push(field);
    field = "";
    quotedField = false;
  };
  const endRecord = () => {
    endField();
    records.push(row);
    row = [];
    recordNumber += 1;
    if (records.length > CSV_MAX_DATA_ROWS + 1) return false;
    return true;
  };

  while (i < input.length) {
    const ch = input[i];
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
        i += 1;
        const next = input[i];
        if (next !== undefined && next !== "," && next !== "\n" && next !== "\r") {
          return {
            ok: false,
            error: "Malformed quoting: text after a closing quote.",
            record: recordNumber,
          };
        }
        continue;
      }
      field += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      if (field !== "" || quotedField) {
        return {
          ok: false,
          error: "Malformed quoting: quote inside an unquoted cell.",
          record: recordNumber,
        };
      }
      inQuotes = true;
      quotedField = true;
      i += 1;
      continue;
    }
    if (ch === ",") {
      endField();
      i += 1;
      continue;
    }
    if (ch === "\r") {
      if (input[i + 1] !== "\n") {
        return {
          ok: false,
          error: "Unsupported line ending: lone carriage return.",
          record: recordNumber,
        };
      }
      if (!endRecord()) return { ok: false, error: `More than ${CSV_MAX_DATA_ROWS} data rows.` };
      i += 2;
      continue;
    }
    if (ch === "\n") {
      if (!endRecord()) return { ok: false, error: `More than ${CSV_MAX_DATA_ROWS} data rows.` };
      i += 1;
      continue;
    }
    field += ch;
    i += 1;
  }
  if (inQuotes) {
    return {
      ok: false,
      error: "Malformed quoting: unterminated quoted cell.",
      record: recordNumber,
    };
  }
  if (field !== "" || row.length > 0 || quotedField) {
    if (!endRecord()) return { ok: false, error: `More than ${CSV_MAX_DATA_ROWS} data rows.` };
  }
  // Trailing newline(s) produce empty records; interior blank lines fail the width check below.
  while (records.length > 0) {
    const last = records[records.length - 1];
    if (!last || last.length !== 1 || last[0] !== "") break;
    records.pop();
  }
  if (records.length === 0) return { ok: false, error: "The file is empty." };

  const headerCells = (records[0] ?? []).map((cell) => cell.trim());
  const headers: CsvHeader[] = [];
  const seen = new Set<string>();
  for (const cell of headerCells) {
    if (!(CSV_HEADERS as readonly string[]).includes(cell)) {
      return { ok: false, error: `Unknown column "${cell}".`, record: 1 };
    }
    if (seen.has(cell)) {
      return { ok: false, error: `Duplicate column "${cell}".`, record: 1 };
    }
    seen.add(cell);
    headers.push(cell as CsvHeader);
  }
  for (const required of CSV_REQUIRED_HEADERS) {
    if (!seen.has(required)) {
      return { ok: false, error: `Missing required column "${required}".`, record: 1 };
    }
  }

  const dataRecords = records.slice(1);
  if (dataRecords.length === 0) return { ok: false, error: "The file has no data rows." };
  if (dataRecords.length > CSV_MAX_DATA_ROWS) {
    return { ok: false, error: `More than ${CSV_MAX_DATA_ROWS} data rows.` };
  }

  const rows: CsvDataRow[] = [];
  for (let r = 0; r < dataRecords.length; r += 1) {
    const cellsIn = dataRecords[r] ?? [];
    if (cellsIn.length !== headers.length) {
      return {
        ok: false,
        error: `Record has ${cellsIn.length} cells; expected ${headers.length}.`,
        record: r + 2,
      };
    }
    const cells = emptyCells();
    headers.forEach((header, index) => {
      cells[header] = cellsIn[index] ?? "";
    });
    rows.push({ ordinal: r + 1, record: r + 2, cells });
  }
  return { ok: true, headers, rows };
}

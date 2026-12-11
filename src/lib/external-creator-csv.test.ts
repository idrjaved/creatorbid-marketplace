import { describe, expect, it } from "vitest";
import {
  CSV_MAX_DATA_ROWS,
  CSV_MAX_FILE_BYTES,
  parseExternalCreatorCsv,
} from "./external-creator-csv";

const HEADER = "source_record_key,creator_name,country_code,city,niche,last_verified_on,accounts";

describe("parseExternalCreatorCsv", () => {
  it("parses BOM, CRLF, quoted commas, escaped quotes and quoted newlines", () => {
    const text =
      "\uFEFF" +
      HEADER.split(",").join(",") +
      "\r\n" +
      'key-1,"Last, First",US,"San ""Fran""","food\nand travel",2026-01-02,"[]"\r\n';
    const result = parseExternalCreatorCsv(text);
    if (!result.ok) throw new Error(result.error);
    expect(result.rows).toHaveLength(1);
    const row = result.rows[0]!;
    expect(row.ordinal).toBe(1);
    expect(row.record).toBe(2);
    expect(row.cells.creator_name).toBe("Last, First");
    expect(row.cells.city).toBe('San "Fran"');
    expect(row.cells.niche).toBe("food\nand travel");
    expect(row.cells.accounts).toBe("[]");
  });

  it("keeps record numbers logical when quoted cells span lines", () => {
    const text = `${HEADER}\nkey-1,"a\nb",,,,,"[]"\nkey-2,,,,,,"[]"\n`;
    const result = parseExternalCreatorCsv(text);
    if (!result.ok) throw new Error(result.error);
    expect(result.rows[1]!.record).toBe(3);
  });

  it("supports omitting optional columns, which read as blank", () => {
    const result = parseExternalCreatorCsv("source_record_key,accounts\nkey-1,[]\n");
    if (!result.ok) throw new Error(result.error);
    expect(result.rows[0]!.cells.creator_name).toBe("");
    expect(result.rows[0]!.cells.accounts).toBe("[]");
  });

  it.each([
    [
      "unknown column",
      `email,${HEADER}\nx,${"a,".repeat(7).slice(0, -1)}\n`,
      /Unknown column "email"/,
    ],
    [
      "duplicate column",
      `source_record_key,source_record_key,accounts\na,b,[]\n`,
      /Duplicate column/,
    ],
    [
      "missing required column",
      "creator_name,accounts\na,[]\n",
      /Missing required column "source_record_key"/,
    ],
    ["quote inside unquoted cell", `${HEADER}\nke"y,,,,,,[]\n`, /quote inside an unquoted cell/],
    ["text after closing quote", `${HEADER}\n"key"x,,,,,,[]\n`, /text after a closing quote/],
    ["unterminated quote", `${HEADER}\n"key,,,,,,[]\n`, /unterminated quoted cell/],
    ["lone carriage return", `${HEADER}\rkey,,,,,,[]\n`, /lone carriage return/],
    ["empty file", "", /empty/],
    ["header only", `${HEADER}\n`, /no data rows/],
   ] as [string, string, RegExp][])("rejects %s", (_name, text, pattern) => {
    const result = parseExternalCreatorCsv(text);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(pattern);
  });

  it("reports the record number for inconsistent row widths", () => {
    const result = parseExternalCreatorCsv(`${HEADER}\nkey,,,,,,[]\nshort,row\n`);
    expect(result).toMatchObject({ ok: false, record: 3 });
    if (!result.ok) expect(result.error).toMatch(/2 cells; expected 7/);
  });

  it("rejects an interior blank line but ignores trailing newlines", () => {
    expect(parseExternalCreatorCsv(`${HEADER}\n\nkey,,,,,,[]\n`).ok).toBe(false);
    expect(parseExternalCreatorCsv(`${HEADER}\nkey,,,,,,[]\n\n\n`).ok).toBe(true);
  });

  it("enforces the data-row limit before building rows", () => {
    const rows = Array.from({ length: CSV_MAX_DATA_ROWS + 1 }, (_, i) => `k${i},[]`).join("\n");
    const result = parseExternalCreatorCsv(`source_record_key,accounts\n${rows}\n`);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/More than 500 data rows/);
  });

  it("enforces the byte limit before parsing", () => {
    const result = parseExternalCreatorCsv("a".repeat(CSV_MAX_FILE_BYTES + 1));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/2 MiB/);
  });
});

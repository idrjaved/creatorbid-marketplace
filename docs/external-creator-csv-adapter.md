# Phase 3 Task 2: external creator CSV import adapter

This implements the admin adapter authorized in
[external-creator-foundation.md](./external-creator-foundation.md) ("Authorized
CSV import design"). It is a client-side operator screen over the Task 1
ingestion boundary: **all authorization and final validation remain in the
confined SECURITY DEFINER RPC and table constraints**. No new database objects,
no parser dependency, no file storage, and no background worker are introduced.
Raw uploads stay in browser memory only and are never logged or persisted.

Until privacy/processing sign-off is completed, use **synthetic data only**; the
screen displays this requirement. The import path stays inert until an owner
provisions `creator_ingestion.administrators` rows.

## Where

- Route: `/admin/creator-import` (`src/routes/admin.creator-import.tsx`) —
  requires a signed-in session; non-administrators get a denial screen, and the
  RPC re-verifies membership server-side regardless of any UI state.
- UI: `src/components/creators/ExternalCreatorImport.tsx`.
- Logic (pure, unit-tested):
  - `src/lib/external-creator-csv.ts` — strict RFC 4180 parsing.
  - `src/lib/external-creator-import.ts` — validation, canonicalization,
    payload limits, Supabase access helpers.
  - `src/lib/external-creator-report.ts` — result mapping and the escaped
    error-report export.

## File format

UTF-8 (optional BOM), RFC 4180, CRLF or LF, at most **500 data rows / 2 MiB**
(imposed before parsing). Header row with columns from:

```csv
source_record_key,creator_name,country_code,city,niche,last_verified_on,accounts
```

Only `source_record_key` and `accounts` are required columns and values; other
columns may be omitted, and blank optional cells become JSON `null`. Unknown or
duplicate columns, malformed quoting, lone-CR line endings, blank interior
lines, and inconsistent row widths reject the whole file (unknown data —
especially emails, phones, demographics, credentials, or notes — is rejected,
never silently discarded). The `accounts` cell is a quoted JSON array of 1–20
objects with keys `platform`, `handle`, `platform_account_id`, `profile_url`,
`followers`, `average_views`, `average_likes`, `average_comments`,
`engagement_rate_percent`, `last_verified_on`. Example synthetic row:

```csv
synth-001,Synthetic Person,US,Austin,Food,2026-01-02,"[{""platform"":""x"",""handle"":""@synth_person"",""followers"":1000}]"
```

## Validation and canonicalization (client-side convenience)

- `country_code`: uppercased, must be a member of the ISO 3166-1 alpha-2
  registry (`ISO_COUNTRY_CODES` in `src/lib/country-options.ts`), not just
  two letters.
- Dates: real `YYYY-MM-DD` calendar dates, not in the future.
- Metrics: finite nonnegative numbers; `followers`/`average_views` must be
  whole numbers; engagement is a 0–100 percentage.
- Handles: trimmed, leading `@` stripped, lowercased, then
  `[a-z0-9._-]{1,100}`.
- Profile URLs: HTTPS only; no credentials, port, fragment; hostname must be
  registered for the platform in `external_creator_platform_hosts`, and host
  aliases collapse to a deterministic canonical host (the shortest registered
  hostname, e.g. `twitter.com` → `x.com`). Known tracking parameters (`utm_*`,
  `ref*`, `fbclid`, `gclid`, `igshid`, `igsh`, `si`, `feature`, `s`, `t`) are
  stripped **only after** the URL validates; any other query parameter rejects
  the URL. Trailing slashes are removed. URLs are never fetched.
- In-file duplicates on the database's uniqueness keys — `source_record_key`,
  `(platform, handle)`, `(platform, platform_account_id)`,
  `(platform, canonical profile_url)` — are flagged before submission.

Rows are submitted **only when every row validates**, after a preview and an
explicit confirmation dialog, via the authenticated session (never a service
token):

```ts
const { data: batchId, error } = await supabase.rpc("import_external_creators", {
  p_source_id: approvedSourceId,
  p_rows: validatedRows,
});
```

## Results and error report

A batch ID alone is never treated as success: the screen reads
`external_creator_import_rows` for the batch, ordered by `row_number`, and maps
each row back to its 1-based CSV **record** number (header = record 1; quoted
cells may span physical lines). Outcomes are `inserted`, `duplicate`, or
`invalid` with the stored SQLSTATE `error_code` and optional constraint-name
`error_field`; raw PostgreSQL messages are never shown. Non-inserted rows can be
downloaded as a CSV report whose cells are RFC 4180-quoted and escaped against
spreadsheet formula injection (`=`, `+`, `-`, `@`, tab, CR are prefixed with
`'`). Existing source record keys are insert-only skips — retries never
overwrite metadata, add accounts, or revive suppressed records.

## Validation

```sh
npx vitest run src/lib/external-creator-csv.test.ts \
  src/lib/external-creator-import.test.ts src/lib/external-creator-report.test.ts
npm test
npm run build
```

# Phase 3 Task 1: global creator database foundation

This is **database-only groundwork**, not a public directory launch. No scraping,
real-data import, identity matching, UI, deployment, or live migration is included.
The migration must be reviewed and manually approved before use.

## Existing boundaries inspected

- Registered identity remains `auth.users` / `profiles` / `creator_profiles`;
  `creator_private_profiles` holds private demographics.
- Phase 1 uses `search_creator_directory` and `get_creator_directory_profile`.
  `/discover`, `/creators/$id`, and `CreatorProfileOverview` consume registered profiles.
- Phase 2's `saved_creators`, `creator_shortlists`, `shortlist_creators`,
  `list_my_saved_creators`, and `use-creator-lists` use registered user IDs.

None of these objects, components, functions, grants, or IDs are modified. External
UUIDs must **not** be passed to existing save, shortlist, bidding, campaign, or
messaging operations. Future unified discovery needs a separate reviewed design.

## Model and access

`external_creators` stores optional name, ISO-style uppercase two-letter country
code, city, niche, last verification date, and record status. All unknown facts
remain SQL NULL; operational source keys and status are required, not inferred facts.
Country code syntax is checked; the future CSV adapter must validate membership in
the current ISO 3166-1 alpha-2 registry. Niche is a single nullable label in this
foundation, not the registered profile's comma-separated category field.

`external_creator_accounts` normalizes one-to-many social accounts, including
platform account ID, handle, HTTPS profile URL, bigint followers/views, average
likes/comments, engagement **percentage (0–100)**, and account-level verification
date. A verification date means an operator actually verified the facts; import
time is never substituted. Missing metrics are not zero. Platforms and their
allowed profile hostnames are separate extensible lookup tables. TikTok,
Instagram, YouTube, Facebook, Snapchat, and X are seeded as vocabulary only.

`external_creator_sources` records provenance and a required processing-basis
attestation. Sources start disabled. Creators have a source-scoped stable record
key and start `pending_review`; admins may explicitly mark records `active`,
`suppressed`, or `archived`. Active does not grant public access.

Every new table has RLS. Only an explicit ingestion administrator can read or
insert ingestion data. Maintenance updates are column-limited; no client deletes
are granted. Admin membership lives in `creator_ingestion.administrators`, outside
the public API schema. Clients may read only their own membership and cannot
grant themselves membership. The two new functions are **SECURITY INVOKER** with
empty search paths, authenticated-only EXECUTE, RLS enforcement, and an explicit
admin check at the import boundary. Existing account roles, user metadata, and
JWT user-editable metadata do not authorize ingestion.

Only a database owner may provision/revoke membership after independently
verifying operator authorization. Example (replace the placeholder explicitly):

```sql
-- Approved owner operation ONLY, after the migration is approved and applied:
insert into creator_ingestion.administrators (user_id)
values ('<authorized-auth-user-uuid>');
-- Revocation:
delete from creator_ingestion.administrators
where user_id = '<authorized-auth-user-uuid>';
```

No administrator is provisioned by this change. Do not expose the private schema
through PostgREST or put service-role credentials in a browser.

## Authorized CSV import design

No CSV upload screen, file storage, parser dependency, or background worker is
introduced. This task provides the validated database ingestion boundary and
durable error reporting; the following is the contract for a future admin adapter.

1. Authenticate with the operator's normal Supabase session. Verify ingestion
   membership server-side; never rely on a UI role check. Select an approved,
   enabled source with documented rights to process the supplied professional data.
2. Parse UTF-8 RFC 4180 CSV (BOM, CRLF, escaped quotes, quoted commas/newlines).
   Reject duplicate/unknown headers, malformed quoting and inconsistent row widths.
   Do not log or persist raw uploads. Impose file/row limits before parsing.
3. Use one creator per CSV data row, with columns `source_record_key`,
   `creator_name`, `country_code`, `city`, `niche`, `last_verified_on`, `accounts`.
   Only the key and accounts are required. The `accounts` cell is a quoted JSON
   array, allowing several platforms without copying creator demographics.
   Account keys match the SQL API below. Blank optional cells become JSON null.
   Unknown columns (especially emails, phones, demographics, credentials, private
   notes, and document/evidence bodies) are rejected, not silently discarded.
4. Validate ISO country membership, dates (`YYYY-MM-DD`, not future dates),
   finite nonnegative metrics, integer counters, and platform-specific handles.
   Canonicalize social handles (lowercase, no leading `@`), profile host aliases
   and trailing slashes using the platform registry. Strip tracking parameters
   only after explicit validation; never fetch URLs. The database rejects
   credentials, query strings/fragments, non-HTTPS and off-platform URLs.
5. Show a preview and require operator confirmation. Submit at most **500 creator
   rows / 2 MiB of JSON per RPC**, with 1–20 accounts per creator, using the
   authenticated JWT, not a bypass-RLS service token:

   ```ts
   const { data: batchId, error } = await supabase.rpc("import_external_creators", {
     p_source_id: approvedSourceId,
     p_rows: validatedRows,
   });
   // Handle error explicitly. On success, query external_creator_import_rows
   // filtered by batch_id, ordered by row_number; never treat batchId alone
   // as an all-rows-succeeded result.
   ```

6. Map the 1-based data-row ordinal back to CSV record numbers, not physical lines
   (quoted cells can span lines). Show `inserted`, `duplicate`, or `invalid`, plus
   SQLSTATE `error_code` and optional constraint-name `error_field`. Structural
   validation errors use `22023`. The database never stores raw rows or exposes
   raw PostgreSQL messages. Escape any future CSV report cells beginning with
   `=`, `+`, `-`, `@`, tab, or CR to prevent spreadsheet formula injection.

All rows in a call share a batch and transaction. Expected data errors are caught
in a per-creator subtransaction: a bad account rolls back its creator and all
sibling accounts. Other errors abort the call; they are not success-shaped
fallbacks. Batch-level authorization, source and size errors create no batch.
Source enablement is locked during import.

Uniqueness on `(source_id, source_record_key)`, `(platform, handle)`,
`(platform, platform_account_id)`, and `(platform, profile_url)` prevents common
duplicates, including concurrent insert races. Handles normalize in the RPC;
URL uniqueness ignores trailing slashes. The adapter must canonicalize host
aliases. Cross-source names are **not identity keys**. Potential duplicates are
reported and never auto-merged or linked to an existing identity. Existing source
keys are insert-only: retries skip them without overwriting metadata, adding
accounts, or reviving suppressed records. Corrections/enrichment require a later
explicitly reviewed workflow; there is no overwrite/upsert mode.

## Future claims

`external_creator_claims` is an admin-only review ledger referencing the existing
registered creator profile. It starts pending and needs a recorded review time,
reviewer and verification method before a non-pending decision. Verified claims
are one-to-one via partial unique indexes. Only the current admin may record a
decision in client writes; deleting that admin's auth account anonymizes the
reviewer reference. No verification evidence, tokens or identity documents are
stored. Import never inserts claims, and even a verified claim does not change
registered data or grant external records any application capability.

A future self-service claim flow must prove platform control or perform a
documented manual review, confirm the claimant's registered creator role, handle
disputes/revocation, and define scoped claim RLS before exposing this table.
Matching a name, URL or handle is never proof of ownership.

## Privacy, operations and validation

Accept only lawfully sourced, public professional information necessary for
discovery. Public visibility alone is not consent or a processing basis. Do not
import private contact details, demographics, inferred sensitive attributes,
access tokens, raw source documents, or data about minors without a separately
approved policy. Record status and least-privilege access are safeguards, not a
substitute for a privacy review.

Before any real import, owners must approve data-source rights, jurisdictional
requirements, retention periods, verification freshness thresholds, and
correction/deletion handling. Suppression blocks accidental re-import of the same
source key; physical erasure, account corrections, and retention cleanup remain
owner-operated, audited database procedures (no public delete endpoint). Erasure
must consider source keys and import actor IDs too. Raw CSV is not retained here.

Migration order: apply existing Phase 1/2 migrations first, then
`20261029110000_external_creator_foundation.sql` **only after owner approval**.
It is transactional and deliberately fails on object-name collisions. Do not
rerun it as an idempotent script. No backfill or production data write occurs.
Rollback should be owner-reviewed and remove only these new objects in reverse
dependency order; it would destroy ingested data and must not be automated.

Local validation (Docker required):

```sh
bash supabase/tests/run-external-creator-tests.sh
npm test
npm run build
```

The SQL runner creates a disposable PostgreSQL 15 container with no network or
published ports, uses synthetic fixtures, checks RLS/authorization, platform
support, NULLs, duplicates, row atomicity, bounds, review requirements and Phase
1/2 compatibility, then removes the container. It never uses Supabase credentials.
The repository lacks the original base-schema migrations, so the existing local
Supabase stub provides those prerequisites; live-schema compatibility still needs
an owner-reviewed preflight in a staging environment.

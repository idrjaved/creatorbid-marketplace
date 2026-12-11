// Phase 3 Task 2: admin CSV import screen for the external creator database.
// The confined SECURITY DEFINER RPC re-verifies administrator membership and
// re-validates every row server-side; this screen is operator convenience.
// Raw uploads stay in memory only and are never logged or persisted.
import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CSV_MAX_DATA_ROWS,
  CSV_MAX_FILE_BYTES,
  parseExternalCreatorCsv,
} from "@/lib/external-creator-csv";
import {
  describeIngestionError,
  fetchBatchResults,
  fetchEnabledSources,
  fetchIngestionAdmin,
  fetchPlatformRegistry,
  payloadLimitError,
  submitImportBatch,
  validateImportRows,
} from "@/lib/external-creator-import";
import type {
  ImportRow,
  ImportRowResult,
  ImportSource,
  PlatformRegistry,
  RowIssue,
} from "@/lib/external-creator-import";
import {
  buildErrorReportCsv,
  describeRowError,
  hasCompleteBatchResults,
  summarizeOutcomes,
} from "@/lib/external-creator-report";
import type { OutcomeSummary } from "@/lib/external-creator-report";
import { supabase } from "@/lib/supabase";

type Access = "loading" | "denied" | "error" | "ready";

type Preview = {
  fileName: string;
  rows: ImportRow[];
  issues: RowIssue[];
  limitError: string | null;
};

type BatchOutcome = {
  batchId: string;
  results: ImportRowResult[];
  summary: OutcomeSummary;
  submitted: ImportRow[];
  resultsError: string | null;
};

export function ExternalCreatorImport() {
  const [access, setAccess] = useState<Access>("loading");
  const [accessError, setAccessError] = useState("");
  const [sources, setSources] = useState<ImportSource[]>([]);
  const [registry, setRegistry] = useState<PlatformRegistry | null>(null);
  const [sourceId, setSourceId] = useState("");
  const [fileError, setFileError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const submitLock = useRef(false);
  const readLock = useRef(false);
  const [submitError, setSubmitError] = useState("");
  const [outcome, setOutcome] = useState<BatchOutcome | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setAccess("loading");
    const admin = await fetchIngestionAdmin(supabase);
    if (admin.error) {
      setAccessError(describeIngestionError(admin.error, "Could not verify ingestion access."));
      setAccess("error");
      return;
    }
    if (!admin.isAdmin) {
      setAccess("denied");
      return;
    }
    const [sourcesResult, registryResult] = await Promise.all([
      fetchEnabledSources(supabase),
      fetchPlatformRegistry(supabase),
    ]);
    if (sourcesResult.error || registryResult.error || !registryResult.registry) {
      setAccessError(
        describeIngestionError(
          sourcesResult.error ?? registryResult.error,
          "Could not load import sources and the platform registry.",
        ),
      );
      setAccess("error");
      return;
    }
    setSources(sourcesResult.sources);
    setRegistry(registryResult.registry);
    setAccess("ready");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const resetFile = () => {
    setPreview(null);
    setFileError("");
    setSubmitError("");
    setOutcome(null);
    if (fileInput.current) fileInput.current.value = "";
  };

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    if (submitLock.current || readLock.current) return;
    const file = event.target.files?.[0];
    resetFile();
    if (!file || !registry) return;
    if (file.size > CSV_MAX_FILE_BYTES) {
      setFileError("Files are limited to 2 MiB.");
      return;
    }
    readLock.current = true;
    setReadingFile(true);
    try {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
      const parsed = parseExternalCreatorCsv(text);
      if (!parsed.ok) {
        setFileError(parsed.record ? `${parsed.error} (CSV record ${parsed.record})` : parsed.error);
        return;
      }
      const { rows, issues } = validateImportRows(parsed.rows, registry);
      const limitError = issues.length === 0 ? payloadLimitError(rows) : null;
      setPreview({ fileName: file.name, rows, issues, limitError });
    } catch {
      setFileError("Could not read the file as valid UTF-8 CSV.");
    } finally {
      readLock.current = false;
      setReadingFile(false);
    }
  }

  async function onConfirmImport() {
    if (submitLock.current || readLock.current || !canSubmit || !preview) return;
    submitLock.current = true;
    setSubmitting(true);
    setSubmitError("");
    const submitted = preview.rows;
    let batchId: string | null = null;
    try {
      const response = await submitImportBatch(supabase, sourceId, submitted);
      batchId = response.batchId;
      if (response.error || !batchId) {
        setSubmitError(describeIngestionError(response.error, "The import could not be confirmed. Check existing batch records before retrying."));
        return;
      }
      const { results, error: resultsError } = await fetchBatchResults(supabase, batchId);
      setOutcome({
        batchId,
        results,
        summary: summarizeOutcomes(results),
        submitted,
        resultsError: resultsError
          ? describeIngestionError(resultsError, "The batch was created but its results could not be read.")
          : hasCompleteBatchResults(results, submitted.length)
            ? null
            : "The batch was created but its row results are incomplete. Check the batch before retrying.",
      });
      setPreview(null);
    } catch {
      if (batchId) {
        setOutcome({ batchId, results: [], summary: summarizeOutcomes([]), submitted,
          resultsError: "The batch was created but its results could not be read. Check the batch before retrying." });
        setPreview(null);
      } else {
        setSubmitError("The import could not be confirmed. Check existing batch records before retrying.");
      }
    } finally {
      submitLock.current = false;
      setSubmitting(false);
      if (batchId && fileInput.current) fileInput.current.value = "";
    }
  }

  function downloadErrorReport() {
    if (!outcome || outcome.resultsError) return;
    const csv = buildErrorReportCsv(outcome.results, outcome.submitted);
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `import-errors-${outcome.batchId}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  if (access === "loading") {
    return <p className="p-8 text-center text-muted-foreground">Checking ingestion access…</p>;
  }
  if (access === "denied") {
    return (
      <div className="mx-auto max-w-2xl p-8">
        <Alert variant="destructive">
          <AlertTitle>Administrator access required</AlertTitle>
          <AlertDescription>
            Your account is not provisioned as an external creator ingestion administrator.
            Provisioning is an owner-only database operation.
          </AlertDescription>
        </Alert>
      </div>
    );
  }
  if (access === "error") {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-8">
        <Alert variant="destructive">
          <AlertTitle>Unavailable</AlertTitle>
          <AlertDescription>{accessError}</AlertDescription>
        </Alert>
        <Button variant="outline" onClick={() => void load()}>
          Retry
        </Button>
      </div>
    );
  }

  const selectedSource = sources.find((source) => source.id === sourceId);
  const canSubmit =
    !!preview &&
    !!selectedSource &&
    preview.issues.length === 0 &&
    !preview.limitError &&
    !submitting &&
    !readingFile;

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">External creator CSV import</h1>
        <p className="text-sm text-muted-foreground">
          One creator per row; accounts as a quoted JSON array. Validation here is a convenience —
          the database re-validates every row.
        </p>
      </div>

      <Alert>
        <AlertTitle>Synthetic data only</AlertTitle>
        <AlertDescription>
          Privacy and processing sign-off has not been completed. Until it is, import only synthetic
          validation data — no real creator information. Sources must attest a documented processing
          basis before being enabled.
        </AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>1. Approved source</CardTitle>
          <CardDescription>
            Only enabled sources with a recorded processing basis are listed.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {sources.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No enabled sources. Create and enable a source (with its processing-basis attestation)
              before importing.
            </p>
          ) : (
            <>
              <Select value={sourceId} onValueChange={setSourceId} disabled={submitting || readingFile}>
                <SelectTrigger className="w-full max-w-md" aria-label="Import source">
                  <SelectValue placeholder="Select a source" />
                </SelectTrigger>
                <SelectContent>
                  {sources.map((source) => (
                    <SelectItem key={source.id} value={source.id}>
                      {source.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedSource ? (
                <p className="text-sm text-muted-foreground">
                  Processing basis: {selectedSource.processing_basis}
                </p>
              ) : null}
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>2. CSV file</CardTitle>
          <CardDescription>
            UTF-8 RFC 4180, up to {CSV_MAX_DATA_ROWS} data rows / 2 MiB. Columns: source_record_key,
            creator_name, country_code, city, niche, last_verified_on, accounts. Unknown columns are
            rejected, not discarded.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="max-w-md space-y-1.5">
            <Label htmlFor="creator-import-file">CSV file</Label>
            <Input
              id="creator-import-file"
              ref={fileInput}
              type="file"
              accept=".csv,text/csv"
              disabled={!sourceId || submitting || readingFile}
              onChange={(event) => void onFileChange(event)}
            />
          </div>
          {fileError ? (
            <Alert variant="destructive">
              <AlertTitle>File rejected</AlertTitle>
              <AlertDescription>{fileError}</AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      {preview ? (
        <Card>
          <CardHeader>
            <CardTitle>3. Preview — {preview.fileName}</CardTitle>
            <CardDescription>
              {preview.rows.length} creator row{preview.rows.length === 1 ? "" : "s"},{" "}
              {preview.issues.length} validation issue{preview.issues.length === 1 ? "" : "s"}. Fix
              every issue in the file and re-upload; rows are only submitted together.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {preview.issues.length > 0 ? (
              <div className="max-h-72 overflow-y-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>CSV record</TableHead>
                      <TableHead>Field</TableHead>
                      <TableHead>Problem</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.issues.map((issue, index) => (
                      <TableRow key={index}>
                        <TableCell>{issue.record}</TableCell>
                        <TableCell className="font-mono text-xs">{issue.field}</TableCell>
                        <TableCell>{issue.message}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>CSV record</TableHead>
                      <TableHead>Source record key</TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Country</TableHead>
                      <TableHead>Accounts</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {preview.rows.map((row, index) => (
                      <TableRow key={index}>
                        <TableCell>{index + 2}</TableCell>
                        <TableCell className="font-mono text-xs">{row.source_record_key}</TableCell>
                        <TableCell>{row.creator_name ?? "—"}</TableCell>
                        <TableCell>{row.country_code ?? "—"}</TableCell>
                        <TableCell>{row.accounts.length}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {preview.limitError ? (
              <Alert variant="destructive">
                <AlertDescription>{preview.limitError}</AlertDescription>
              </Alert>
            ) : null}
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button disabled={!canSubmit}>Import {preview.rows.length} rows…</Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Confirm import</AlertDialogTitle>
                  <AlertDialogDescription>
                    Import {preview.rows.length} creator row{preview.rows.length === 1 ? "" : "s"}{" "}
                    into source “{selectedSource?.name}”? Imported creators start as pending_review;
                    existing source record keys are skipped, never overwritten.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction disabled={!canSubmit} onClick={() => void onConfirmImport()}>
                    Import
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            {submitting ? <p className="text-sm text-muted-foreground">Importing…</p> : null}
            {submitError ? (
              <Alert variant="destructive">
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {outcome ? (
        <Card>
          <CardHeader>
            <CardTitle>Batch results</CardTitle>
            <CardDescription className="font-mono text-xs">batch {outcome.batchId}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {outcome.resultsError ? (
              <Alert variant="destructive">
                <AlertDescription>{outcome.resultsError}</AlertDescription>
              </Alert>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Badge>{outcome.summary.inserted} inserted</Badge>
                  <Badge variant="secondary">{outcome.summary.duplicate} duplicate</Badge>
                  <Badge variant="destructive">{outcome.summary.invalid} invalid</Badge>
                </div>
                {outcome.summary.duplicate + outcome.summary.invalid > 0 ? (
                  <>
                    <div className="max-h-72 overflow-y-auto rounded-md border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>CSV record</TableHead>
                            <TableHead>Source record key</TableHead>
                            <TableHead>Outcome</TableHead>
                            <TableHead>Details</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {outcome.results
                            .filter((row) => row.outcome !== "inserted")
                            .map((row) => (
                              <TableRow key={row.row_number}>
                                <TableCell>{row.row_number + 1}</TableCell>
                                <TableCell className="font-mono text-xs">
                                  {outcome.submitted[row.row_number - 1]?.source_record_key ?? ""}
                                </TableCell>
                                <TableCell>{row.outcome}</TableCell>
                                <TableCell>
                                  {describeRowError(row.error_code, row.error_field)}
                                </TableCell>
                              </TableRow>
                            ))}
                        </TableBody>
                      </Table>
                    </div>
                    <Button variant="outline" onClick={downloadErrorReport}>
                      Download error report CSV
                    </Button>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">All rows inserted.</p>
                )}
              </>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FaFileAlt, FaFolderOpen, FaInbox, FaPrint, FaSearch, FaTimes } from "react-icons/fa";
import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/app/lib/api";
import ConfirmationDialog from "../ConfirmationDialog";
import { useEvaluatorSubmissions, type Submission } from "../useEvaluatorSubmissions";

type Decision = "accepted" | "rejected";
type StatusFilter = "pending" | Decision | "all";

const filters: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All submissions" },
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accepted" },
  { value: "rejected", label: "Rejected" },
];

const statusStyles: Record<string, string> = {
  pending: "bg-[#FFF3D9] text-[#805400]",
  accepted: "bg-[#EBF4E5] text-[#28650C]",
  rejected: "bg-rose-50 text-rose-800",
};

function getDriveFile(value: string | null | undefined) {
  if (!value?.trim()) return null;

  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }

  if (url.origin !== "https://drive.google.com") return null;

  const pathId = url.pathname.match(/^\/file\/d\/([\w-]+)(?:\/|$)/)?.[1];
  const queryId = /^\/(?:open|uc)\/?$/.test(url.pathname) ? url.searchParams.get("id") : null;
  const id = pathId ?? queryId;
  if (!id || !/^[\w-]+$/.test(id)) return null;

  const view = new URL("/file/d/" + id + "/view", url.origin);
  const resourceKey = url.searchParams.get("resourcekey");
  if (resourceKey) view.searchParams.set("resourcekey", resourceKey);

  const preview = new URL(view);
  preview.pathname = "/file/d/" + id + "/preview";
  return { view: view.href, preview: preview.href };
}

function AbstractPreview({ submission }: { submission: Submission }) {
  const file = getDriveFile(submission.abstract_drive_view_url)
    ?? getDriveFile(submission.abstract_drive_download_url);
  if (!file) {
    const responseHasFileFields = "abstract_drive_view_url" in submission || "abstract_drive_download_url" in submission;
    return (
      <p className="mt-3 text-sm text-zinc-600">
        {responseHasFileFields
          ? "No usable Google Drive file link was found for this submission."
          : "The evaluator API did not return the Drive file link."}
      </p>
    );
  }

  return (
    <div className="mt-3 flex min-h-0 flex-1 flex-col gap-2">
      <iframe
        src={file.preview}
        title={submission.research_title + " — abstract PDF"}
        loading="lazy"
        className="h-[60dvh] min-h-80 w-full rounded-xl border border-zinc-200 bg-zinc-50 lg:h-auto lg:min-h-0 lg:flex-1"
      />
      <a href={file.view} target="_blank" rel="noopener noreferrer" className="inline-block text-sm font-semibold underline">
        Open in Google Drive
      </a>
    </div>
  );
}

export default function EvaluatorSubmissionsPage() {
  const router = useRouter();
  const { submissions, setSubmissions, loading, loaded, error: syncError, refresh } = useEvaluatorSubmissions();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<StatusFilter>("pending");
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [exportStatus, setExportStatus] = useState<StatusFilter>("pending");
  const [exportTrack, setExportTrack] = useState("");
  const [exportSpecificTrack, setExportSpecificTrack] = useState("");
  const [exportStage, setExportStage] = useState<"filters" | "preview">("filters");
  const [exportingReport, setExportingReport] = useState(false);
  const [exportError, setExportError] = useState("");
  const [reportPreviewUrl, setReportPreviewUrl] = useState<string | null>(null);
  const [reportPdf, setReportPdf] = useState<Blob | null>(null);
  const [openSubmissionId, setOpenSubmissionId] = useState<number | null>(null);
  const [confirmation, setConfirmation] = useState<{ submission: Submission; status: Decision } | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const previewDialog = useRef<HTMLDialogElement>(null);
  const exportDialog = useRef<HTMLDialogElement>(null);
  const reportPreviewObjectUrl = useRef<string | null>(null);

  useEffect(() => () => {
    if (reportPreviewObjectUrl.current) URL.revokeObjectURL(reportPreviewObjectUrl.current);
  }, []);

  function openAbstract(submission: Submission) {
    setOpenSubmissionId(submission.id);
    setError("");
    setMessage("");
    previewDialog.current?.showModal();
  }

  async function decide(submission: Submission, status: Decision, reason?: string) {
    setSaving(submission.id);
    setError("");
    setMessage("");
    try {
      const path = "/api/evaluator/submissions/" + submission.id;
      const response = status === "accepted"
        ? await apiFetch(path + "/accept", { method: "POST" })
        : await apiFetch(path + "/status", { method: "PUT", body: JSON.stringify({ status, reason }) });
      if (response.status === 401 || response.status === 422) {
        router.replace("/login");
        return;
      }
      const data = await response.json();
      if (response.ok || (response.status === 409 && typeof data.status === "string")) {
        setSubmissions((items) =>
          items.map((item) => item.id === submission.id
            ? { ...item, status: data.status, acceptance_email: data.acceptance_email ?? item.acceptance_email, rejection_email: data.rejection_email ?? item.rejection_email }
            : item)
        );
      }
      if (!response.ok) throw new Error(data.detail || "Could not save the decision.");
      if (data.rejection_email === "pending") {
        setError("The submission is rejected, but the email could not be sent. You can retry the email.");
      } else if (data.rejection_email === "sent") {
        setMessage("Submission rejected and notification email sent.");
      } else if (data.acceptance_email === "pending") {
        setError("The submission is accepted, but the email could not be sent. You can retry the email.");
      } else if (data.acceptance_email === "sent") {
        setMessage("Submission accepted and notification email sent.");
      } else {
        setMessage("Submission " + status + ".");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the decision.");
    } finally {
      refresh();
      setSaving(null);
    }
  }

  function renderReviewActions(item: Submission) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {item.status === "accepted" && item.acceptance_email === "pending" && (
          <button type="button" onClick={() => void decide(item, "accepted")} disabled={saving !== null} className="rounded-lg border border-green-200 px-2.5 py-1.5 text-xs font-bold text-[#28650C] disabled:opacity-60">
            {saving === item.id ? "Sending acceptance email…" : "Retry acceptance email"}
          </button>
        )}
        {item.status === "rejected" && item.rejection_email === "pending" && (
          <button type="button" onClick={() => void decide(item, "rejected")} disabled={saving !== null} className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-800 disabled:opacity-60">
            {saving === item.id ? "Sending rejection email…" : "Retry rejection email"}
          </button>
        )}
        {item.status === "pending" && (
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setConfirmation({ submission: item, status: "accepted" })} disabled={saving !== null} className="rounded-lg bg-green-700 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#1F510A] disabled:opacity-60">Accept</button>
            <button type="button" onClick={() => { setRejectionReason(""); setConfirmation({ submission: item, status: "rejected" }); }} disabled={saving !== null} className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-50 disabled:opacity-60">Reject</button>
            {saving === item.id && <span role="status" className="self-center text-xs text-zinc-600">Saving decision…</span>}
          </div>
        )}
      </div>
    );
  }

  const openSubmission = submissions.find((item) => item.id === openSubmissionId);
  const query = search.trim().toLowerCase();
  const visible = submissions.filter((item) =>
    (filter === "all" || item.status === filter) &&
    [item.research_title, item.author, item.university_agency, item.selected_track, item.specific_track]
      .some((value) => value?.toLowerCase().includes(query))
  );
  const exportTracks = [...new Set(submissions.map(({ selected_track }) => selected_track).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const exportSpecificTracks = [...new Set(submissions
    .filter(({ selected_track }) => !exportTrack || selected_track === exportTrack)
    .map(({ specific_track }) => specific_track)
    .filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const exportableSubmissions = submissions.filter((item) =>
    (exportStatus === "all" || item.status === exportStatus) &&
    (!exportTrack || item.selected_track === exportTrack) &&
    (!exportSpecificTrack || item.specific_track === exportSpecificTrack)
  );

  function clearReportPreview() {
    if (reportPreviewObjectUrl.current) {
      URL.revokeObjectURL(reportPreviewObjectUrl.current);
      reportPreviewObjectUrl.current = null;
    }
    setReportPreviewUrl(null);
    setReportPdf(null);
  }

  function openExportDialog() {
    clearReportPreview();
    setExportStatus(filter);
    setExportTrack("");
    setExportSpecificTrack("");
    setExportStage("filters");
    setExportError("");
    exportDialog.current?.showModal();
  }

  async function generateReport() {
    setExportingReport(true);
    setExportError("");
    try {
      const response = await apiFetch("/api/evaluator/submissions/export", {
        method: "POST",
        body: JSON.stringify({
          status: exportStatus,
          track: exportTrack,
          specific_track: exportSpecificTrack,
        }),
      });
      if (response.status === 401 || response.status === 422) {
        router.replace("/login");
        return;
      }
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || "Could not generate the submissions PDF.");
      }

      const pdf = await response.blob();
      if (pdf.size === 0) throw new Error("The generated PDF is empty.");
      if (!exportDialog.current?.open) return;
      const previewUrl = URL.createObjectURL(pdf);
      reportPreviewObjectUrl.current = previewUrl;
      setReportPreviewUrl(previewUrl);
      setReportPdf(pdf);
      setExportStage("preview");
    } catch (err) {
      setExportError(err instanceof Error ? err.message : "Could not generate the submissions PDF.");
    } finally {
      setExportingReport(false);
    }
  }

  function downloadGeneratedReport() {
    if (!reportPdf) return;
    const downloadUrl = URL.createObjectURL(reportPdf);
    const link = document.createElement("a");
    link.href = downloadUrl;
    link.download = `evaluator-submissions-${new Date().toISOString().slice(0, 10)}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
    exportDialog.current?.close();
  }

  return (
    <section id="submissions" className="space-y-4" aria-labelledby="submissions-heading">
      <h2 id="submissions-heading" className="text-xl font-bold">Submissions</h2>
      {loaded && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-100 bg-white p-4 shadow-sm print:hidden">
          <div className="relative min-w-48 flex-1">
            <FaSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search submissions"
              aria-label="Search submissions"
              className="w-full rounded-lg border border-zinc-200 py-2 pl-10 pr-4 text-sm focus:border-[#0A2540] focus:outline-none"
            />
          </div>
          <div role="group" aria-label="Filter submissions by status" className="flex flex-wrap gap-1 rounded-lg bg-zinc-100 p-1">
            {filters.map(({ value, label }) => (
              <button
                type="button"
                key={value}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className="rounded-md px-3 py-2 text-sm font-semibold text-zinc-600 transition-colors hover:bg-white/70 focus-visible:outline-2 aria-pressed:bg-[#0A2540] aria-pressed:text-white"
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={openExportDialog}
            className="ml-auto inline-flex items-center gap-2 rounded-lg border border-zinc-200 px-4 py-2 text-sm font-semibold text-[#0A2540] hover:bg-zinc-50 focus-visible:outline-2"
          >
            <FaPrint aria-hidden="true" />
            Print
          </button>
        </div>
      )}
      {((!openSubmissionId && error) || syncError) && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 print:hidden">
          <span>{(!openSubmissionId && error) || (loaded ? "Could not refresh submissions. Showing the last synced list." : syncError)}</span>
          {!loaded && (
            <button type="button" onClick={refresh} className="font-semibold underline">
              Try again
            </button>
          )}
        </div>
      )}
      {message && !openSubmissionId && <p role="status" className="rounded-xl bg-[#EBF4E5] p-4 text-sm font-semibold text-[#28650C] print:hidden">{message}</p>}
      {loading && <p role="status" className="print:hidden">Loading abstracts…</p>}
      {loaded && (
        <div
          role="region"
          aria-label="Submission list"
          tabIndex={0}
          className="max-h-[65dvh] overflow-auto overscroll-contain rounded-xl border border-zinc-100 bg-white shadow-sm focus-visible:outline-2 focus-visible:outline-[#0A2540] print:max-h-none print:overflow-visible print:border-0 print:shadow-none"
        >
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="sticky top-0 z-10 bg-zinc-50 text-zinc-600 print:static">
              <tr>
                {["Title", "Author", "Type", "Status", "Date", "Actions"].map((label) => (
                  <th key={label} scope="col" className="border-b border-zinc-200 px-4 py-3 font-semibold">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-zinc-500">
                    <FaInbox aria-hidden="true" className="mx-auto mb-3 text-3xl text-zinc-300" />
                    No submissions found.
                  </td>
                </tr>
              )}
              {visible.map((item) => (
                <tr
                  key={item.id}
                  onClick={(event) => {
                    if (event.target instanceof Element && event.target.closest("button, a, input")) return;
                    openAbstract(item);
                  }}
                  className="cursor-pointer align-top hover:bg-zinc-50 focus-within:bg-zinc-50"
                >
                  <th scope="row" className="w-1/3 px-4 py-3 font-medium">
                    <button
                      type="button"
                      aria-haspopup="dialog"
                      onClick={() => openAbstract(item)}
                      className="wrap-break-word rounded-sm text-left hover:underline focus-visible:outline-2"
                    >
                      {item.research_title}
                    </button>
                    <p className="mt-1 text-xs font-normal text-zinc-500">{item.selected_track} · {item.specific_track}</p>
                  </th>
                  <td className="px-4 py-3 text-zinc-600">
                    <p>{item.author}</p>
                    <p className="mt-1 text-xs text-zinc-500">{item.university_agency}</p>
                  </td>
                  <td className="px-4 py-3 capitalize text-zinc-600">{item.presentation_type || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusStyles[item.status] ?? "bg-zinc-100 text-zinc-700"}`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-xs text-zinc-600">{item.created_at?.slice(0, 10) ?? "—"}</td>
                  <td className="px-4 py-3">
                    {renderReviewActions(item)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <dialog
        ref={exportDialog}
        aria-labelledby="export-submissions-title"
        onClose={clearReportPreview}
        className={`m-auto max-h-[95dvh] w-[calc(100%-1rem)] ${exportStage === "preview" ? "max-w-6xl" : "max-w-xl"} overflow-hidden rounded-2xl bg-white p-0 text-[#0A2540] shadow-2xl backdrop:bg-black/50`}
      >
        {exportStage === "filters" ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void generateReport();
            }}
          >
            <header className="flex items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
              <h3 id="export-submissions-title" className="text-lg font-bold">Generate submissions PDF</h3>
              <button
                type="button"
                aria-label="Close PDF export"
                onClick={() => exportDialog.current?.close()}
                className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2"
              >
                <FaTimes aria-hidden="true" />
              </button>
            </header>
            <div className="space-y-4 p-5">
              <label className="block space-y-1.5 text-sm font-semibold">
                <span>Status</span>
                <select
                  value={exportStatus}
                  onChange={(event) => setExportStatus(event.target.value as StatusFilter)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-normal focus:border-[#0A2540] focus:outline-none"
                >
                  {filters.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}
                </select>
              </label>
              <label className="block space-y-1.5 text-sm font-semibold">
                <span>Track</span>
                <select
                  value={exportTrack}
                  onChange={(event) => {
                    setExportTrack(event.target.value);
                    setExportSpecificTrack("");
                  }}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-normal focus:border-[#0A2540] focus:outline-none"
                >
                  <option value="">All tracks</option>
                  {exportTracks.map((track) => <option value={track} key={track}>{track}</option>)}
                </select>
              </label>
              <label className="block space-y-1.5 text-sm font-semibold">
                <span>Sub-track</span>
                <select
                  value={exportSpecificTrack}
                  onChange={(event) => setExportSpecificTrack(event.target.value)}
                  className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 font-normal focus:border-[#0A2540] focus:outline-none"
                >
                  <option value="">All sub-tracks</option>
                  {exportSpecificTracks.map((specificTrack) => (
                    <option value={specificTrack} key={specificTrack}>{specificTrack}</option>
                  ))}
                </select>
              </label>
              <p className="text-sm text-zinc-600">
                {exportableSubmissions.length} submission{exportableSubmissions.length === 1 ? "" : "s"} will be included and numbered in the PDF.
              </p>
              {exportError && <p role="alert" className="text-sm text-rose-800">{exportError}</p>}
            </div>
            <footer className="flex justify-end gap-3 border-t border-zinc-200 px-5 py-4">
              <button
                type="button"
                onClick={() => exportDialog.current?.close()}
                className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-semibold hover:bg-zinc-200 focus-visible:outline-2"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={exportingReport || exportableSubmissions.length === 0}
                className="rounded-lg bg-[#0A2540] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163B5D] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2"
              >
                {exportingReport ? "Generating preview…" : "Preview PDF"}
              </button>
            </footer>
          </form>
        ) : (
          <div className="flex h-[90dvh] max-h-[90dvh] flex-col">
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
              <h3 id="export-submissions-title" className="text-lg font-bold">PDF preview</h3>
              <button
                type="button"
                aria-label="Close PDF preview"
                onClick={() => exportDialog.current?.close()}
                className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2"
              >
                <FaTimes aria-hidden="true" />
              </button>
            </header>
            {reportPreviewUrl && (
              <iframe
                src={reportPreviewUrl}
                title="Filtered submissions PDF preview"
                className="min-h-0 flex-1 bg-zinc-100"
              />
            )}
            <footer className="flex shrink-0 justify-between gap-3 border-t border-zinc-200 px-5 py-4">
              <button
                type="button"
                onClick={() => {
                  clearReportPreview();
                  setExportStage("filters");
                }}
                className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-semibold hover:bg-zinc-200 focus-visible:outline-2"
              >
                Back to filters
              </button>
              <button
                type="button"
                onClick={downloadGeneratedReport}
                disabled={!reportPdf}
                className="rounded-lg bg-[#0A2540] px-4 py-2 text-sm font-semibold text-white hover:bg-[#163B5D] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2"
              >
                Download PDF
              </button>
            </footer>
          </div>
        )}
      </dialog>
      <dialog
        ref={previewDialog}
        aria-labelledby="abstract-file-title"
        onClose={() => setOpenSubmissionId(null)}
        className="m-auto h-[95dvh] max-h-none w-[calc(100%-1rem)] max-w-7xl overflow-hidden rounded-2xl bg-white text-[#0A2540] shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm sm:w-[calc(100%-3rem)]"
      >
        <div className="flex h-full flex-col">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-[#F8FBF5] px-5 py-4 sm:px-6">
            <h3 id="abstract-file-title" className="flex items-center gap-2 text-xl font-bold tracking-tight">
              <FaFolderOpen aria-hidden="true" className="text-[#1D3D6D]" /> Submission Details
            </h3>
            <button type="button" aria-label="Close submission details" onClick={() => previewDialog.current?.close()} className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2">
              <FaTimes aria-hidden="true" />
            </button>
          </header>
          {openSubmission ? (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <div className="grid gap-3 p-3 sm:p-4 lg:h-full lg:grid-cols-1 lg:grid-rows-[auto_minmax(0,1fr)]">
                <div className="min-w-0">
                  <section className="rounded-xl border border-zinc-200 bg-white p-3 shadow-sm">
                    <h4 className="mb-2 flex items-center gap-2 border-b border-zinc-100 pb-2 text-xs font-bold tracking-widest text-zinc-600 uppercase">
                      <FaFileAlt aria-hidden="true" className="text-[#28650C]" /> General information
                    </h4>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
                      <div className="col-span-full">
                        <dt className="text-xs font-semibold text-zinc-500 uppercase">Research title</dt>
                        <dd className="mt-1 wrap-break-word font-bold">{openSubmission.research_title}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold text-zinc-500 uppercase">Track</dt>
                        <dd className="mt-1">{openSubmission.selected_track}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-semibold text-zinc-500 uppercase">Sub-track</dt>
                        <dd className="mt-1">{openSubmission.specific_track}</dd>
                      </div>
                      <div>
                        <dt className="mb-1 text-xs font-semibold text-zinc-500 uppercase">Status</dt>
                        <dd className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${statusStyles[openSubmission.status] ?? "bg-zinc-100 text-zinc-700"}`}>
                          {openSubmission.status}
                        </dd>
                      </div>
                      {openSubmission.rejection_reason && (
                        <div className="col-span-full">
                          <dt className="text-xs font-semibold text-zinc-500 uppercase">Rejection reason</dt>
                          <dd className="mt-1 wrap-break-word whitespace-pre-wrap">{openSubmission.rejection_reason}</dd>
                        </div>
                      )}
                    </dl>
                  </section>
                </div>

                <section className="flex min-h-0 min-w-0 flex-col rounded-xl border border-[#4FC3F7]/30 bg-[#F2F9FF] p-3 shadow-sm lg:overflow-hidden">
                  <h4 className="flex shrink-0 items-center gap-2 border-b border-[#4FC3F7]/20 pb-2 text-sm font-bold tracking-wide text-[#1D3D6D] uppercase">
                    <FaFileAlt aria-hidden="true" /> Abstract PDF Viewer
                  </h4>
                  <AbstractPreview submission={openSubmission} />
                </section>
              </div>
            </div>
          ) : (
            <p className="flex-1 p-5 text-sm text-zinc-600">This submission is no longer available in the review queue.</p>
          )}
          <footer className="shrink-0 border-t border-zinc-200 bg-white px-5 py-4 shadow-[0_-4px_12px_rgba(0,0,0,0.04)] sm:px-6">
            {error && <p role="alert" className="mb-3 text-sm text-rose-800">{error}</p>}
            {message && <p role="status" className="mb-3 text-sm text-[#28650C]">{message}</p>}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>{openSubmission && renderReviewActions(openSubmission)}</div>
              <button type="button" onClick={() => previewDialog.current?.close()} className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-semibold hover:bg-zinc-200 focus-visible:outline-2">
                Close
              </button>
            </div>
          </footer>
        </div>
      </dialog>
      <ConfirmationDialog
        open={confirmation !== null}
        title={confirmation?.status === "rejected" ? "Reject this abstract?" : "Accept this abstract?"}
        confirmLabel={confirmation?.status === "rejected" ? "Reject abstract" : "Accept abstract"}
        confirmDisabled={confirmation?.status === "rejected" && !rejectionReason.trim()}
        tone={confirmation?.status === "rejected" ? "danger" : "positive"}
        onCancel={() => setConfirmation(null)}
        onConfirm={() => {
          if (!confirmation) return;
          setConfirmation(null);
          void decide(confirmation.submission, confirmation.status, confirmation.status === "rejected" ? rejectionReason.trim() : undefined);
        }}
      >
        <p className="font-semibold text-[#0B2A4A]">{confirmation?.submission.research_title}</p>
        {confirmation?.status === "rejected" && (
          <label className="mt-4 block font-semibold text-[#0B2A4A]">
            Rejection reason
            <textarea
              required
              rows={4}
              maxLength={2000}
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              className="mt-2 block w-full rounded-xl border border-slate-300 p-3 font-normal focus-visible:outline-2"
            />
            <span className="mt-1 block text-xs font-normal text-slate-600">This reason will be included in the email to the submitter.</span>
          </label>
        )}
        {confirmation?.status === "accepted" && (
          <p className="mt-2">The system will send an acceptance email to the address on the submission.</p>
        )}
      </ConfirmationDialog>
      <Link href="/" className="inline-block text-sm font-semibold underline">Symposium homepage</Link>
    </section>
  );
}

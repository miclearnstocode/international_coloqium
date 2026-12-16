"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FaCalendarAlt, FaCheck, FaChevronDown, FaClock, FaExternalLinkAlt, FaFileAlt, FaFolderOpen, FaInbox, FaInfoCircle, FaListUl, FaSearch, FaTimes } from "react-icons/fa";
import { useRef, useState } from "react";
import { apiFetch } from "@/app/lib/api";
import ConfirmationDialog from "../ConfirmationDialog";
import TrackChangePanel from "./TrackChangePanel";
import { trackChangeStatus } from "@/app/lib/trackChanges";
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

const statusIcons = { pending: FaClock, accepted: FaCheck, rejected: FaTimes };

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
  const [filter, setFilter] = useState<StatusFilter>("all");
  const [date, setDate] = useState("");
  const [saving, setSaving] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [openSubmissionId, setOpenSubmissionId] = useState<number | null>(null);
  const [confirmation, setConfirmation] = useState<{ submission: Submission; status: Decision } | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const previewDialog = useRef<HTMLDialogElement>(null);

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
        setError("The submission is rejected, but the email could not be sent.");
      } else if (data.rejection_email === "sent") {
        setMessage("Submission rejected and notification email sent.");
      } else if (data.acceptance_email === "pending") {
        setError("The submission is accepted, but the email could not be sent.");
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
    if (!item.assigned || item.status !== "pending") return null;
    return (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setConfirmation({ submission: item, status: "accepted" })} disabled={saving !== null} className="rounded-lg bg-green-700 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#1F510A] disabled:opacity-60">Accept</button>
        <button type="button" onClick={() => { setRejectionReason(""); setConfirmation({ submission: item, status: "rejected" }); }} disabled={saving !== null} className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-50 disabled:opacity-60">Reject</button>
        {saving === item.id && <span role="status" className="self-center text-xs text-zinc-600">Saving decision…</span>}
      </div>
    );
  }

  const openSubmission = submissions.find((item) => item.id === openSubmissionId);
  const query = search.trim().toLowerCase();
  const dates = [...new Set(submissions.flatMap(({ created_at }) => created_at ? [created_at.slice(0, 10)] : []))].sort().reverse();
  const matching = submissions.filter((item) =>
    (!date || item.created_at?.slice(0, 10) === date) &&
    [item.research_title, item.author, item.university_agency, item.selected_track, item.specific_track]
      .some((value) => value?.toLowerCase().includes(query))
  );

  const counts = { all: matching.length, pending: 0, accepted: 0, rejected: 0 };
  for (const { status } of matching) {
    if (status === "pending" || status === "accepted" || status === "rejected") counts[status] += 1;
  }
  const visible = filter === "all" ? matching : matching.filter((item) => item.status === filter);
  const showActions = visible.some((item) => item.assigned && item.status === "pending");
  const notifications = submissions.flatMap((submission) =>
    submission.track_changes.filter((change) => change.decided_at).map((change) => ({ submission, change })),
  ).sort((a, b) => (b.change.decided_at ?? "").localeCompare(a.change.decided_at ?? ""));

  return (
    <section id="submissions" className="space-y-4 rounded-[1.75rem] border border-[#0A2540]/10 bg-white p-4 shadow-sm sm:p-5" aria-labelledby="submissions-heading">
      <header className="flex items-center gap-3 sm:gap-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#0A2540] text-lg text-white"><FaListUl aria-hidden /></span>
        <div>
          <h2 id="submissions-heading" className="text-2xl font-bold tracking-tight">Submissions</h2>
          <p className="text-sm text-slate-600">Review abstracts in your assigned scientific track.</p>
        </div>
      </header>
      {notifications.length > 0 && (
        <section id="track-change-notifications" className="rounded-xl border border-sky-200 bg-sky-50 p-4 print:hidden" aria-labelledby="track-change-notifications-heading">
          <h3 id="track-change-notifications-heading" className="font-bold">Track-change notifications</h3>
          <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto text-sm" aria-live="polite">
            {notifications.map(({ submission, change }) => (
              <li key={change.id} className="flex flex-wrap items-baseline gap-x-2">
                <strong>{trackChangeStatus[change.status]}</strong>
                <button type="button" className="text-left font-semibold underline" onClick={() => openAbstract(submission)}>
                  {submission.research_title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {loaded && (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center print:hidden">
          <div className="relative min-w-0 flex-1 sm:min-w-48">
            <FaSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#0A2540]/45" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search submissions…"
              aria-label="Search submissions"
              className="w-full rounded-lg border border-[#0A2540]/15 py-2.5 pr-4 pl-10 text-sm placeholder:text-slate-500 focus:border-[#0A2540] focus:outline-2 focus:outline-[#4FC3F7]/40"
            />
          </div>
          <div role="group" aria-label="Filter submissions by status" className="grid grid-cols-2 gap-1 rounded-lg bg-[#F2F9FF] p-1 sm:flex sm:flex-wrap">
            {filters.map(({ value, label }) => (
              <button
                type="button"
                key={value}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
                className="inline-flex items-center justify-center gap-2 rounded-full px-3 py-2 text-sm font-semibold whitespace-nowrap text-[#0A2540] transition-colors hover:bg-white focus-visible:outline-2 aria-pressed:bg-[#0A2540] aria-pressed:text-white aria-pressed:hover:bg-[#0A2540]"
              >
                {label}
                <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${value === "all" ? "bg-white text-[#0A2540]" : statusStyles[value]}`}>{counts[value]}</span>
              </button>
            ))}
          </div>
          <div className="relative self-start sm:self-auto">
            <FaCalendarAlt aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
            <select aria-label="Filter by submission date" value={date} onChange={(event) => setDate(event.target.value)}
              className="w-full appearance-none rounded-xl border border-[#0A2540]/15 bg-white py-2.5 pr-9 pl-9 text-sm font-medium focus-visible:outline-2">
              <option value="">Filter by date</option>
              {dates.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
            <FaChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-3 -translate-y-1/2" />
          </div>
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
      {notifications.length > 0 && (
        <section id="track-change-notifications" className="rounded-xl border border-sky-200 bg-sky-50 p-4 print:hidden" aria-labelledby="track-change-notifications-heading">
          <h3 id="track-change-notifications-heading" className="font-bold">Track-change notifications</h3>
          <ul className="mt-2 max-h-48 space-y-2 overflow-y-auto text-sm" aria-live="polite">
            {notifications.map(({ submission, change }) => (
              <li key={change.id} className="flex flex-wrap items-baseline gap-x-2">
                <strong>{trackChangeStatus[change.status]}</strong>
                <button type="button" className="text-left font-semibold underline" onClick={() => openAbstract(submission)}>
                  {submission.research_title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {loaded && (
        <div
          role="region"
          aria-label="Submission list"
          tabIndex={0}
          className="max-h-[65dvh] overflow-auto overscroll-contain rounded-xl border border-[#0A2540]/10 bg-white shadow-sm focus-visible:outline-2 focus-visible:outline-[#0A2540] print:max-h-none print:overflow-visible print:border-0 print:shadow-none"
        >
          <table className={`w-full text-left text-sm ${showActions ? "min-w-[52rem]" : "min-w-[40rem]"}`}>
            <thead className="sticky top-0 z-10 bg-[#F2F9FF] text-[#0A2540] print:static">
              <tr>
                {["Title", "Author", "Type", "Status", "Date", ...(showActions ? ["Actions"] : [])].map((label) => (
                  <th key={label} scope="col" className="border-b border-[#0A2540]/10 px-4 py-3 font-semibold">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0A2540]/10">
              {visible.length === 0 && (
                <tr>
                  <td colSpan={showActions ? 6 : 5} className="py-10 text-center text-zinc-500">
                    <FaInbox aria-hidden="true" className="mx-auto mb-3 text-3xl text-zinc-300" />
                    No submissions found.
                  </td>
                </tr>
              )}
              {visible.map((item) => {
                const StatusIcon = statusIcons[item.status as keyof typeof statusIcons];
                return (
                  <tr
                    key={item.id}
                    onClick={(event) => {
                      if (event.target instanceof Element && event.target.closest("button, a, input")) return;
                      openAbstract(item);
                    }}
                    className="cursor-pointer align-top hover:bg-[#F2F9FF]/65 focus-within:bg-[#F2F9FF]/65"
                  >
                    <th scope="row" className="w-[36%] px-4 py-3 font-medium">
                      <div className="flex items-start gap-3">
                      <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full bg-[#F2F9FF] text-[#0A2540]"><FaFileAlt aria-hidden /></span>
                      <div className="min-w-0">
                      <button
                        type="button"
                        aria-haspopup="dialog"
                        onClick={() => openAbstract(item)}
                        className="wrap-break-word rounded-sm text-left leading-5 hover:underline focus-visible:outline-2"
                      >
                        {item.research_title}
                      </button>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {[item.selected_track, item.specific_track].filter(Boolean).map((track, index) => (
                          <span key={index} className="rounded-full bg-[#F2F9FF] px-2 py-0.5 text-xs font-normal text-[#0A2540]">{track}</span>
                        ))}
                      </div>
                      </div>
                      </div>
                    </th>
                    <td className="w-[30%] px-4 py-3 text-slate-700">
                      <p className="font-semibold text-[#0A2540]">{item.author}</p>
                      <p className="mt-1 text-xs leading-4 text-slate-600">{item.university_agency}</p>
                    </td>
                    <td className="px-4 py-3 capitalize">
                      {item.presentation_type ? <span className="inline-block rounded-full bg-[#F2F9FF] px-3 py-1 text-xs font-medium">{item.presentation_type}</span> : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${statusStyles[item.status] ?? "bg-zinc-100 text-zinc-700"}`}>
                        {StatusIcon && <StatusIcon aria-hidden />}
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-2 text-xs text-slate-700">
                        <FaCalendarAlt aria-hidden className="text-slate-500" />{item.created_at?.slice(0, 10) ?? "—"}
                      </span>
                    </td>
                    {showActions && <td className="px-4 py-3">{renderReviewActions(item)}</td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <dialog
        ref={previewDialog}
        aria-labelledby="abstract-file-title"
        onClose={(event) => { if (event.target === event.currentTarget) setOpenSubmissionId(null); }}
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
                  <TrackChangePanel key={openSubmission.id} submission={openSubmission} refresh={refresh}>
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
                  </TrackChangePanel>
                </div>

                {openSubmission.assigned && <section className="flex min-h-0 min-w-0 flex-col rounded-xl border border-[#4FC3F7]/30 bg-[#F2F9FF] p-3 shadow-sm lg:overflow-hidden">
                  <h4 className="flex shrink-0 items-center gap-2 border-b border-[#4FC3F7]/20 pb-2 text-sm font-bold tracking-wide text-[#1D3D6D] uppercase">
                    <FaFileAlt aria-hidden="true" /> Abstract PDF Viewer
                  </h4>
                  <AbstractPreview submission={openSubmission} />
                </section>}
              </div>
            </div>
          ) : (
            <p className="flex-1 p-5 text-sm text-zinc-600">This submission is no longer available in the review queue.</p>
          )}
          <footer className="shrink-0 border-t border-zinc-200 bg-white px-5 py-4 shadow-[0_-4px_12px_rgba(0,0,0,0.04)] sm:px-6">
            {error && <p role="alert" className="mb-3 text-sm text-rose-800">{error}</p>}
            {message && <p role="status" className="mb-3 text-sm text-[#28650C]">{message}</p>}
            <div className="flex flex-wrap items-center gap-3">
              {openSubmission && renderReviewActions(openSubmission)}
              <button type="button" onClick={() => previewDialog.current?.close()} className="ml-auto rounded-lg bg-zinc-100 px-4 py-2 text-sm font-semibold hover:bg-zinc-200 focus-visible:outline-2">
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
      <div className="rounded-xl bg-[#F2F9FF] px-4 py-3">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-[#0A2540] underline underline-offset-2">
          <FaInfoCircle aria-hidden className="text-base" /> Symposium homepage <FaExternalLinkAlt aria-hidden className="size-3" />
        </Link>
      </div>
    </section>
  );
}

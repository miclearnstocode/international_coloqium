"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "@/app/lib/api";
import { trackChangeStatus, type TrackChange } from "@/app/lib/trackChanges";

type MasterTrackChange = TrackChange & { research_title: string; evaluator_name: string | null };
type StatusFilter = "all" | TrackChange["status"];
const action = "rounded-lg border border-slate-300 px-3 py-2 font-semibold hover:bg-slate-50 disabled:opacity-50";

function SuggestedClassification({ label, original, proposed, emphasize }: {
  label: string;
  original: string;
  proposed: string;
  emphasize: boolean;
}) {
  if (original === proposed) {
    return <div><dt className="font-semibold">{label}</dt><dd className="mt-1">{original}</dd></div>;
  }

  return (
    <div className="min-w-0 space-y-1">
      <dt className="font-semibold">{label}</dt>
      <dd className="wrap-break-word text-slate-700">
        <span className="mr-2 text-xs font-semibold">Original</span>
        {emphasize ? <s>{original}</s> : original}
      </dd>
      <dd className="wrap-break-word rounded-md bg-slate-50 px-2 py-1.5">
        <span className="mr-2 text-xs font-semibold">Suggested</span>
        {emphasize ? <mark className="rounded bg-[#E9F5E1] px-1 font-semibold text-[#25570B]">{proposed}</mark> : proposed}
      </dd>
    </div>
  );
}

export default function TrackChangeRequests({ refreshSubmissions, submissionId }: {
  refreshSubmissions?: () => void;
  submissionId?: number;
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");
  const [changes, setChanges] = useState<MasterTrackChange[]>([]);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState<number | null>(null);
  const [loadError, setLoadError] = useState("");
  const [decisionError, setDecisionError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let inFlight = false;
    async function load() {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const response = await apiFetch("/api/master/track-changes", { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.detail || "Could not load track-change requests.");
        if (controller.signal.aborted) return;
        const rows: MasterTrackChange[] = data.changes;
        setChanges(submissionId === undefined ? rows : rows.filter((change) => change.submission_id === submissionId));
        setLoadError("");
      } catch (err) {
        if (!controller.signal.aborted) setLoadError(err instanceof Error ? err.message : "Could not load track-change requests.");
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    const interval = window.setInterval(load, 5000);
    document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", load);
    };
  }, [attempt, submissionId]);

  async function decide(change: MasterTrackChange, decision: "approved" | "rejected") {
    setSaving(change.id);
    setDecisionError("");
    try {
      const response = await apiFetch("/api/master/submissions/" + change.submission_id + "/track-changes/" + change.id, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not save the decision.");
      setChanges((items) => items.map((item) => item.id === change.id ? { ...item, ...data } : item));
      refreshSubmissions?.();
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : "Could not save the decision.");
    } finally {
      setSaving(null);
      setAttempt((previous) => previous + 1);
    }
  }

  function renderRequest(change: MasterTrackChange) {
    return (
      <li key={change.id} className="space-y-3 rounded-xl border border-slate-200 p-4 text-sm">
        <div>
          {submissionId === undefined && <h4 className="wrap-break-word text-base font-semibold">{change.research_title}</h4>}
          <p>{trackChangeStatus[change.status]} · Suggested by {change.evaluator_name || "Evaluator"}</p>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          <SuggestedClassification label="Track" original={change.original_track} proposed={change.proposed_track} emphasize={change.status !== "rejected"} />
          <SuggestedClassification label="Sub-track" original={change.original_sub_track} proposed={change.proposed_sub_track} emphasize={change.status !== "rejected"} />
          <div className="sm:col-span-2"><dt className="font-semibold">Evaluator’s reason</dt><dd className="wrap-break-word whitespace-pre-wrap">{change.reason}</dd></div>
        </dl>
        {change.status === "pending" && (
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={saving !== null} onClick={() => void decide(change, "approved")} className={action + " text-green-800"}>Approve and email submitter</button>
            <button type="button" disabled={saving !== null} onClick={() => void decide(change, "rejected")} className={action + " text-rose-800"}>Reject request</button>
          </div>
        )}
        {change.email_status === "sent" && <p>Email sent.</p>}
        {change.email_status === "pending" && (
          <div className="flex flex-wrap items-center gap-2">
            <p>Submitter email is pending.</p>
            <button type="button" disabled={saving !== null} onClick={() => void decide(change, "approved")} className={action}>Retry email</button>
          </div>
        )}
        {saving === change.id && <p role="status">Saving…</p>}
      </li>
    );
  }

  const query = search.trim().toLowerCase();
  const visible = changes.filter((change) => {
    const matchesStatus = submissionId !== undefined || statusFilter === "all" || change.status === statusFilter;
    return matchesStatus && [
      change.research_title, change.evaluator_name, change.original_track, change.original_sub_track,
      change.proposed_track, change.proposed_sub_track,
    ].some((value) => value?.toLowerCase().includes(query));
  });
  const pending = visible.filter((change) => change.status === "pending");
  const completed = visible.filter((change) => change.status !== "pending");

  if (submissionId !== undefined && changes.length === 0 && !loadError) return null;

  return (
    <section aria-labelledby="track-change-requests" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 id="track-change-requests" className="text-xl font-bold">Track-change requests</h2>
      {loading && <p role="status">Loading requests…</p>}
      {loadError && <p role="alert" className="text-rose-800">{loadError}</p>}
      {decisionError && <p role="alert" className="text-rose-800">{decisionError}</p>}
      {submissionId === undefined && (
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
          <label className="grid gap-1 text-sm font-semibold">
            Search requests
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search title, evaluator, track, or sub-track"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-normal"
            />
          </label>
          <label className="grid gap-1 text-sm font-semibold">
            Status
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal"
            >
              <option value="all">All</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>
        </div>
      )}
      {submissionId === undefined && !loading && !loadError && visible.length === 0 && (
        <p role="status" className="text-sm">{query ? "No requests match your search." : statusFilter === "all" ? "No track-change requests yet." : `No ${statusFilter} requests.`}</p>
      )}
      {visible.length > 0 && (
        <div
          role={submissionId === undefined ? "region" : undefined}
          aria-label={submissionId === undefined ? "Track-change request list" : undefined}
          tabIndex={submissionId === undefined ? 0 : undefined}
          className={submissionId === undefined
            ? "max-h-[65dvh] space-y-4 overflow-y-auto rounded-lg pr-2 [scrollbar-gutter:stable] focus-visible:outline-2 print:max-h-none print:overflow-visible"
            : "space-y-4"}
        >
          {pending.length > 0 && (
            <section aria-label="Pending requests">
              <h3 className="mb-2 font-semibold">Pending requests ({pending.length})</h3>
              <ul className="space-y-3">{pending.map(renderRequest)}</ul>
            </section>
          )}
          {completed.length > 0 && (
            <section aria-label="Completed requests">
              <h3 className="mb-2 font-semibold">{submissionId !== undefined || statusFilter === "all" ? "Completed" : trackChangeStatus[statusFilter]} requests ({completed.length})</h3>
              <ul className="space-y-3">{completed.map(renderRequest)}</ul>
            </section>
          )}
        </div>
      )}
    </section>
  );
}


"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { FaFileAlt, FaPen, FaTimes } from "react-icons/fa";
import trackData from "@/backend/scientific_tracks.json";
import { apiFetch } from "@/app/lib/api";
import { trackChangeStatus, type TrackChange } from "@/app/lib/trackChanges";
import type { Submission } from "../useEvaluatorSubmissions";

const tracks: Record<string, string[]> = trackData;
const field = "block w-full rounded-lg border border-zinc-300 bg-white px-3 py-2";

export default function TrackChangePanel({ submission, refresh, children }: {
  submission: Submission;
  refresh: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const requestDialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const historyId = useId();
  const [showRequestCard, setShowRequestCard] = useState(false);
  const [track, setTrack] = useState(submission.selected_track in tracks ? submission.selected_track : "");
  const [subTrack, setSubTrack] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [submittedChange, setSubmittedChange] = useState<TrackChange | null>(null);
  const serverChanges = submission.track_changes;
  const changes = submittedChange && !serverChanges.some(({ id }) => id === submittedChange.id)
    ? [submittedChange, ...serverChanges]
    : serverChanges;
  const pending = changes.some((change) => change.status === "pending");
  const canSuggest = submission.assigned && submission.status === "pending" && !pending;
  const buttonLabel = pending ? "Track Suggested" : canSuggest ? "Change track" : "View track request";

  async function suggest(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await apiFetch("/api/evaluator/submissions/" + submission.id + "/track-changes", {
        method: "POST",
        body: JSON.stringify({ track, sub_track: subTrack, reason }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not send your suggestion.");
      dialog.current?.close();
      setSubTrack("");
      setReason("");
      setSubmittedChange(data);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send your suggestion.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <section className="rounded-xl border border-zinc-200 bg-white p-3 shadow-sm">
        <header className="mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-2">
          <h4 className="flex items-center gap-2 text-xs font-bold tracking-widest text-zinc-600 uppercase">
            <FaFileAlt aria-hidden className="text-[#28650C]" /> General information
          </h4>
          {(canSuggest || changes.length > 0) && (
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => {
                if (canSuggest) {
                  dialog.current?.showModal();
                } else {
                  setShowRequestCard(true);
                  requestDialog.current?.showModal();
                }
              }}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#0A2540] hover:border-[#76B947] hover:bg-[#F8FBF5] focus-visible:outline-2 focus-visible:outline-offset-2"
            >
              <FaPen aria-hidden className="size-3" />
              {buttonLabel}
            </button>
          )}
        </header>
        {children}
        {canSuggest && changes.length > 0 && (
          <button
            type="button"
            aria-haspopup="dialog"
            className="mt-2 text-sm font-semibold underline"
            onClick={() => {
              setShowRequestCard(true);
              requestDialog.current?.showModal();
            }}
          >
            View past track requests
          </button>
        )}
      </section>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        onCancel={(event) => { if (saving) event.preventDefault(); }}
        onClose={() => setError("")}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white text-[#0A2540] shadow-2xl backdrop:bg-black/50"
      >
        <header className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-[#F8FBF5] px-5 py-4">
          <h4 id={titleId} className="flex items-center gap-2 text-lg font-bold">
            <FaPen aria-hidden className="size-4 text-[#28650C]" />
            Change track
          </h4>
          <button type="button" aria-label="Close track request" disabled={saving} onClick={() => dialog.current?.close()} className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2 disabled:opacity-50">
            <FaTimes aria-hidden />
          </button>
        </header>
        {canSuggest && (
          <form onSubmit={suggest} className="space-y-4 p-5 text-sm">
            <p className="text-slate-600">Suggest a track and sub-track for the master to review.</p>
            {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-rose-800">{error}</p>}
            <div className="grid gap-3">
              <label className="min-w-0 space-y-1 font-semibold">
                <span>Proposed track</span>
                <select className={field} value={track} required onChange={(event) => {
                  setTrack(event.target.value);
                  setSubTrack("");
                }}>
                  <option value="">Choose a track</option>
                  {Object.keys(tracks).map((name) => <option key={name}>{name}</option>)}
                </select>
              </label>
              <label className="min-w-0 space-y-1 font-semibold">
                <span>Proposed sub-track</span>
                <select className={field} value={subTrack} required disabled={!track} onChange={(event) => setSubTrack(event.target.value)}>
                  <option value="">Choose a sub-track</option>
                  {tracks[track]?.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
              </label>
            </div>
            <label className="block space-y-1 font-semibold">
              <span>Reason for suggesting this change</span>
              <textarea className={field} rows={3} required maxLength={2000} value={reason} onChange={(event) => setReason(event.target.value)} />
            </label>
            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={saving || !canSuggest || !reason.trim()} className="rounded-lg bg-[#0A2540] px-3 py-2 font-semibold text-white disabled:opacity-50">{saving ? "Sending…" : "Send request"}</button>
              <button type="button" disabled={saving} onClick={() => dialog.current?.close()} className="rounded-lg bg-zinc-100 px-3 py-2 font-semibold">Cancel</button>
            </div>
          </form>
        )}
      </dialog>
      <dialog
        ref={requestDialog}
        aria-labelledby={historyId}
        onClose={() => setShowRequestCard(false)}
        className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-zinc-200 bg-white text-[#0A2540] shadow-2xl backdrop:bg-black/50"
      >
        <header className="flex items-center justify-between gap-3 border-b border-zinc-200 bg-[#F8FBF5] px-5 py-4">
          <h4 id={historyId} className="text-lg font-bold">Track-change requests</h4>
          <button type="button" aria-label="Close track requests" onClick={() => requestDialog.current?.close()} className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2">
            <FaTimes aria-hidden />
          </button>
        </header>
        {showRequestCard && changes.length > 0 && (
          <section className="m-5 space-y-2 rounded-xl border border-zinc-200 bg-white p-3 text-sm">
            <ul className="space-y-3">
              {changes.map((change) => (
                <li key={change.id} className="space-y-1 rounded-lg bg-slate-50 p-3">
                  <p className="font-semibold">{trackChangeStatus[change.status]}</p>
                  <p>{change.proposed_track} · {change.proposed_sub_track}</p>
                  <p className="wrap-break-word whitespace-pre-wrap text-slate-600">{change.reason}</p>
                </li>
              ))}
            </ul>
            {!submission.assigned && <p>This submission has moved out of your assigned review queue.</p>}
          </section>
        )}
      </dialog>
    </>
  );
}


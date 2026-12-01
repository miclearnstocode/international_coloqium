"use client";

import Link from "next/link";
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  FaHome,
  FaRegListAlt,
  FaRegNewspaper,
  FaPencilAlt,
  FaPlus,
  FaTrash,
  FaUndo,
  FaSearch,
  FaCalendarAlt,
  FaMapMarkerAlt,
  FaExclamationTriangle,
  FaChevronDown,
  FaChevronUp,
  FaEye,
  FaEyeSlash,
  FaCopy,
  FaClock,
} from "react-icons/fa";

import { Sidebar } from "@/app/admin/admin-components/Sidebar";
import { AdminHeader } from "@/app/admin/admin-components/AdminHeader";
import { useConfirm } from "@/app/admin/admin-components/useConfirm";
import { apiFetch } from "../../lib/api";

// ── Event type ──
type EventItem = {
  id: string; 
  title: string;
  description: string;
  date: string;
  endDate?: string;
  submissionDeadline?: string; // <--- Added
  isSubmissionOpen: boolean;   // <--- Added
  location: string;
  category: string;
  status: "Draft" | "Published";
  featured: boolean;
};

const cryptoId = () =>
  `evt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

const isRealId = (id: string) => /^\d+$/.test(id);

const normalizeEvent = (item: Record<string, unknown>): EventItem => ({
  id:
    item.id !== undefined && item.id !== null
      ? String(item.id)
      : cryptoId(),
  title: typeof item.title === "string" ? item.title : "",
  description: typeof item.description === "string" ? item.description : "",
  date: typeof item.date === "string" ? item.date : "",
  endDate: typeof item.endDate === "string" ? item.endDate : "",
  submissionDeadline: typeof item.submission_deadline === "string" ? item.submission_deadline : "", // <--- Added
  isSubmissionOpen: item.is_submission_open !== false, // Default to true if undefined
  location: typeof item.location === "string" ? item.location : "",
  category: typeof item.category === "string" ? item.category : "Announcement",
  status: item.status === "Published" ? "Published" : "Draft",
  featured: !!item.featured,
});

const createBlankEvent = (): EventItem => ({
  id: cryptoId(),
  title: "",
  description: "",
  date: new Date().toISOString().split("T")[0],
  endDate: "",
  submissionDeadline: "", // <--- Added
  isSubmissionOpen: true, // <--- Added
  location: "",
  category: "Announcement",
  status: "Draft",
  featured: false,
});

export default function AdminNewsEvents() {
  const { confirm, ConfirmDialogHost } = useConfirm();

  // ── State ──
  const [events, setEvents] = useState<EventItem[]>([]);
  const [pristineEvents, setPristineEvents] = useState<EventItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isLoadingContent, setIsLoadingContent] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [statusFilter, setStatusFilter] = useState<
    "All" | "Draft" | "Published"
  >("All");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // ── Load from DB ──
  useEffect(() => {
    let cancelled = false;

    const loadEvents = async () => {
      setIsLoadingContent(true);
      setSaveError(null);

      try {
        const token =
          typeof window !== "undefined"
            ? localStorage.getItem("access_token")
            : null;

        const res = await apiFetch("/api/admin/events", {
          method: "GET",
          headers: {
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });

        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(
            errBody.detail || `Failed to load events (${res.status})`
          );
        }

        const dbEvents: Record<string, unknown>[] = await res.json();
        const normalized = dbEvents.map(normalizeEvent);

        if (!cancelled) {
          setEvents(normalized);
          setPristineEvents(JSON.parse(JSON.stringify(normalized)));
        }
      } catch (err) {
        console.error("[AdminNewsEvents] Failed to load events:", err);
        if (!cancelled) {
          setSaveError((err instanceof Error && err.message) || "Failed to load events.");
          setEvents([]);
          setPristineEvents([]);
        }
      } finally {
        if (!cancelled) setIsLoadingContent(false);
      }
    };

    loadEvents();
    return () => {
      cancelled = true;
    };
  }, []);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(pristineEvents) !== JSON.stringify(events),
    [events, pristineEvents]
  );

  // ── Event CRUD (all local — persisted only on Save) ──
  const handleAddEvent = () => {
    const newEvent = createBlankEvent();
    setEvents((prev) => [newEvent, ...prev]);
    setExpandedId(newEvent.id);
  };

  const handleEventChange = (eventId: string, patch: Partial<EventItem>) => {
    setEvents((prev) =>
      prev.map((it) => (it.id === eventId ? { ...it, ...patch } : it))
    );
  };

  const handleDeleteEvent = async (eventId: string) => {
    const evt = events.find((e) => e.id === eventId);
    const ok = await confirm({
      title: "Delete this event?",
      message: `"${evt?.title || "This event"}" will be removed. You'll still need to click Save to persist the change.`,
      confirmLabel: "Yes, Delete",
      cancelLabel: "Cancel",
      variant: "warning",
    });
    if (!ok) return;
    setEvents((prev) => prev.filter((it) => it.id !== eventId));
    if (expandedId === eventId) setExpandedId(null);
  };

  const handleDuplicateEvent = (eventId: string) => {
    const evt = events.find((e) => e.id === eventId);
    if (!evt) return;
    const clone: EventItem = {
      ...evt,
      id: cryptoId(),
      title: `${evt.title} (Copy)`,
      status: "Draft",
      featured: false,
    };
    setEvents((prev) => {
      const idx = prev.findIndex((it) => it.id === eventId);
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
    setExpandedId(clone.id);
  };

  const handleMoveEvent = (eventId: string, direction: -1 | 1) => {
    setEvents((prev) => {
      const idx = prev.findIndex((it) => it.id === eventId);
      const newIdx = idx + direction;
      if (idx < 0 || newIdx < 0 || newIdx >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[newIdx]] = [next[newIdx], next[idx]];
      return next;
    });
  };

  // ── Actual DB save ──
  const performSave = useCallback(async () => {
    setIsSaving(true);
    setSaveError(null);

    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("access_token")
          : null;
      if (!token) throw new Error("Not authenticated. Please log in again.");

      const payload = {
        events: events.map((e) => ({
          ...(isRealId(e.id) ? { id: Number(e.id) } : {}),
          title: e.title,
          description: e.description,
          date: e.date,
          endDate: e.endDate || "",
          submissionDeadline: e.submissionDeadline || "", // <--- Added
          isSubmissionOpen: e.isSubmissionOpen,           // <--- Added
          location: e.location,
          category: e.category,
          status: e.status,
          featured: e.featured,
        })),
      };

      const res = await apiFetch("/api/admin/events/bulk-save", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to save events");
      }

      const data: { events: Record<string, unknown>[] } = await res.json();
      const saved = (data.events || []).map(normalizeEvent);

      setEvents(saved);
      setPristineEvents(JSON.parse(JSON.stringify(saved)));
    } catch (err) {
      console.error("[AdminNewsEvents] Save failed:", err);
      setSaveError((err instanceof Error && err.message) || "Save failed. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [events]);

  const handleSave = useCallback(async () => {
    const total = events.length;
    const drafts = events.filter((e) => e.status === "Draft").length;
    const published = total - drafts;

    const ok = await confirm({
      title: "Save News & Events changes?",
      message: (
        <>
          You&apos;re about to save <strong>{total}</strong> event
          {total === 1 ? "" : "s"} (<strong>{published}</strong> published,{" "}
          <strong>{drafts}</strong> draft) to the live site. Visitors will see
          published events immediately.
        </>
      ),
      confirmLabel: "Yes, Save",
      cancelLabel: "Keep editing",
      variant: "primary",
    });

    if (!ok) return;
    await performSave();
  }, [confirm, events, performSave]);

  const handleDiscard = async () => {
    const ok = await confirm({
      title: "Discard unsaved changes?",
      message:
        "All changes made since the last save will be lost. This action cannot be undone.",
      confirmLabel: "Yes, Discard",
      cancelLabel: "Keep editing",
      variant: "warning",
    });
    if (!ok) return;
    setEvents(JSON.parse(JSON.stringify(pristineEvents)));
    setSaveError(null);
    setExpandedId(null);
  };

  // ── Filtered events ──
  const filteredEvents = useMemo(() => {
    return events.filter((e) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        e.title.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.location.toLowerCase().includes(q);
      const matchesCategory =
        categoryFilter === "All" || e.category === categoryFilter;
      const matchesStatus = statusFilter === "All" || e.status === statusFilter;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [events, searchQuery, categoryFilter, statusFilter]);

  const categories = useMemo(
    () =>
      Array.from(new Set(events.map((e) => e.category).filter(Boolean))).sort(),
    [events]
  );

  const counts = useMemo(
    () => ({
      total: events.length,
      published: events.filter((e) => e.status === "Published").length,
      draft: events.filter((e) => e.status === "Draft").length,
    }),
    [events]
  );

  // ── Render ──
  return (
    <div className="flex min-h-screen bg-[#fdfdfe] font-sans text-[#111a31]">
      <div className="hidden md:block"><Sidebar /></div>

      <main className="flex min-w-0 flex-1 flex-col md:ml-64">
        <AdminHeader />

        <div className="mx-auto w-full max-w-[1700px] px-4 py-6 sm:px-7 xl:px-9 xl:py-8">
          <div className="mb-6">
            <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-3 text-sm font-medium text-slate-600">
              <Link href="/dashboard" aria-label="Dashboard" className="rounded text-slate-500 hover:text-blue-700">
                <FaHome aria-hidden className="size-5" />
              </Link>
              <span aria-hidden>/</span>
              <span aria-current="page">News &amp; Events</span>
            </nav>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-3xl leading-tight font-bold tracking-tight text-[#0c1429] xl:text-4xl">
                  News &amp; Events
                </h1>
                <p className="mt-1.5 text-sm text-slate-600 xl:text-base">
                  Organize, add and update news and events to keep your community informed.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {hasUnsavedChanges && (
                  <button
                    type="button"
                    onClick={handleDiscard}
                    disabled={isSaving}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                  >
                    <FaUndo aria-hidden /> Discard
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!hasUnsavedChanges || isSaving}
                  className="inline-flex min-h-11 items-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-[#111a31] shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-500"
                >
                  <FaRegListAlt aria-hidden className="size-4 text-slate-500" />
                  {isSaving ? "Saving…" : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={handleAddEvent}
                  className="inline-flex min-h-11 items-center gap-2.5 rounded-xl bg-green-600 px-4 text-sm font-semibold text-white shadow-sm hover:bg-green-700"
                >
                  <FaPlus aria-hidden className="size-4" /> Add Event
                </button>
              </div>
            </div>
          </div>

          {/* ── Error banner ── */}
          {saveError && (
            <div role="alert" className="mb-6 flex items-start gap-3 bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 text-sm">
              <FaExclamationTriangle className="mt-0.5 shrink-0" />
              <div>
                <p className="font-semibold">Error</p>
                <p>{saveError}</p>
              </div>
            </div>
          )}

          {/* ── Unsaved banner ── */}
          {hasUnsavedChanges && (
            <div className="mb-6 flex items-center gap-3 bg-yellow-50 border border-yellow-200 text-yellow-800 rounded-lg px-4 py-2 text-xs">
              <span className="w-2 h-2 rounded-full bg-yellow-500 animate-pulse" />
              You have unsaved changes.
            </div>
          )}

          {isLoadingContent ? (
            <div role="status" className="flex items-center justify-center py-24 text-sm text-slate-600">
              Loading events…
            </div>
          ) : (
            <>
              <div className="mb-6 grid gap-3 lg:grid-cols-3 xl:gap-4">
                <StatCard label="Total Events" value={counts.total} accent="blue" />
                <StatCard label="Published" value={counts.published} accent="green" />
                <StatCard label="Drafts" value={counts.draft} accent="amber" />
              </div>

              <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
                <div className="relative min-w-full flex-1 lg:min-w-60">
                  <FaSearch aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-500" />
                  <input
                    type="search"
                    aria-label="Search events by title, description, or location"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search events by title, description, or location…"
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-10 text-sm placeholder:text-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                </div>

                <div className="relative">
                  <select
                    aria-label="Event category"
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    className="h-11 max-w-52 appearance-none rounded-xl border border-slate-200 bg-white pr-9 pl-3.5 text-sm font-medium focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  >
                    <option value="All">All Categories</option>
                    {categories.map((category) => (
                      <option key={category} value={category}>{category}</option>
                    ))}
                  </select>
                  <FaChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3.5 size-3 -translate-y-1/2 text-slate-600" />
                </div>

                <div role="group" aria-label="Event status" className="flex items-center rounded-full bg-slate-100 p-0.5">
                  {(["All", "Published", "Draft"] as const).map((status) => (
                    <button
                      type="button"
                      key={status}
                      aria-pressed={statusFilter === status}
                      onClick={() => setStatusFilter(status)}
                      className={statusFilter === status
                        ? "rounded-full bg-blue-100 px-3 py-2 text-sm font-semibold text-blue-700"
                        : "rounded-full px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900"}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              {/* ── Events list ── */}
              <div className="space-y-4">
                {filteredEvents.length === 0 ? (
                  <div className="text-center text-gray-400 text-sm py-20 border-2 border-dashed border-gray-200 rounded-xl bg-white">
                    {events.length === 0 ? (
                      <>
                        <p className="mb-3">No events yet.</p>
                        <button
                          onClick={handleAddEvent}
                          className="inline-flex items-center gap-2 bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg text-sm font-medium"
                        >
                          <FaPlus /> Create your first event
                        </button>
                      </>
                    ) : (
                      "No events match your filters."
                    )}
                  </div>
                ) : (
                  filteredEvents.map((evt) => {
                    const realIndex = events.findIndex((x) => x.id === evt.id);
                    return (
                      <EventCard
                        key={evt.id}
                        event={evt}
                        index={realIndex}
                        total={events.length}
                        expanded={expandedId === evt.id}
                        onToggleExpand={() =>
                          setExpandedId((cur) =>
                            cur === evt.id ? null : evt.id
                          )
                        }
                        onChange={(patch) => handleEventChange(evt.id, patch)}
                        onDelete={() => handleDeleteEvent(evt.id)}
                        onDuplicate={() => handleDuplicateEvent(evt.id)}
                        onMoveUp={() => handleMoveEvent(evt.id, -1)}
                        onMoveDown={() => handleMoveEvent(evt.id, 1)}
                      />
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </main>

      {ConfirmDialogHost}
    </div>
  );
}

const statAccents = {
  blue: { icon: FaRegNewspaper, colors: "bg-blue-100 text-blue-700", value: "text-blue-700" },
  green: { icon: FaCalendarAlt, colors: "bg-green-100 text-green-700", value: "text-green-700" },
  amber: { icon: FaClock, colors: "bg-orange-100 text-orange-700", value: "text-orange-700" },
};

function StatCard({ label, value, accent }: {
  label: string;
  value: number;
  accent: keyof typeof statAccents;
}) {
  const { icon: Icon, colors, value: valueColor } = statAccents[accent];
  return (
    <div className="flex min-h-24 items-center gap-4 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm xl:gap-5 xl:px-5">
      <div className={"grid size-14 shrink-0 place-items-center rounded-full " + colors}>
        <Icon aria-hidden className="size-6" />
      </div>
      <div>
        <p className="text-xs font-semibold text-slate-600 uppercase">{label}</p>
        <p className={"mt-1 text-3xl leading-none font-bold tabular-nums " + valueColor}>{value}</p>
      </div>
    </div>
  );
}

function formatEventDate(value: string, month: "short" | "long") {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { month, day: "numeric", year: "numeric", timeZone: "UTC" });
}

// ── Event card ──
function EventCard({
  event,
  index,
  total,
  expanded,
  onToggleExpand,
  onChange,
  onDelete,
  onDuplicate,
  onMoveUp,
  onMoveDown,
}: {
  event: EventItem;
  index: number;
  total: number;
  expanded: boolean;
  onToggleExpand: () => void;
  onChange: (patch: Partial<EventItem>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const update = <K extends keyof EventItem>(key: K, value: EventItem[K]) =>
    onChange({ [key]: value } as Partial<EventItem>);

  const isPublished = event.status === "Published";
  const title = event.title || "Untitled event";
  const summaryAction = "grid size-9 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800";

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 text-sm text-slate-600">
            <span className={"inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold " + (isPublished
              ? "bg-green-100 text-green-800"
              : "bg-orange-100 text-orange-800")}>
              <span aria-hidden className="size-2 rounded-full bg-current" />
              {event.status}
            </span>
            {event.date && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-1.5 text-xs font-semibold text-violet-800">
                <FaCalendarAlt aria-hidden />
                <time dateTime={event.date}>{formatEventDate(event.date, "short")}</time>
              </span>
            )}
            {event.date && event.endDate && (
              <span className="inline-flex items-center gap-1.5">
                <FaClock aria-hidden className="shrink-0 text-slate-500" />
                {formatEventDate(event.date, "long")} – {formatEventDate(event.endDate, "long")}
              </span>
            )}
            {event.location && (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <FaMapMarkerAlt aria-hidden className="shrink-0 text-slate-500" />
                <span className="wrap-break-word">{event.location}</span>
              </span>
            )}
            {event.featured && (
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">Featured</span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => update("status", isPublished ? "Draft" : "Published")}
              className={isPublished ? "grid size-9 place-items-center rounded-lg text-green-700 hover:bg-green-50" : summaryAction}
              aria-label={isPublished ? "Unpublish " + title : "Publish " + title}
              title={isPublished ? "Unpublish (set to Draft)" : "Publish"}
            >
              {isPublished ? <FaEye aria-hidden className="size-5" /> : <FaEyeSlash aria-hidden className="size-5" />}
            </button>
            <button
              type="button"
              onClick={onToggleExpand}
              aria-expanded={expanded}
              aria-label={(expanded ? "Close editor for " : "Edit ") + title}
              title={expanded ? "Close editor" : "Edit event"}
              className={summaryAction}
            >
              <FaPencilAlt aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              onClick={onDelete}
              aria-label={"Delete " + title}
              title="Delete event"
              className="grid size-9 place-items-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700"
            >
              <FaTrash aria-hidden className="size-4" />
            </button>
          </div>
        </div>

        <h2 className="mt-2 text-lg leading-snug font-bold tracking-tight text-[#0c1429] xl:text-xl">
          <button type="button" onClick={onToggleExpand} aria-expanded={expanded} className="text-left hover:text-blue-700">
            {title}
          </button>
        </h2>
        {event.description && (
          <p className={"mt-1 text-sm leading-relaxed text-slate-600 " + (expanded ? "whitespace-pre-wrap wrap-break-word" : "truncate")}>
            {event.description}
          </p>
        )}
      </div>

      {expanded && (
        <div className="space-y-5 border-t border-slate-200 bg-slate-50/60 px-5 pt-4 pb-6">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button type="button" onClick={onDuplicate} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 hover:bg-slate-100">
              <FaCopy aria-hidden /> Duplicate
            </button>
            <button type="button" onClick={onMoveUp} disabled={index <= 0} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 hover:bg-slate-100 disabled:opacity-40">
              <FaChevronUp aria-hidden /> Move up
            </button>
            <button type="button" onClick={onMoveDown} disabled={index < 0 || index >= total - 1} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-slate-700 hover:bg-slate-100 disabled:opacity-40">
              <FaChevronDown aria-hidden /> Move down
            </button>
          </div>

          {/* SECTION 1: Basic Event Info */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                  Event Name
                </label>
                <input
                  type="text"
                  value={event.title}
                  onChange={(e) => update("title", e.target.value)}
                  placeholder="e.g. 3rd International Agri-Life & Bioresource Science Symposium"
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white shadow-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                  Category
                </label>
                <input
                  type="text"
                  value={event.category}
                  onChange={(e) => update("category", e.target.value)}
                  placeholder="e.g. Announcement"
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white shadow-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 uppercase tracking-wider mb-1.5">
                Event Description
              </label>
              <textarea
                rows={3}
                value={event.description}
                onChange={(e) => update("description", e.target.value)}
                placeholder="Describe the event, its purpose, and what attendees can expect…"
                className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none bg-white shadow-sm"
              />
            </div>
          </div>

          {/* SECTION 2: Dates & Location */}
          <div className="border-t border-gray-200 pt-5">
            <h4 className="text-sm font-bold text-gray-700 mb-3 flex items-center gap-2">
              <FaCalendarAlt className="text-blue-500" /> Dates & Location
            </h4>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">
                  Start Date
                </label>
                <input
                  type="date"
                  value={event.date}
                  onChange={(e) => update("date", e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white shadow-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">
                  End Date <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <input
                  type="date"
                  value={event.endDate || ""}
                  onChange={(e) => update("endDate", e.target.value)}
                  className="w-full p-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white shadow-sm"
                />
              </div>
              
              {/* Highlighted Submission Deadline */}
              <div className="bg-blue-50/50 p-3 rounded-xl border border-blue-100 shadow-sm">
                <label className="flex items-center gap-1.5 text-xs font-bold text-blue-800 mb-1.5">
                  <FaClock className="text-blue-600" />
                  Submission Deadline
                </label>
                <input
                  type="date"
                  value={event.submissionDeadline || ""}
                  onChange={(e) => update("submissionDeadline", e.target.value)}
                  className="w-full p-2 border border-blue-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white"
                />
                <p className="text-[10px] text-blue-600 mt-1.5 leading-tight">
                  Portal locks after this date.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1.5">
                  Location
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <FaMapMarkerAlt className="text-gray-400 text-sm" />
                  </div>
                  <input
                    type="text"
                    value={event.location}
                    onChange={(e) => update("location", e.target.value)}
                    placeholder="e.g. Manila, Philippines"
                    className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-white shadow-sm"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 3: Settings & Visibility */}
          <div className="border-t border-gray-200 pt-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            
            <div className="flex flex-wrap items-center gap-6">
              <label className="flex items-center gap-2.5 cursor-pointer group">
                <div className="relative flex items-center">
                  <input
                    type="checkbox"
                    checked={event.featured}
                    onChange={(e) => update("featured", e.target.checked)}
                    className="peer w-5 h-5 rounded border-gray-300 text-purple-600 focus:ring-purple-500 cursor-pointer"
                  />
                </div>
                <span className="text-sm font-medium text-gray-700 group-hover:text-purple-700 transition-colors">
                  Feature on Homepage
                </span>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer group border-l border-gray-200 pl-6">
                <div className="relative flex items-center">
                  <input
                    type="checkbox"
                    checked={event.isSubmissionOpen}
                    onChange={(e) => update("isSubmissionOpen", e.target.checked)}
                    className="peer w-5 h-5 rounded border-gray-300 text-green-600 focus:ring-green-500 cursor-pointer"
                  />
                </div>
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-gray-700 group-hover:text-green-700 transition-colors leading-tight">
                    Accept Submissions
                  </span>
                  <span className="text-[10px] text-gray-400 leading-tight">
                    Toggle off to manually close the portal
                  </span>
                </div>
              </label>
            </div>

            <div className="flex items-center gap-3 bg-gray-100 p-1.5 rounded-lg shrink-0">
              <span className="text-xs font-bold text-gray-500 uppercase pl-2">Status</span>
              <select
                value={event.status}
                onChange={(e) =>
                  update("status", e.target.value as EventItem["status"])
                }
                className={`px-3 py-1.5 rounded-md text-sm font-bold shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer ${
                  event.status === "Published" 
                    ? "bg-green-100 text-green-800" 
                    : "bg-yellow-100 text-yellow-800"
                }`}
              >
                <option value="Draft">Draft</option>
                <option value="Published">Published</option>
              </select>
            </div>
            
          </div>
        </div>
      )}
    </article>
  );
}

"use client";

import Link from "next/link";
import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {FaHome, FaChevronRight, FaChevronLeft, FaSearch, FaChevronDown, FaEllipsisH, FaEdit,} from "react-icons/fa";
import { Sidebar } from "@/app/admin/admin-components/Sidebar";
import { AdminHeader } from "@/app/admin/admin-components/AdminHeader";
import {PAGES, hasStructure, PageDefinition, SectionDefinition,} from "@/app/admin/content-structures";
import { PageDetailsView, PageStatusBadge } from "@/app/admin/admin-components/PageDetailsView";
import { ContentEditorView } from "@/app/admin/admin-components/ContentEditorView";
import { getCategoryColor } from "@/app/admin/admin-components/utils";
import { useConfirm } from "@/app/admin/admin-components/useConfirm";
import { usePageVisibility, type PublicationStatus } from "@/app/context/PageVisibility";
import { apiFetch } from "../lib/api";

const splitFieldKey = (key: string) =>
  key.includes(".") ? key.split(".").slice(1).join(".") : key;

const getSectionKey = (section: SectionDefinition, fieldKey?: string) =>
  fieldKey?.includes(".") ? fieldKey.split(".")[0] : section.section;

const pageSize = 10;
const statusFilters = [
  { key: "All", label: "All Pages", color: "bg-slate-100 text-[#334569]" },
  { key: "Published", label: "Published", color: "bg-emerald-50 text-emerald-800" },
  { key: "Draft", label: "Draft", color: "bg-amber-50 text-amber-800" },
  { key: "Archived", label: "Archived", color: "bg-slate-100 text-[#52618c]" },
] as const;
const pageButton = "grid size-8 place-items-center rounded-lg border border-slate-200 bg-white font-semibold hover:bg-blue-50 disabled:opacity-45";

export default function AdminPages() {
  // ── Confirm dialog hook ──
  const { confirm, ConfirmDialogHost } = useConfirm();
  const { visibility, setPageStatus } = usePageVisibility();
  const [changingSlug, setChangingSlug] = useState<string | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<{ error: boolean; message: string } | null>(null);

  // ── State ──
  const [pages, setPages] = useState<PageDefinition[]>(PAGES);
  const [selectedPage, setSelectedPage] = useState<PageDefinition>(PAGES[0]);
  // "editorOpen" replaces the old tab state — it just controls the modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [tablePage, setTablePage] = useState(1);
  const detailsPanel = useRef<HTMLElement>(null);
  const [activeFilter, setActiveFilter] = useState<
    "All" | "Published" | "Draft" | "Archived"
  >("All");
  const [draftContent, setDraftContent] = useState<SectionDefinition[]>([]);
  const [pristineDraft, setPristineDraft] = useState<SectionDefinition[]>([]);
  const [previewKey, setPreviewKey] = useState(0);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isLoadingContent, setIsLoadingContent] = useState(false);
  const [loadedHotelContent, setLoadedHotelContent] = useState(false);

  // ── Load draft from DB ──
  useEffect(() => {
    let cancelled = false;

    const loadDraftFromDB = async () => {
      setIsLoadingContent(true);
      if (selectedPage.slug === "hotel-mapping") setLoadedHotelContent(false);
      setSaveError(null);

      const baseStructure: SectionDefinition[] = JSON.parse(
        JSON.stringify(selectedPage.structure)
      );

      try {
        const res = await apiFetch(`/api/content/${selectedPage.slug}`, { cache: "no-store" });
        if (!res.ok) throw new Error("Failed to fetch page content");

        const data: {
          content: Record<string, Record<string, string>>;
          items: Record<string, Record<string, unknown>[]>;
        } = await res.json();

        const merged: SectionDefinition[] = baseStructure.map((section) => {
          const fields = section.fields.map((f) => {
            const lookupKey = splitFieldKey(f.key);
            const canonicalSection = getSectionKey(section, f.key);
            const dbValue =
              data.content?.[canonicalSection]?.[lookupKey] ??
              data.content?.[section.section]?.[lookupKey];
            return dbValue !== undefined && dbValue !== null
              ? { ...f, value: dbValue }
              : f;
          });

          let list = section.list;
          if (section.list) {
            const dbItems = data.items?.[section.list.key];
            if (Array.isArray(dbItems)) {
              list = { ...section.list, items: dbItems };
            }
          }

          return { ...section, fields, list };
        });

        if (!cancelled) {
          if (selectedPage.slug === "hotel-mapping") setLoadedHotelContent(true);
          setDraftContent(merged);
          setPristineDraft(JSON.parse(JSON.stringify(merged)));
        }
      } catch (err) {
        console.error("[AdminPages] Failed to load DB content:", err);
        if (!cancelled) {
          setDraftContent(baseStructure);
          setPristineDraft(JSON.parse(JSON.stringify(baseStructure)));
          if (selectedPage.slug === "hotel-mapping") {
            setSaveError("Could not load saved Hotel & Mapping content. Reload the page before editing.");
          }
        }
      } finally {
        if (!cancelled) setIsLoadingContent(false);
      }
    };

    loadDraftFromDB();
    return () => {
      cancelled = true;
    };
  }, [selectedPage]);

  const hasUnsavedChanges = useMemo(
    () => JSON.stringify(pristineDraft) !== JSON.stringify(draftContent),
    [draftContent, pristineDraft]
  );

  const displayedPages = useMemo(() => pages.map((page) => ({
    ...page,
    status: (visibility && visibility !== "unavailable" ? visibility[page.slug] : undefined) ?? page.status,
  })), [pages, visibility]);

  const filteredPages = useMemo(
    () =>
      displayedPages.filter((page) => {
        const query = searchQuery.trim().toLowerCase();
        const matchesSearch = page.name.toLowerCase().includes(query) || page.slug.toLowerCase().includes(query);
        return matchesSearch && (activeFilter === "All" || page.status === activeFilter)
          && (!categoryFilter || page.category === categoryFilter);
      }),
    [displayedPages, searchQuery, activeFilter, categoryFilter],
  );

  const counts = {
    All: displayedPages.length,
    Published: displayedPages.filter((page) => page.status === "Published").length,
    Draft: displayedPages.filter((page) => page.status === "Draft").length,
    Archived: displayedPages.filter((page) => page.status === "Archived").length,
  };
  const detailsPage = displayedPages.find((page) => page.slug === selectedPage.slug) ?? selectedPage;

  function selectPage(slug: string) {
    const page = pages.find((item) => item.slug === slug);
    if (page) setSelectedPage(page);
  }

  async function changePageStatus(page: PageDefinition, status: PublicationStatus) {
    setChangingSlug(page.slug);
    setStatusFeedback(null);
    try {
      await setPageStatus(page.slug, status);
      setPreviewKey((key) => key + 1);
      setStatusFeedback({ error: false, message: page.name + (status === "Published" ? " is visible on the website." : " is now hidden from the website.") });
    } catch (error) {
      setStatusFeedback({ error: true, message: error instanceof Error ? error.message : "Could not update page visibility." });
    } finally {
      setChangingSlug(null);
    }
  }

  const categories = [...new Set(pages.map((page) => page.category))].sort();
  const pageCount = Math.max(1, Math.ceil(filteredPages.length / pageSize));
  const currentPage = Math.min(tablePage, pageCount);
  const offset = (currentPage - 1) * pageSize;
  const visiblePages = filteredPages.slice(offset, offset + pageSize);
  const firstPageLink = Math.max(1, Math.min(currentPage - 1, pageCount - 2));
  const pageLinks = Array.from({ length: Math.min(pageCount, 3) }, (_, index) => firstPageLink + index);

  const focusDetails = () => detailsPanel.current?.focus();

  const editorAvailable = hasStructure(selectedPage.slug);

  // ── Field/list edit handlers ──
  const handleFieldChange = (sIdx: number, fieldKey: string, value: string) => {
    setDraftContent((prev) => {
      const next = [...prev];
      const section = { ...next[sIdx] };
      section.fields = section.fields.map((f) =>
        f.key === fieldKey ? { ...f, value } : f
      );
      next[sIdx] = section;
      return next;
    });
  };

  const handleListItemChange = (sIdx: number, iIdx: number, itemData: Record<string, unknown>) => {
    setDraftContent((prev) => {
      const next = [...prev];
      const section = { ...next[sIdx] };
      if (section.list) {
        const items = [...section.list.items];
        items[iIdx] = itemData;
        section.list = { ...section.list, items };
      }
      next[sIdx] = section;
      return next;
    });
  };

  const handleDeleteListItem = (sIdx: number, iIdx: number) => {
    setDraftContent((prev) => {
      const next = [...prev];
      const section = { ...next[sIdx] };
      if (section.list) {
        section.list = {
          ...section.list,
          items: section.list.items.filter((_, i) => i !== iIdx),
        };
      }
      next[sIdx] = section;
      return next;
    });
  };

  const handleAddListItem = (sIdx: number) => {
    setDraftContent((prev) => {
      const next = [...prev];
      const section = { ...next[sIdx] };
      if (section.list) {
        const basePage = PAGES.find((page) => page.slug === selectedPage.slug);
        const baseList = basePage?.structure.find((item) => item.list?.key === section.list?.key)?.list;
        const template = section.list.items[0] ?? baseList?.items[0] ?? {};
        const newItem: Record<string, unknown> = {};
        const fields = section.list.itemFields ?? Object.keys(template);
        fields.forEach((k) => {
          newItem[k] = Array.isArray(template[k]) ? [] : "";
        });
        section.list = {
          ...section.list,
          items: [...section.list.items, newItem],
        };
      }
      next[sIdx] = section;
      return next;
    });
  };

  // ── The actual DB write ──
  const performSave = useCallback(async () => {
    setIsSaving(true);
    setSaveError(null);

    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("access_token")
          : null;
      if (!token) throw new Error("Not authenticated. Please log in again.");

      const isHotelMapping = selectedPage.slug === "hotel-mapping";
      if (isHotelMapping && !loadedHotelContent) {
        throw new Error("Reload saved Hotel & Mapping content before saving.");
      }

      const updates = draftContent.flatMap((section) =>
        section.fields.map((f) => ({
          section_key: getSectionKey(section, f.key),
          field_key: splitFieldKey(f.key),
          field_value: f.value,
          field_type: f.type || "text",
        }))
      );

      const lists = draftContent.flatMap(({ list }) => list ? [list] : []);
      const items = isHotelMapping ? Object.fromEntries(lists.map((list) => [list.key, list.items])) : undefined;
      if (updates.length > 0 || isHotelMapping) {
        const res = await apiFetch(`/api/admin/content/${selectedPage.slug}`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ updates, items }),
          }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.detail || "Failed to save fields");
        }
      }

      for (const list of isHotelMapping ? [] : lists) {
        const res = await apiFetch(`/api/admin/content/${selectedPage.slug}/items/${list.key}`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ items: list.items }),
          }
        );
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(
            err.detail || `Failed to save list "${list.key}"`
          );
        }
      }

      const timestamp = new Date().toLocaleString();
      const updatedPage: PageDefinition = {
        ...selectedPage,
        structure: JSON.parse(JSON.stringify(draftContent)),
        updated: timestamp,
      };
      setPages((prev) =>
        prev.map((p) => (p.slug === selectedPage.slug ? updatedPage : p))
      );
      setSelectedPage(updatedPage);
      setPristineDraft(JSON.parse(JSON.stringify(draftContent)));
      setPreviewKey((k) => k + 1);
    } catch (err) {
      console.error("[AdminPages] Save failed:", err);
      setSaveError((err instanceof Error && err.message) || "Save failed. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }, [draftContent, selectedPage, loadedHotelContent]);

  // ── Save handler with confirmation ──
  const handleSave = useCallback(async () => {
    const fieldCount = draftContent.reduce(
      (sum, s) => sum + s.fields.filter((f) => f.value?.trim()).length,
      0
    );
    const listCount = draftContent.filter((s) => s.list).length;

    const ok = await confirm({
      title: `Save changes to "${selectedPage.name}"?`,
      message: (
        <>
          You&apos;re about to publish{" "}
          <strong>{fieldCount}</strong> content field
          {fieldCount === 1 ? "" : "s"}
          {listCount > 0 && (
            <>
              {" "}
              and <strong>{listCount}</strong> list
              {listCount === 1 ? "" : "s"}
            </>
          )}{" "}
          to the live site. Visitors will see the update immediately.
        </>
      ),
      confirmLabel: "Yes, Save",
      cancelLabel: "Keep editing",
      variant: "primary",
    });

    if (!ok) return;

    await performSave();
  }, [confirm, draftContent, selectedPage, performSave]);

  const handleDiscard = () => {
    setDraftContent(JSON.parse(JSON.stringify(pristineDraft)));
    setSaveError(null);
  };

  // ── Open editor modal (only if editor is available) ──
  const handleOpenEditor = () => {
    if (!editorAvailable) return;
    setEditorOpen(true);
  };

  return (
    <div className="flex min-h-screen bg-[#fdfdfe] font-sans text-[#142044]">
      <div className="hidden md:block"><Sidebar /></div>
      <main className="min-w-0 flex-1 md:ml-64">
        <AdminHeader />

        <div className="mx-auto grid max-w-[1740px] items-start gap-x-5 gap-y-4 px-4 py-6 sm:px-6 xl:grid-cols-[minmax(0,1fr)_minmax(280px,30%)] xl:px-7">
          <header className="min-w-0 xl:col-span-2">
            <nav aria-label="Breadcrumb" className="mb-2.5 flex items-center gap-3 text-sm text-[#52618c]">
              <Link href="/dashboard" aria-label="Dashboard" className="rounded hover:text-blue-700"><FaHome aria-hidden /></Link>
              <span aria-hidden>/</span><span aria-current="page">Pages</span>
            </nav>
            <h1 id="pages-title" className="text-3xl leading-tight font-bold tracking-tight">Pages</h1>
            <p className="mt-1.5 text-sm text-[#52618c]">Manage the content of the 3rd International Agri-Life &amp; Bioresource Science Symposium website.</p>
          </header>

          <div className="min-w-0 space-y-2 xl:col-span-2 xl:row-start-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label="Filter by page status" className="flex flex-wrap items-center gap-2">
                {statusFilters.map(({ key, label, color }) => (
                  <button
                    type="button"
                    key={key}
                    aria-pressed={activeFilter === key}
                    onClick={() => { setActiveFilter(key); setTablePage(1); }}
                    className={"inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold " + (activeFilter === key ? "bg-blue-600 text-white" : color + " hover:brightness-95")}
                  >
                    {key !== "All" && <span aria-hidden className="size-1.5 rounded-full bg-current" />}
                    {label}
                    <span className={"rounded-full px-1.5 py-0.5 text-[10px] tabular-nums " + (activeFilter === key ? "bg-white/20" : "bg-white")}>{counts[key]}</span>
                  </button>
                ))}
              </div>
              <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
                <label className="relative min-w-32 flex-1 sm:w-49">
                  <FaSearch aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#52618c]" />
                  <input
                    type="search"
                    aria-label="Search pages"
                    value={searchQuery}
                    onChange={(event) => { setSearchQuery(event.target.value); setTablePage(1); }}
                    placeholder="Search pages…"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-sm placeholder:text-[#61749d]"
                  />
                </label>
                <div className="relative">
                  <select
                    aria-label="Page category"
                    value={categoryFilter}
                    onChange={(event) => { setCategoryFilter(event.target.value); setTablePage(1); }}
                    className="h-10 max-w-47 appearance-none rounded-xl border border-slate-200 bg-white pr-8 pl-3 text-sm font-medium"
                  >
                    <option value="">All Categories</option>
                    {categories.map((category) => <option key={category}>{category}</option>)}
                  </select>
                  <FaChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-3 -translate-y-1/2 text-[#52618c]" />
                </div>
              </div>
            </div>

            {visibility === "unavailable" && <p role="alert" className="text-sm text-rose-800">Page visibility could not be loaded. Refresh to try again.</p>}
            {statusFeedback && (
              <p role={statusFeedback.error ? "alert" : "status"} className={"text-sm " + (statusFeedback.error ? "text-rose-800" : "text-emerald-800")}>
                {statusFeedback.message}
              </p>
            )}
          </div>

          <section aria-labelledby="pages-title" className="min-w-0 xl:col-start-1 xl:row-start-3">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[685px] text-left">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold tracking-wide text-[#52618c] uppercase">
                    <tr>
                      <th scope="col" className="w-11 px-3 py-3.5"><span className="sr-only">Selected page</span></th>
                      {["Page Title", "URL Slug", "Category", "Status", "Last Updated", "Actions"].map((title) => (
                        <th key={title} scope="col" className="px-3 py-3.5 last:text-center">{title}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {visiblePages.map((page) => (
                      <tr
                        key={page.slug}
                        onClick={(event) => {
                          if (event.target instanceof Element && event.target.closest("button, input, [popover]")) return;
                          selectPage(page.slug);
                        }}
                        className={"cursor-pointer " + (selectedPage.slug === page.slug ? "bg-blue-50/55" : "hover:bg-slate-50")}
                      >
                        <td className="px-3 py-2.5">
                          <input
                            type="radio"
                            name="selected-cms-page"
                            aria-label={"Select " + page.name}
                            className="size-4 accent-blue-600"
                            checked={selectedPage.slug === page.slug}
                            onChange={() => selectPage(page.slug)}
                          />
                        </td>
                        <th scope="row" className="px-3 py-2.5 font-semibold">
                          <button type="button" onClick={() => selectPage(page.slug)} className="text-left hover:text-blue-700">{page.name}</button>
                        </th>
                        <td className="px-3 py-2.5 text-[#52618c]">{page.slug}</td>
                        <td className="px-3 py-2.5">
                          <span className={"inline-flex rounded-full px-2 py-1 text-xs font-semibold " + getCategoryColor(page.category)}>{page.category}</span>
                        </td>
                        <td className="px-3 py-2.5"><PageStatusBadge status={page.status} /></td>
                        <td className="px-3 py-2.5 text-xs whitespace-nowrap text-[#52618c]">{page.updated}</td>
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            aria-label={"Actions for " + page.name}
                            popoverTarget={"page-actions-" + page.slug}
                            onClick={(event) => {
                              const menu = document.getElementById("page-actions-" + page.slug);
                              if (!menu) return;
                              const trigger = event.currentTarget.getBoundingClientRect();
                              const openAbove = window.innerHeight - trigger.bottom < 140 && trigger.top >= 140;
                              menu.style.left = Math.max(8, trigger.right - 160) + "px";
                              menu.style.top = (openAbove ? trigger.top - 4 : trigger.bottom + 4) + "px";
                              menu.style.transform = openAbove ? "translateY(-100%)" : "";
                            }}
                            className="inline-grid size-7 place-items-center rounded-lg text-[#52618c] hover:bg-blue-100 hover:text-blue-700"
                          >
                            <FaEllipsisH aria-hidden />
                          </button>
                          <div
                            id={"page-actions-" + page.slug}
                            popover="auto"
                            role="group"
                            aria-label={"Actions for " + page.name}
                            className="fixed inset-auto m-0 w-40 rounded-xl border border-slate-200 bg-white p-1.5 text-left text-sm shadow-lg"
                          >
                            {(["Published", "Draft"] as const).map((status) => (
                              <button
                                key={status}
                                type="button"
                                aria-label={"Set " + page.name + " to " + status}
                                disabled={!visibility || visibility === "unavailable" || changingSlug !== null || page.status === status}
                                onClick={(event) => {
                                  event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
                                  void changePageStatus(page, status);
                                }}
                                className="block w-full rounded-lg px-2.5 py-1.5 text-left font-medium hover:bg-blue-50 disabled:opacity-45"
                              >
                                {status}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={(event) => {
                                event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
                                selectPage(page.slug);
                                focusDetails();
                              }}
                              className="block w-full rounded-lg px-2.5 py-1.5 text-left font-medium hover:bg-blue-50"
                            >
                              Page Details
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {!visiblePages.length && (
                      <tr><td colSpan={7} className="px-4 py-8 text-center text-[#52618c]">No pages found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-xs text-[#52618c]">
                <p aria-live="polite">Showing {visiblePages.length ? (offset + 1) + "–" + (offset + visiblePages.length) : 0} of {filteredPages.length} pages</p>
                <nav aria-label="CMS table pages" className="flex items-center gap-1.5">
                  <button type="button" aria-label="Previous page" disabled={currentPage === 1} onClick={() => setTablePage(currentPage - 1)} className={pageButton}><FaChevronLeft aria-hidden /></button>
                  {pageLinks.map((number) => (
                    <button type="button" key={number} aria-label={"Page " + number} aria-current={currentPage === number ? "page" : undefined} onClick={() => setTablePage(number)} className={pageButton + " aria-[current=page]:border-blue-600 aria-[current=page]:bg-blue-600 aria-[current=page]:text-white"}>{number}</button>
                  ))}
                  <button type="button" aria-label="Next page" disabled={currentPage >= pageCount} onClick={() => setTablePage(currentPage + 1)} className={pageButton}><FaChevronRight aria-hidden /></button>
                </nav>
              </div>
            </div>
          </section>

          <aside ref={detailsPanel} tabIndex={-1} aria-labelledby="page-details-title" className="min-w-0 scroll-mt-20 rounded-2xl border border-slate-200 bg-white px-4 pb-5 shadow-sm xl:col-start-2 xl:row-start-3">
            <header className="mb-4 grid grid-cols-2 items-stretch border-b border-slate-100 text-center">
              <h2 id="page-details-title" className="border-b-2 border-blue-600 px-2 py-3.5 text-sm font-bold text-blue-700">Page Details</h2>
              <button type="button" onClick={handleOpenEditor} disabled={!editorAvailable || isLoadingContent} className="inline-flex items-center justify-center gap-2 px-2 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50">
                <FaEdit aria-hidden /> Edit Content
              </button>
            </header>
            <PageDetailsView
              selectedPage={detailsPage}
              draftContent={isLoadingContent ? undefined : draftContent}
              previewKey={previewKey}
            />
          </aside>
        </div>
      </main>

      {/* ── Content Editor Modal ── */}
      <ContentEditorView
        open={editorOpen}
        selectedPage={selectedPage}
        editorAvailable={editorAvailable}
        draftContent={draftContent}
        hasUnsavedChanges={hasUnsavedChanges}
        isSaving={isSaving}
        saveError={saveError}
        onFieldChange={handleFieldChange}
        onListItemChange={handleListItemChange}
        onAddListItem={handleAddListItem}
        onDeleteListItem={handleDeleteListItem}
        onSave={handleSave}
        onDiscard={handleDiscard}
        onClose={() => setEditorOpen(false)}
      />

      {/* ── Confirm dialog portal ── */}
      {ConfirmDialogHost}
    </div>
  );
}
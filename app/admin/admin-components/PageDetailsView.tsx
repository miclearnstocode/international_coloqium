"use client";

import { useEffect, useRef, useState } from "react";
import {
  FaCalendarAlt, FaExternalLinkAlt, FaFileAlt,
  FaHome, FaSync,
} from "react-icons/fa";
import { getPageBySlug, type PageDefinition, type SectionDefinition } from "@/app/admin/content-structures";
import { getCategoryColor } from "./utils";

const previewWidth = 1280;
const previewHeight = 720;
const statusColors = {
  Published: "bg-emerald-100 text-emerald-800",
  Draft: "bg-amber-100 text-amber-800",
  Archived: "bg-slate-100 text-slate-700",
};

export function PageStatusBadge({ status }: { status: PageDefinition["status"] }) {
  return (
    <span className={"inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs leading-tight font-semibold " + statusColors[status]}>
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

function LivePreview({ page, previewKey }: { page: PageDefinition; previewKey: number }) {
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [refreshCount, setRefreshCount] = useState(0);
  const previewUrl = page.path + "?preview=1";
  const hasPreview = Boolean(getPageBySlug(page.slug));

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasPreview]);

  return (
    <section aria-labelledby="live-preview-title">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 id="live-preview-title" className="text-sm font-bold">Live Preview</h3>
          {hasPreview && (
            <a href={previewUrl} target="_blank" rel="noopener noreferrer" aria-label="Open live preview in a new tab" className="rounded text-[#52618c] hover:text-blue-700">
              <FaExternalLinkAlt aria-hidden className="size-3" />
            </a>
          )}
        </div>
        {hasPreview && (
          <button type="button" onClick={() => setRefreshCount((value) => value + 1)} className="inline-flex items-center gap-1.5 rounded text-xs font-semibold text-blue-700 hover:underline">
            <FaSync aria-hidden className="size-3" /> Refresh
          </button>
        )}
      </div>
      {hasPreview ? (
        <div ref={container} className="relative aspect-video overflow-hidden rounded-lg border border-slate-100 bg-slate-50">
          <iframe
            key={page.slug + ":" + previewKey + ":" + refreshCount}
            src={previewUrl}
            title={"Preview: " + page.name}
            sandbox="allow-same-origin allow-scripts allow-popups allow-forms"
            tabIndex={-1}
            className="pointer-events-none absolute top-0 left-0 origin-top-left border-0"
            style={{ width: previewWidth, height: previewHeight, transform: "scale(" + width / previewWidth + ")" }}
          />
        </div>
      ) : (
        <div className="grid aspect-video place-items-center rounded-lg border border-slate-100 bg-slate-50 p-4 text-center text-sm text-[#52618c]">
          No live preview is available for this draft.
        </div>
      )}
    </section>
  );
}

export function PageDetailsView({
  selectedPage,
  draftContent,
  previewKey = 0,
}: {
  selectedPage: PageDefinition;
  draftContent?: SectionDefinition[];
  previewKey?: number;
}) {
  const blocks = draftContent?.length ? draftContent : selectedPage.structure;
  const PageIcon = selectedPage.path === "/" ? FaHome : FaFileAlt;

  return (
    <div className="space-y-5">
      <LivePreview page={selectedPage} previewKey={previewKey} />

      <section aria-label="Page information" className="space-y-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <PageIcon aria-hidden className="size-5" />
          <h3 className="text-xl leading-tight font-bold tracking-tight">{selectedPage.name}</h3>
          <PageStatusBadge status={selectedPage.status} />
        </div>
        <dl className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[#52618c]">Category</dt>
            <dd className={"rounded-full px-2 py-1 text-xs font-semibold " + getCategoryColor(selectedPage.category)}>{selectedPage.category}</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[#52618c]">Last Updated</dt>
            <dd className="flex items-center gap-2 text-xs font-medium">
              <FaCalendarAlt aria-hidden className="text-[#52618c]" /> {selectedPage.updated}
            </dd>
          </div>
        </dl>
      </section>

      {blocks.length > 0 && (
        <details className="border-t border-slate-100 pt-3 text-xs">
          <summary className="cursor-pointer font-semibold">Page Content Blocks</summary>
          <div className="mt-3 space-y-2">
            {blocks.map((section) => (
              <div key={section.section} className="rounded-lg border border-slate-100 p-2.5">
                <h4 className="font-semibold">{section.section}</h4>
                <dl className="mt-1 space-y-1">
                  {section.fields.map((field) => (
                    <div key={field.key} className="flex justify-between gap-2">
                      <dt className="shrink-0 text-[#52618c]">{field.label}</dt>
                      <dd className="truncate" title={field.value}>{field.value}</dd>
                    </div>
                  ))}
                </dl>
                {section.list && <p className="mt-2 text-[#52618c]">{section.list.label} ({section.list.items.length})</p>}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

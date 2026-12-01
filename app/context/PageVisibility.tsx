"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { API, apiFetch } from "@/app/lib/api";

const publicPages = [
  "/", "/about", "/program", "/scientific-tracks", "/abstract-submission",
  "/registration", "/presentation-guidelines", "/partner-institutions",
  "/hotel-mapping", "/contact-us", "/news-events",
];
const visibilityEvent = "symposium:page-visibility";

export type PublicationStatus = "Published" | "Draft";
type Statuses = Record<string, PublicationStatus>;
type Visibility = Statuses | "unavailable" | null;
const VisibilityContext = createContext<{
  visibility: Visibility;
  setPageStatus: (slug: string, status: PublicationStatus) => Promise<void>;
} | null>(null);

export function isPageVisible(path: string, visibility: Visibility) {
  const slug = path === "/" ? "home" : path.slice(1);
  return visibility !== null && visibility !== "unavailable" && visibility[slug] !== "Draft";
}

export function usePageVisibility() {
  const value = useContext(VisibilityContext);
  if (!value) throw new Error("PageVisibilityProvider is required.");
  return value;
}

function AvailabilityCheck() {
  return <p role="status" className="p-6 text-sm">Checking page availability…</p>;
}

function UnavailablePage({ visibility }: { visibility: Visibility }) {
  const destination = publicPages.find((path) => isPageVisible(path, visibility)) ?? "/login";
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-20 text-[#102044]">
      <h1 className="text-2xl font-bold">{visibility === "unavailable" ? "Page temporarily unavailable" : "Page not available"}</h1>
      <p className="mt-3 text-slate-600">
        {visibility === "unavailable" ? "Please refresh to try again." : "This page is currently unpublished."}
      </p>
      {visibility !== "unavailable" && (
        <Link href={destination} className="mt-5 inline-block font-semibold text-blue-700 underline">
          {destination === "/" ? "Back to home" : destination === "/login" ? "Sign in" : "Browse another page"}
        </Link>
      )}
    </main>
  );
}

function DraftPreview({ visibility, children }: { visibility: Visibility; children: ReactNode }) {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function verify() {
      if (new URLSearchParams(window.location.search).get("preview") !== "1") return false;
      const response = await apiFetch("/api/admin/pages/visibility/preview", {
        cache: "no-store",
        signal: controller.signal,
      });
      return response.ok;
    }

    void verify().then(
      (result) => { if (!controller.signal.aborted) setAllowed(result); },
      () => { if (!controller.signal.aborted) setAllowed(false); },
    );
    return () => controller.abort();
  }, []);

  if (allowed === null) return <AvailabilityCheck />;
  return allowed ? children : <UnavailablePage visibility={visibility} />;
}

export function PageVisibilityProvider({ children }: { children: ReactNode }) {
  const path = usePathname().replace(/\/$/, "") || "/";
  const [snapshot, setSnapshot] = useState<{ path: string; visibility: Visibility }>({ path: "", visibility: null });
  const { visibility } = snapshot;

  useEffect(() => {
    let request: AbortController | undefined;

    function refresh() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      void fetch(API + "/api/pages/visibility", { cache: "no-store", signal: controller.signal })
        .then(async (response) => {
          if (!response.ok) throw new Error("Could not load page visibility.");
          const data: { statuses: Statuses } = await response.json();
          if (!data.statuses || typeof data.statuses !== "object" || Array.isArray(data.statuses)) {
            throw new Error("Invalid page visibility.");
          }
          if (!controller.signal.aborted) setSnapshot({ path, visibility: data.statuses });
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setSnapshot((current) => current.path === path ? current : { path, visibility: "unavailable" });
          }
        });
    }

    function onStorage(event: StorageEvent) {
      if (event.key === visibilityEvent) refresh();
    }

    refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener(visibilityEvent, refresh);
    window.addEventListener("storage", onStorage);
    return () => {
      request?.abort();
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener(visibilityEvent, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }, [path]);

  async function setPageStatus(slug: string, status: PublicationStatus) {
    const response = await apiFetch("/api/admin/pages/" + encodeURIComponent(slug) + "/visibility", {
      method: "PUT",
      body: JSON.stringify({ status }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || data?.status !== status) {
      throw new Error(data?.detail || "Could not update page visibility.");
    }

    setSnapshot((current) => typeof current.visibility === "object" && current.visibility !== null
      ? { ...current, visibility: { ...current.visibility, [slug]: status } }
      : current);
    window.dispatchEvent(new Event(visibilityEvent));
    try {
      localStorage.setItem(visibilityEvent, crypto.randomUUID());
    } catch {
      // The updated status still applies in this tab.
    }
  }

  let content = children;
  if (publicPages.includes(path)) {
    if (snapshot.path !== path || visibility === null) content = <AvailabilityCheck />;
    else if (visibility === "unavailable") content = <UnavailablePage visibility={visibility} />;
    else if (!isPageVisible(path, visibility)) {
      content = <DraftPreview key={path} visibility={visibility}>{children}</DraftPreview>;
    }
  }

  return <VisibilityContext.Provider value={{ visibility, setPageStatus }}>{content}</VisibilityContext.Provider>;
}

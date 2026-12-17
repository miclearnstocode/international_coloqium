"use client";

import { createContext, useContext, useState, useEffect, useCallback, useRef, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { apiFetch } from "../lib/api";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "";
const DRAFT_STORAGE_KEY = "symposium_draft_content";

type ContentItem = Record<string, unknown>;
type DraftSection = {
  section: string;
  fields: { key: string; value: string }[];
  list?: { key: string; items: ContentItem[] };
};

const subscribeToSearch = (callback: () => void) => {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
};
const getSearchSnapshot = () => window.location.search;
const getServerSearchSnapshot = () => "";

function readLocalDraft(pageSlug: string) {
  try {
    const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return null;

    const drafts = JSON.parse(raw) as Record<string, DraftSection[]>;
    const pageDraft = drafts[pageSlug];
    if (!pageDraft) return null;

    const content: Record<string, Record<string, string>> = {};
    const items: Record<string, ContentItem[]> = {};
    pageDraft.forEach((section) => {
      section.fields?.forEach((field) => {
        content[section.section] ??= {};
        const key = field.key.includes(".") ? field.key.split(".").slice(1).join(".") : field.key;
        content[section.section][key] = field.value;
      });
      if (section.list) items[section.list.key] = section.list.items;
    });

    return { content, items };
  } catch (error) {
    console.error("[ContentContext] Failed to read local draft:", error);
    return null;
  }
}

interface ContentContextType {
  content: Record<string, Record<string, string>>;
  items: Record<string, ContentItem[]>;
  isEditMode: boolean;
  isSuperAdmin: boolean;
  isPreviewMode: boolean;
  hasUnsavedChanges: boolean;
  loading: boolean;
  toggleEditMode: () => void;
  updateField: (section: string, field: string, value: string) => void;
  updateItems: (section: string, items: ContentItem[]) => void;
  saveContent: () => Promise<void>;
  refreshContent: () => Promise<void>;
  getField: (key: string) => string;
  getList: (key: string) => ContentItem[];
}

const ContentContext = createContext<ContentContextType | null>(null);

function resolveIsAdmin(role: unknown): boolean {
  if (!role || typeof role !== "string") return false;
  const normalised = role.toLowerCase().replace(/[\s_-]/g, "");
  return normalised === "admin" || normalised === "superadmin";
}

export function ContentProvider({
  pageSlug,
  children,
}: {
  pageSlug: string;
  children: ReactNode;
}) {
  const search = useSyncExternalStore(
    subscribeToSearch,
    getSearchSnapshot,
    getServerSearchSnapshot,
  );
  const params = new URLSearchParams(search);
  const wantsEdit = params.get("edit") === "1";
  const wantsPreview = params.get("preview") === "1";

  const [content, setContent] = useState<Record<string, Record<string, string>>>({});
  const [items, setItems] = useState<Record<string, ContentItem[]>>({});
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isEditModeOverride, setIsEditModeOverride] = useState<boolean | null>(null);
  const isEditMode = isEditModeOverride ?? (wantsEdit && isSuperAdmin);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [loading, setLoading] = useState(true);

  const [pendingFields, setPendingFields] = useState<Record<string, Record<string, string>>>({});
  const [pendingItems, setPendingItems] = useState<Record<string, ContentItem[]>>({});

  const pendingFieldsRef = useRef(pendingFields);
  const pendingItemsRef = useRef(pendingItems);
  useEffect(() => { pendingFieldsRef.current = pendingFields; }, [pendingFields]);
  useEffect(() => { pendingItemsRef.current = pendingItems; }, [pendingItems]);

  const fetchContent = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/content/${pageSlug}`);
      if (res.ok) {
        const data = await res.json();
        const nextContent = data.content || {};
        const nextItems = data.items || {};
        if (wantsPreview) {
          const draft = readLocalDraft(pageSlug);
          if (draft) {
            Object.entries(draft.content).forEach(([section, fields]) => {
              nextContent[section] = { ...(nextContent[section] || {}), ...fields };
            });
            Object.assign(nextItems, draft.items);
          }
        }
        setContent(nextContent);
        setItems(nextItems);
      }
    } catch (err) {
      console.error("[ContentContext] Failed to fetch content:", err);
    } finally {
      setLoading(false);
    }
  }, [pageSlug, wantsPreview]);

  const verifyAdmin = useCallback(async () => {
    if (typeof window === "undefined") return false;

    const cached = sessionStorage.getItem("_adminVerified");
    if (cached !== null) {
      const isAdmin = cached === "1";
      setIsSuperAdmin(isAdmin);
      return isAdmin;
    }

    try {
      const res = await apiFetch(`/api/auth/me`);

      if (res.ok) {
        const user = await res.json();
        const isAdmin = resolveIsAdmin(user.role);
        sessionStorage.setItem("_adminVerified", isAdmin ? "1" : "0");
        setIsSuperAdmin(isAdmin);
        return isAdmin;
      } else {
        sessionStorage.setItem("_adminVerified", "0");
      }
    } catch (err) {
      console.error("[ContentContext] verifyAdmin fetch error:", err);
    }

    setIsSuperAdmin(false);
    return false;
  }, []);

  useEffect(() => {
    (async () => {
      await fetchContent();
      const admin = await verifyAdmin();

      if (wantsEdit && !admin && typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.delete("edit");
        window.history.replaceState(null, "", url.toString());
      }
    })();
  }, [fetchContent, verifyAdmin, wantsEdit]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const on = isEditMode && isSuperAdmin;
    document.body.classList.toggle("editing", on);
    return () => {
      document.body.classList.remove("editing");
    };
  }, [isEditMode, isSuperAdmin]);

  const updateField = useCallback((section: string, field: string, value: string) => {
    setContent((prev) => ({
      ...prev,
      [section]: { ...(prev[section] || {}), [field]: value },
    }));
    setPendingFields((prev) => ({
      ...prev,
      [section]: { ...(prev[section] || {}), [field]: value },
    }));
    setHasUnsavedChanges(true);
  }, []);

  const updateItems = useCallback((section: string, newItems: ContentItem[]) => {
    setItems((prev) => ({ ...prev, [section]: newItems }));
    setPendingItems((prev) => ({ ...prev, [section]: newItems }));
    setHasUnsavedChanges(true);
  }, []);

  const saveContent = useCallback(async () => {
    const currentPendingFields = pendingFieldsRef.current;
    const currentPendingItems = pendingItemsRef.current;

    const updates = Object.entries(currentPendingFields).flatMap(([section_key, fields]) =>
      Object.entries(fields).map(([field_key, field_value]) => ({
        section_key,
        field_key: field_key.includes(".") ? field_key.split(".").slice(1).join(".") : field_key,
        field_value,
        field_type: "text",
      }))
    );

    if (updates.length > 0) {
      const res = await apiFetch(`/api/admin/content/${pageSlug}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ updates }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to save content");
      }
    }

    for (const [section_key, sectionItems] of Object.entries(currentPendingItems)) {
      const res = await fetch(
        `${API_BASE}/api/admin/content/${pageSlug}/items/${section_key}`,
        {
          method: "PUT",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: sectionItems }),
        }
      );
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || `Failed to save items for ${section_key}`);
      }
    }

    setPendingFields({});
    setPendingItems({});
    setHasUnsavedChanges(false);
    await fetchContent();
  }, [pageSlug, fetchContent]);

  const toggleEditMode = useCallback(() => {
    if (!isSuperAdmin) return;
    const next = !isEditMode;
    if (isEditMode && hasUnsavedChanges) {
      if (!confirm("You have unsaved changes. Discard them?")) return;
      setPendingFields({});
      setPendingItems({});
      setHasUnsavedChanges(false);
      void fetchContent();
    }
    setIsEditModeOverride(next);
  }, [isSuperAdmin, isEditMode, hasUnsavedChanges, fetchContent]);

  // ==========================================
  // THE FIX: Properly split "section.field" keys
  // ==========================================
  const getField = useCallback((key: string) => {
    // 1. Check pending fields first
    if (key.includes(".")) {
      const [section, field] = key.split(".");
      if (pendingFields[section]?.[field] !== undefined) return pendingFields[section][field];
      if (content[section]?.[field] !== undefined) return content[section][field];
    } else {
      // Fallback for flat keys if they are used anywhere
      for (const section of Object.values(pendingFields)) {
        if (section[key] !== undefined) return section[key];
      }
      for (const section of Object.values(content)) {
        if (section[key] !== undefined) return section[key];
      }
    }
    
    return "";
  }, [content, pendingFields]);

  const getList = useCallback((key: string) => {
    if (pendingItems[key] !== undefined) return pendingItems[key];
    if (items[key] !== undefined) return items[key];
    return [];
  }, [items, pendingItems]);

  const value = useMemo(
    () => ({
      content,
      items,
      isEditMode,
      isSuperAdmin,
      isPreviewMode: wantsPreview,
      hasUnsavedChanges,
      loading,
      toggleEditMode,
      updateField,
      updateItems,
      saveContent,
      refreshContent: fetchContent,
      getField,
      getList,
    }),
    [
      content,
      items,
      isEditMode,
      isSuperAdmin,
      wantsPreview,
      hasUnsavedChanges,
      loading,
      toggleEditMode,
      updateField,
      updateItems,
      saveContent,
      fetchContent,
      getField,
      getList,
    ]
  );

  return (
    <ContentContext.Provider value={value}>{children}</ContentContext.Provider>
  );
}

export function useContent() {
  const ctx = useContext(ContentContext);
  if (!ctx) throw new Error("useContent must be used within ContentProvider");
  return ctx;
}
"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FaCalendarAlt, FaFileAlt, FaRegClock, FaUsers } from "react-icons/fa";
import { AdminHeader } from "@/app/admin/admin-components/AdminHeader";
import { Sidebar } from "@/app/admin/admin-components/Sidebar";
import { apiFetch } from "@/app/lib/api";
import { ReviewCharts, type ReviewData, type ReviewStatus } from "./ReviewCharts";

type Result<T> = T | "unavailable" | null;

export default function DashboardPage() {
  const router = useRouter();
  const [reviews, setReviews] = useState<Result<ReviewData>>(null);
  const [users, setUsers] = useState<Result<number>>(null);
  const [events, setEvents] = useState<Result<number>>(null);
  const [refresh, setRefresh] = useState(0);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("access_token")) {
      router.replace("/login");
      return;
    }

    const controller = new AbortController();
    async function load<T>(path: string, read: (response: Response) => Promise<T>, update: (result: Result<T>) => void) {
      try {
        const response = await apiFetch(path, { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted) return;
        if (response.status === 401 || response.status === 422) {
          localStorage.removeItem("access_token");
          router.replace("/login");
          return;
        }
        if (response.status === 403) setDenied(true);
        if (!response.ok) throw new Error("Dashboard request failed");
        const value = await read(response);
        if (!controller.signal.aborted) update(value);
      } catch {
        if (!controller.signal.aborted) update("unavailable");
      }
    }

    void load("/api/admin/abstract-decisions", async (response) => {
      const { decisions }: { decisions: { status: ReviewStatus; created_at?: string | null }[] } = await response.json();
      const counts = { pending: 0, accepted: 0, rejected: 0 };
      const months: Record<string, number> = {};
      for (const { status, created_at } of decisions) {
        counts[status]++;
        const month = created_at?.slice(0, 7);
        if (month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
          months[month] = (months[month] ?? 0) + 1;
        }
      }
      return { counts, months };
    }, setReviews);
    void load("/api/admin/users", async (response) => {
      const { stats }: { stats: { total: number } } = await response.json();
      return stats.total;
    }, setUsers);
    void load("/api/admin/events", async (response) => {
      const items: unknown[] = await response.json();
      return items.length;
    }, setEvents);
    return () => controller.abort();
  }, [refresh, router]);

  const counts = reviews === "unavailable" ? null : reviews?.counts ?? null;
  const total = counts ? counts.pending + counts.accepted + counts.rejected : 0;
  const loading = reviews === null || users === null || events === null;
  const metrics = [
    { label: "Abstract submissions", value: reviews === "unavailable" ? reviews : counts ? total : null, icon: FaFileAlt, tone: "bg-sky-50 text-[#1B3B68]" },
    { label: "Awaiting review", value: reviews === "unavailable" ? reviews : counts?.pending ?? null, icon: FaRegClock, tone: "bg-amber-50 text-amber-800" },
    { label: "User accounts", value: users, icon: FaUsers, tone: "bg-green-50 text-green-800" },
    { label: "News & events", value: events, icon: FaCalendarAlt, tone: "bg-slate-100 text-slate-700" },
  ];

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#0B2A4A]">
      <div className="hidden lg:block"><Sidebar /></div>
      <main className="min-w-0 lg:ml-64">
        <AdminHeader />
        <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-linear-to-r from-[#0B2A4A] to-[#1B3B68] px-6 py-7 text-white shadow-sm sm:px-8">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight">Dashboard</h1>
              <p className="mt-2 text-sm text-slate-200">Monitor symposium submissions, accounts, and events.</p>
            </div>
            <button type="button" disabled={loading} onClick={() => {
              setReviews(null);
              setUsers(null);
              setEvents(null);
              setDenied(false);
              setRefresh((value) => value + 1);
            }} className="rounded-lg border border-white/40 px-4 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-60">
              {loading ? "Loading…" : "Refresh data"}
            </button>
          </div>

          {denied ? (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              This dashboard requires an administrator account.
            </p>
          ) : (
            <>
              <dl aria-label="Symposium totals" aria-busy={loading} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {metrics.map(({ label, value, icon: Icon, tone }) => (
                  <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <span className={`mb-4 grid size-10 place-items-center rounded-xl ${tone}`}><Icon aria-hidden="true" /></span>
                    <dt className="text-sm font-medium text-slate-600">{label}</dt>
                    <dd className="mt-1 font-bold tabular-nums">
                      {typeof value === "number" ? <span className="text-3xl">{value.toLocaleString()}</span> : value === null ? "…" : "Unavailable"}
                    </dd>
                  </div>
                ))}
              </dl>

              {reviews === null && <p role="status" className="rounded-xl bg-white p-5 text-sm text-slate-600">Loading review charts…</p>}
              {reviews === "unavailable" && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">Review data could not be loaded. Refresh data to try again.</p>}
              {reviews && reviews !== "unavailable" && <ReviewCharts data={reviews} total={total} />}
            </>
          )}
        </div>
      </main>
    </div>
  );
}

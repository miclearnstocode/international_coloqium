"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { FiBarChart2, FiCalendar, FiEye, FiFileText, FiRefreshCw, FiUsers } from "react-icons/fi";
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
    { label: "Abstract Submissions", value: reviews === "unavailable" ? reviews : counts ? total : null, icon: FiFileText, tone: "bg-blue-100 text-blue-700" },
    { label: "Awaiting Review", value: reviews === "unavailable" ? reviews : counts?.pending ?? null, icon: FiEye, tone: "bg-orange-100 text-orange-700" },
    { label: "User Accounts", value: users, icon: FiUsers, tone: "bg-emerald-100 text-emerald-700" },
    { label: "News & events", value: events, icon: FiCalendar, tone: "bg-purple-100 text-purple-700" },
  ];

  return (
    <div className="min-h-screen bg-[#fdfdfe] text-[#102044]">
      <div className="hidden lg:block"><Sidebar /></div>
      <main className="min-w-0 lg:ml-64">
        <AdminHeader />
        <div className="mx-auto max-w-[1500px] space-y-5 px-4 py-6 sm:px-6 xl:space-y-6 xl:px-8 xl:py-8">
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 sm:gap-5">
              <span className="grid size-14 shrink-0 place-items-center rounded-[1.4rem] bg-blue-50 text-blue-700 ring-1 ring-blue-100/60 sm:size-18">
                <FiBarChart2 aria-hidden className="size-7 sm:size-8" />
              </span>
              <div>
                <h1 className="text-3xl leading-tight font-bold tracking-tight sm:text-4xl">Dashboard</h1>
                <p className="mt-1 text-sm text-[#52658e] sm:text-base">Monitor symposium submissions, accounts, and events.</p>
              </div>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setReviews(null);
                setUsers(null);
                setEvents(null);
                setDenied(false);
                setRefresh((value) => value + 1);
              }}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-[#263e69] hover:bg-blue-50 disabled:opacity-60"
            >
              <FiRefreshCw aria-hidden className="size-5 text-blue-700" />
              {loading ? "Loading…" : "Refresh data"}
            </button>
          </header>

          {denied ? (
            <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
              This dashboard requires an administrator account.
            </p>
          ) : (
            <>
              <dl aria-label="Symposium totals" aria-busy={loading} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {metrics.map(({ label, value, icon: Icon, tone }) => (
                  <div key={label} className="flex min-h-25 items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-4 shadow-sm 2xl:gap-4">
                    <span className={"grid size-12 shrink-0 place-items-center rounded-full 2xl:size-15 " + tone}>
                      <Icon aria-hidden className="size-6 2xl:size-7" />
                    </span>
                    <div className="min-w-0">
                      <dt className="text-sm font-medium text-[#52658e]">{label}</dt>
                      <dd className="mt-1 leading-none font-bold tabular-nums">
                        {typeof value === "number" ? <span className="text-3xl 2xl:text-4xl">{value.toLocaleString()}</span> : value === null ? "…" : "Unavailable"}
                      </dd>
                    </div>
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

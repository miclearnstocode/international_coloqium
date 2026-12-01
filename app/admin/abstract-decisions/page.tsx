"use client";

import { useEffect, useState } from "react";
import {
  FiCheck, FiClock, FiCreditCard, FiEdit2, FiEye, FiFileText,
  FiLayers, FiRefreshCcw, FiSearch, FiShield, FiSlash, FiUser, FiX,
} from "react-icons/fi";
import { AdminHeader } from "@/app/admin/admin-components/AdminHeader";
import { Sidebar } from "@/app/admin/admin-components/Sidebar";
import { apiFetch } from "@/app/lib/api";
import PaymentReviewDialog, { type PaymentReview } from "./PaymentReviewDialog";

interface Decision {
  id: number;
  research_title: string;
  author: string;
  email_address: string;
  status: "pending" | "accepted" | "rejected";
  evaluator_name?: string | null;
  rejection_reason: string | null;
  email_status: "sent" | "pending" | "untracked";
  email_sent_at: string | null;
  payment_proof: { filename: string; review: PaymentReview | null } | null;
}

const abstractLabels = { pending: "Under review", accepted: "Accepted", rejected: "Rejected" };
const emailLabels = { sent: "Email sent", pending: "Email pending", untracked: "No email record" };
const paymentLabels = {
  awaiting: "Awaiting proof",
  proof: "Proof uploaded",
  paid: "Paid",
  rejected: "Payment rejected",
  none: "Not required",
};

const filters = [
  ["all", "All"],
  ["pending", "Under review"],
  ["accepted", "Accepted"],
  ["proof", "Proof to verify"],
  ["paid", "Paid"],
  ["rejected", "Rejected"],
] as const;

type Filter = typeof filters[number][0];

const pageSize = 4;
const controlClass = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-blue-300 bg-white px-4 text-sm font-semibold text-blue-700 shadow-sm hover:bg-blue-50 disabled:opacity-50";
const viewClass = "inline-flex min-h-10 min-w-24 items-center justify-center rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800";
const cellClass = "px-5 py-3.5 align-top";
const noteClass = "mt-1.5 block text-sm font-normal leading-snug text-[#52658e]";
const badgeColors = {
  neutral: "bg-slate-200/80 text-slate-700",
  blue: "bg-blue-100 text-blue-900",
  green: "bg-emerald-100 text-emerald-900",
  amber: "bg-amber-100 text-amber-900",
  red: "bg-red-100 text-red-800",
};

function Badge({ tone, icon: Icon, children }: {
  tone: keyof typeof badgeColors;
  icon: typeof FiCheck;
  children: string;
}) {
  return (
    <span className={"inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold leading-tight " + badgeColors[tone]}>
      <Icon aria-hidden className="size-4 shrink-0" />
      {children}
    </span>
  );
}

function paymentStatus(row: Decision): keyof typeof paymentLabels {
  if (row.status !== "accepted") return "none";
  if (!row.payment_proof) return "awaiting";
  const review = row.payment_proof.review;
  if (!review) return "proof";
  return review.status === "accepted" ? "paid" : "rejected";
}

export default function AbstractDecisionsPage() {
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [paymentId, setPaymentId] = useState<number | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await apiFetch("/api/admin/abstract-decisions", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) {
          const data = await response.json().catch(() => null);
          throw new Error(data?.detail || "Could not load abstract decisions (HTTP " + response.status + ").");
        }
        const data = await response.json();
        if (!controller.signal.aborted) setDecisions(data.decisions);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err instanceof TypeError
            ? "Could not reach the backend. Check that it is running and that the frontend API URL is correct."
            : err instanceof Error ? err.message : "Could not load abstract decisions.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [refresh]);

  const reviewingPayment = decisions.find((row) => row.id === paymentId);
  const proofCount = decisions.filter((row) => paymentStatus(row) === "proof").length;
  const counts = [
    { label: "Total", value: decisions.length, icon: FiLayers, card: "border-blue-100 bg-blue-50/80", circle: "bg-blue-600", wave: "bg-blue-100/80" },
    { label: "Under review", value: decisions.filter((row) => row.status === "pending").length, icon: FiEdit2, card: "border-emerald-100 bg-emerald-50/80", circle: "bg-emerald-600", wave: "bg-emerald-100/80" },
    { label: "Awaiting payment", value: decisions.filter((row) => paymentStatus(row) === "awaiting").length, icon: FiClock, card: "border-amber-100 bg-amber-50/60", circle: "bg-amber-500", wave: "bg-amber-100/70" },
    { label: "Proof to verify", value: proofCount, icon: FiShield, card: "border-emerald-100 bg-emerald-50/80", circle: "bg-emerald-600", wave: "bg-emerald-100/80" },
  ];
  const query = search.trim().toLowerCase();
  const matching = decisions.filter((row) => {
    const matchesFilter = filter === "proof" || filter === "paid"
      ? paymentStatus(row) === filter
      : filter === "all" || row.status === filter;
    return matchesFilter && [row.research_title, row.author, row.email_address]
      .some((value) => value.toLowerCase().includes(query));
  });
  const pageCount = Math.max(1, Math.ceil(matching.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const offset = (currentPage - 1) * pageSize;
  const visible = matching.slice(offset, offset + pageSize);
  const firstPageLink = Math.max(1, Math.min(currentPage - 1, pageCount - 2));
  const pageLinks = Array.from({ length: Math.min(3, pageCount) }, (_, index) => firstPageLink + index);

  return (
    <div className="flex min-h-screen bg-white text-[#0B2A4A]">
      <Sidebar />
      <main className="ml-64 min-w-0 flex-1">
        <AdminHeader />
        <section className="mx-auto max-w-[1500px] px-4 pb-8 pt-6 text-[#102044] sm:px-6 xl:px-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="grid size-14 shrink-0 place-items-center rounded-full bg-blue-100/80 text-blue-700 sm:size-17">
                <FiFileText aria-hidden className="size-7 sm:size-8" />
              </div>
              <div>
                <h1 className="text-2xl leading-tight font-bold tracking-tight sm:text-3xl">Abstract Submissions</h1>
                <p className="mt-1 text-sm text-[#52658e] sm:text-base">Manage and review all abstract submissions</p>
              </div>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => { setLoading(true); setError(""); setRefresh((value) => value + 1); }}
              className={controlClass}
            >
              <FiRefreshCcw aria-hidden className="size-5" /> Refresh
            </button>
          </div>

          <dl className="mb-5 grid grid-cols-1 gap-3 min-[550px]:grid-cols-2 xl:grid-cols-4">
            {counts.map(({ label, value, icon: Icon, card, circle, wave }) => (
              <div key={label} className={"relative isolate flex min-h-24 items-center gap-4 overflow-hidden rounded-2xl border px-4 py-3 xl:px-5 " + card}>
                <span aria-hidden className={"pointer-events-none absolute -right-8 -bottom-14 -z-10 h-24 w-44 -rotate-18 rounded-[50%] " + wave} />
                <span className={"grid size-12 shrink-0 place-items-center rounded-full text-white sm:size-13 " + circle}>
                  <Icon aria-hidden className="size-6" />
                </span>
                <div>
                  <dt className="text-sm font-medium leading-tight text-[#31466e]">{label}</dt>
                  <dd className="mt-1 text-3xl leading-none font-bold tracking-tight tabular-nums">{loading && !decisions.length ? "—" : value}</dd>
                </div>
              </div>
            ))}
          </dl>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-blue-100 bg-[#f3f7fd] p-1.5">
            <div role="group" aria-label="Filter submissions" className="flex flex-wrap items-center gap-1">
              {filters.map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={filter === value}
                  onClick={() => { setFilter(value); setPage(1); }}
                  className={"relative inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-medium whitespace-nowrap xl:px-4 " + (filter === value
                    ? "bg-[#103b80] text-white shadow-sm"
                    : "text-[#102044] hover:bg-blue-100")}
                >
                  {filter === value && <span aria-hidden className="absolute inset-x-3 -bottom-1.5 h-0.5 rounded-full bg-blue-700" />}
                  {label}
                  {value === "proof" && (
                    <span className={"rounded-full px-2 py-0.5 text-xs font-bold tabular-nums " + (filter === value ? "bg-white text-[#103b80]" : "bg-blue-100 text-blue-900")}>
                      {proofCount}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <FiSearch aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-[#52658e]" />
              <input
                type="search"
                aria-label="Search by title, author, or email"
                placeholder="Search title, author, email…"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                className="h-10 w-full rounded-xl border border-blue-100 bg-white pr-3 pl-10 text-sm placeholder:text-[#52658e]"
              />
            </div>
          </div>

          {loading && <p role="status" className="px-3 py-3 text-sm text-slate-600">Loading submissions…</p>}
          {error && <p role="alert" className="my-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
          {!error && (!loading || decisions.length > 0) && (
            <>
              <div className="overflow-x-auto rounded-2xl border border-blue-100 bg-white">
                <table className="w-full min-w-[760px] table-fixed text-left text-sm leading-snug">
                  <thead className="border-b border-blue-100 bg-[#eaf1fc] text-sm text-[#102044]">
                    <tr>
                      <th scope="col" className="w-[36%] px-5 py-3.5 font-semibold">Abstract</th>
                      <th scope="col" className="w-[20%] px-5 py-3.5 font-semibold">Abstract status</th>
                      <th scope="col" className="w-[23%] px-5 py-3.5 font-semibold">Payment status</th>
                      <th scope="col" className="px-5 py-3.5 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-100/80">
                    {visible.map((row) => {
                      const payment = paymentStatus(row);
                      const review = row.payment_proof?.review;
                      const proofNeedsReview = payment === "proof";
                      return (
                        <tr key={row.id} className="hover:bg-blue-50/30">
                          <th scope="row" className={cellClass + " wrap-break-word text-base font-bold"}>
                            {row.research_title}
                            <span className={noteClass + " flex items-start gap-2"}>
                              <FiUser aria-hidden className="mt-0.5 size-4 shrink-0" />
                              <span>{row.author} · {row.email_address}</span>
                            </span>
                          </th>
                          <td className={cellClass}>
                            <Badge
                              tone={row.status === "accepted" ? "green" : row.status === "rejected" ? "red" : "blue"}
                              icon={row.status === "accepted" ? FiCheck : row.status === "rejected" ? FiX : FiClock}
                            >
                              {abstractLabels[row.status]}
                            </Badge>
                            {row.evaluator_name && <span className={noteClass}>Evaluator: {row.evaluator_name}</span>}
                            {row.status === "rejected" && (
                              <span className={noteClass + " wrap-break-word whitespace-pre-wrap"}>{row.rejection_reason || "No reason recorded"}</span>
                            )}
                            {row.status !== "pending" && payment !== "awaiting" && (
                              <span className={noteClass}>
                                {emailLabels[row.email_status]}
                                {row.email_sent_at && <> · <time dateTime={row.email_sent_at}>{new Date(row.email_sent_at).toLocaleString()}</time></>}
                              </span>
                            )}
                          </td>
                          <td className={cellClass}>
                            <Badge
                              tone={proofNeedsReview ? "amber" : payment === "paid" ? "green" : payment === "rejected" ? "red" : payment === "awaiting" ? "blue" : "neutral"}
                              icon={payment === "none" ? FiSlash : payment === "awaiting" ? FiClock : payment === "paid" ? FiCheck : FiCreditCard}
                            >
                              {paymentLabels[payment]}
                            </Badge>
                            {payment === "rejected" && review?.reason && <span className={noteClass + " wrap-break-word"}>Reason: {review.reason}</span>}
                            {payment === "awaiting" && (
                              <span className={noteClass}>
                                {emailLabels[row.email_status]}
                                {row.email_sent_at && <> · <time dateTime={row.email_sent_at}>{new Date(row.email_sent_at).toLocaleString()}</time></>}
                              </span>
                            )}
                            {review && <span className={noteClass}>{review.email_status === "sent" ? "Payment email sent" : "Payment email pending"}</span>}
                          </td>
                          <td className={cellClass}>
                            {row.payment_proof ? (
                              <button type="button" onClick={() => setPaymentId(row.id)} className={proofNeedsReview ? controlClass : viewClass}>
                                {proofNeedsReview ? <><FiEye aria-hidden className="size-5" /> Review proof</> : "View"}
                              </button>
                            ) : <span className={noteClass}>—</span>}
                          </td>
                        </tr>
                      );
                    })}
                    {!visible.length && (
                      <tr><td colSpan={4} className="px-3 py-5 text-slate-600">No submissions in this view.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1 text-sm text-[#52658e]">
                <p aria-live="polite">Showing {visible.length ? offset + 1 : 0}–{offset + visible.length} of {matching.length}</p>
                {pageCount > 1 && (
                  <nav aria-label="Submission pages" className="flex items-center gap-2">
                    <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="rounded-xl border border-blue-100 px-3 py-2 hover:bg-blue-50 disabled:opacity-50">Prev</button>
                    {pageLinks.map((number) => (
                      <button
                        type="button"
                        key={number}
                        aria-label={"Page " + number}
                        aria-current={currentPage === number ? "page" : undefined}
                        onClick={() => setPage(number)}
                        className="grid size-8 place-items-center rounded-full hover:bg-blue-50 aria-[current=page]:bg-blue-700 aria-[current=page]:font-bold aria-[current=page]:text-white"
                      >
                        {number}
                      </button>
                    ))}
                    <button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} className="rounded-xl border border-blue-100 px-3 py-2 hover:bg-blue-50 disabled:opacity-50">Next</button>
                  </nav>
                )}
              </div>
            </>
          )}

          {reviewingPayment?.payment_proof && (
            <PaymentReviewDialog
              key={reviewingPayment.id}
              submissionId={reviewingPayment.id}
              title={reviewingPayment.research_title}
              filename={reviewingPayment.payment_proof.filename}
              review={reviewingPayment.payment_proof.review}
              onClose={() => setPaymentId(null)}
              onReviewed={(review) => setDecisions((items) => items.map((item) =>
                item.id === reviewingPayment.id && item.payment_proof
                  ? { ...item, payment_proof: { ...item.payment_proof, review } }
                  : item
              ))}
            />
          )}
        </section>
      </main>
    </div>
  );
}

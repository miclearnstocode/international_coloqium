"use client";

import { useEffect, useState } from "react";
import {
  FiCheck, FiClock, FiCreditCard, FiEdit2, FiEye, FiFileText,
  FiLayers, FiRefreshCcw, FiSearch, FiShield, FiSlash, FiUser, FiX,
} from "react-icons/fi";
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
const controlClass = "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#4FC3F7]/55 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#0B2A4A] shadow-sm hover:bg-[#4FC3F7]/10 disabled:opacity-50";
const viewClass = "inline-flex min-h-10 min-w-24 items-center justify-center rounded-xl bg-[#0B2A4A] px-4 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0A2540]";
const cellClass = "px-5 py-3.5 align-top";
const noteClass = "mt-1.5 block text-sm font-normal leading-snug text-[#0A2540]/75";
const badgeColors = {
  neutral: "bg-[#F5F6FA] text-[#0A2540]/85",
  blue: "bg-[#4FC3F7]/20 text-[#0A2540]",
  green: "bg-[#76B947]/22 text-[#1b5e20]",
  amber: "bg-[#F0C674]/30 text-[#0A2540]",
  red: "bg-[#0B2A4A]/14 text-[#0B2A4A]",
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
        const response = await apiFetch("/api/master/abstract-decisions", {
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
    { label: "Total", value: decisions.length, icon: FiLayers, card: "border-[#4FC3F7]/23 bg-[#4FC3F7]/9", circle: "bg-[#0B2A4A] text-[#FFFFFF]", wave: "bg-[#4FC3F7]/16" },
    { label: "Under review", value: decisions.filter((row) => row.status === "pending").length, icon: FiEdit2, card: "border-[#76B947]/22 bg-[#76B947]/9", circle: "bg-[#1b5e20] text-[#FFFFFF]", wave: "bg-[#76B947]/16" },
    { label: "Awaiting payment", value: decisions.filter((row) => paymentStatus(row) === "awaiting").length, icon: FiClock, card: "border-[#D5A54D]/25 bg-[#F0C674]/12", circle: "bg-[#F0C674] text-[#0A2540]", wave: "bg-[#F0C674]/24" },
    { label: "Proof to verify", value: proofCount, icon: FiShield, card: "border-[#76B947]/22 bg-[#76B947]/9", circle: "bg-[#1b5e20] text-[#FFFFFF]", wave: "bg-[#76B947]/16" },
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
    <section className="rounded-2xl border border-[#0A2540]/10 bg-[#FFFFFF] p-4 shadow-sm sm:p-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="grid size-14 shrink-0 place-items-center rounded-full bg-[#4FC3F7]/16 text-[#0B2A4A] sm:size-17">
            <FiFileText aria-hidden className="size-7 sm:size-8" />
          </div>
          <div>
            <h2 className="text-2xl leading-tight font-bold tracking-tight sm:text-3xl">Abstract Decisions</h2>
            <p className="mt-1 text-sm text-[#0A2540]/75 sm:text-base">View evaluator decisions and review submitted proofs of payment.</p>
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
            <span className={"grid size-12 shrink-0 place-items-center rounded-full sm:size-13 " + circle}>
              <Icon aria-hidden className="size-6" />
            </span>
            <div>
              <dt className="text-sm font-medium leading-tight text-[#0B2A4A]">{label}</dt>
              <dd className="mt-1 text-3xl leading-none font-bold tracking-tight tabular-nums">{loading && !decisions.length ? "—" : value}</dd>
            </div>
          </div>
        ))}
      </dl>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#4FC3F7]/23 bg-[#F5F6FA] p-1.5">
        <div role="group" aria-label="Filter submissions" className="flex flex-wrap items-center gap-1">
          {filters.map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={filter === value}
              onClick={() => { setFilter(value); setPage(1); }}
              className={"relative inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-medium whitespace-nowrap xl:px-4 " + (filter === value
                ? "bg-[#0B2A4A] text-[#FFFFFF] shadow-sm"
                : "text-[#0A2540] hover:bg-[#4FC3F7]/20")}
            >
              {filter === value && <span aria-hidden className="absolute inset-x-3 -bottom-1.5 h-0.5 rounded-full bg-[#0B2A4A]" />}
              {label}
              {value === "proof" && (
                <span className={"rounded-full px-2 py-0.5 text-xs font-bold tabular-nums " + (filter === value ? "bg-[#FFFFFF] text-[#0B2A4A]" : "bg-[#4FC3F7]/20 text-[#0A2540]")}>
                  {proofCount}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <FiSearch aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-[#0A2540]/75" />
          <input
            type="search"
            aria-label="Search by title, author, or email"
            placeholder="Search title, author, email…"
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            className="h-10 w-full rounded-xl border border-[#4FC3F7]/23 bg-[#FFFFFF] pr-3 pl-10 text-sm placeholder:text-[#0A2540]/75"
          />
        </div>
      </div>

      {loading && <p role="status" className="px-3 py-3 text-sm text-[#0A2540]/75">Loading submissions…</p>}
      {error && <p role="alert" className="my-3 rounded-lg bg-[#0B2A4A]/8 p-3 text-sm text-[#0B2A4A]">{error}</p>}
      {!error && (!loading || decisions.length > 0) && (
        <>
          <div className="overflow-x-auto rounded-2xl border border-[#4FC3F7]/23 bg-[#FFFFFF]">
            <table className="w-full min-w-[760px] table-fixed text-left text-sm leading-snug">
              <thead className="border-b border-[#4FC3F7]/23 bg-[#4FC3F7]/14 text-sm text-[#0A2540]">
                <tr>
                  <th scope="col" className="w-[36%] px-5 py-3.5 font-semibold">Abstract</th>
                  <th scope="col" className="w-[20%] px-5 py-3.5 font-semibold">Abstract status</th>
                  <th scope="col" className="w-[23%] px-5 py-3.5 font-semibold">Payment status</th>
                  <th scope="col" className="px-5 py-3.5 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B2A4A]/8">
                {visible.map((row) => {
                  const payment = paymentStatus(row);
                  const review = row.payment_proof?.review;
                  const proofNeedsReview = payment === "proof";
                  return (
                    <tr key={row.id} className="hover:bg-[#4FC3F7]/5">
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
                  <tr><td colSpan={4} className="px-3 py-5 text-[#0A2540]/75">No submissions in this view.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-1 text-sm text-[#0A2540]/75">
            <p aria-live="polite">Showing {visible.length ? offset + 1 : 0}–{offset + visible.length} of {matching.length}</p>
            {pageCount > 1 && (
              <nav aria-label="Submission pages" className="flex items-center gap-2">
                <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="rounded-xl border border-[#4FC3F7]/23 px-3 py-2 hover:bg-[#4FC3F7]/10 disabled:opacity-50">Prev</button>
                {pageLinks.map((number) => (
                  <button
                    type="button"
                    key={number}
                    aria-label={"Page " + number}
                    aria-current={currentPage === number ? "page" : undefined}
                    onClick={() => setPage(number)}
                    className="grid size-8 place-items-center rounded-full hover:bg-[#4FC3F7]/10 aria-[current=page]:bg-[#0B2A4A] aria-[current=page]:font-bold aria-[current=page]:text-[#FFFFFF]"
                  >
                    {number}
                  </button>
                ))}
                <button type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} className="rounded-xl border border-[#4FC3F7]/23 px-3 py-2 hover:bg-[#4FC3F7]/10 disabled:opacity-50">Next</button>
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
  );
}

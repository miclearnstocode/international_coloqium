"use client";

import { useEffect, useRef, useState } from "react";
import { FaChartBar, FaChartLine, FaChartPie, FaCheckCircle, FaHourglassHalf, FaPaperPlane, FaTimesCircle } from "react-icons/fa";
import Link from "next/link";
import { useEvaluatorSubmissions, type Submission } from "./useEvaluatorSubmissions";

const overviewPanel = "min-w-0 rounded-2xl border border-[#0A2540]/10 bg-white p-4 shadow-sm sm:p-5";

function SubTrackDistributionChart({ subTracks }: { subTracks: [string, number][] }) {
  const plotRegion = useRef<HTMLDivElement>(null);
  const [regionWidth, setRegionWidth] = useState(0);
  const hasSubTracks = subTracks.length > 0;
  const width = Math.max(regionWidth, 340, subTracks.length * 164);

  useEffect(() => {
    const region = plotRegion.current;
    if (!region) return;
    const observer = new ResizeObserver(([entry]) => setRegionWidth(Math.floor(entry.contentRect.width)));
    observer.observe(region);
    return () => observer.disconnect();
  }, [hasSubTracks]);
  const bottom = 154;
  const top = 25;
  const step = Math.max(1, Math.ceil(Math.max(0, ...subTracks.map(([, count]) => count)) / 3));
  const ticks = [0, step, step * 2, step * 3];
  const y = (count: number) => bottom - (count / (step * 3)) * (bottom - top);
  const points = subTracks.map(([subTrack, count], index) => ({
    subTrack,
    count,
    x: 44 + ((index + 0.5) * (width - 52)) / subTracks.length,
    y: y(count),
  }));

  const line = points.map(({ x, y: position }) => `${x},${position}`).join(" ");

  return (
    <div className={overviewPanel}>
      <h3 className="flex items-center gap-3 text-lg font-bold">
        <FaChartLine aria-hidden className="text-[#0A2540]" /> Submission distribution by sub-track
      </h3>
      {!hasSubTracks ? (
        <p className="mt-4 text-sm text-zinc-600">No submissions yet.</p>
      ) : (
        <div ref={plotRegion} className="mt-3 overflow-x-auto" role="region" aria-label="Scientific sub-track distribution chart" tabIndex={0}>
          <svg
            viewBox={`0 0 ${width} 186`}
            className="block w-full"
            style={{ minWidth: width }}
            role="img"
            aria-label={points.map(({ subTrack, count }) => `${subTrack}: ${count}`).join("; ")}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1="44" y1={y(tick)} x2={width - 8} y2={y(tick)} stroke="#DCE8F2" />
                <text x="38" y={y(tick)} dy="0.35em" textAnchor="end" className="fill-zinc-600 text-[11px]">{tick}</text>
              </g>
            ))}
            {points.length > 1 && (
              <>
                <polygon points={`${points[0].x},${bottom} ${line} ${points[points.length - 1].x},${bottom}`} fill="#F2F9FF" />
                <polyline points={line} fill="none" stroke="#0A2540" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              </>
            )}
            {points.map(({ subTrack, count, x, y: position }) => (
              <g key={subTrack}>
                <title>{`${subTrack}: ${count}`}</title>
                <circle cx={x} cy={position} r="5" fill="#28650C" stroke="white" strokeWidth="1.5" />
                <text x={x} y={position - 9} textAnchor="middle" className="fill-[#0B2A4A] text-[11px] font-bold">{count}</text>
                <text x={x} y="177" textAnchor="middle" className="fill-zinc-600 text-[11px]">
                  {subTrack.length > 24 ? subTrack.slice(0, 23) + "…" : subTrack}
                </text>
              </g>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
}

function EvaluationOverview({ submissions }: { submissions: Submission[] }) {
  const total = submissions.length;
  const pending = submissions.filter(({ status }) => status === "pending").length;
  const accepted = submissions.filter(({ status }) => status === "accepted").length;
  const rejected = submissions.filter(({ status }) => status === "rejected").length;
  const other = total - pending - accepted - rejected;
  const metrics = [
    { label: "Total Submissions", value: total, tint: "to-[#F2F9FF]/65", accent: "bg-[#4FC3F7]", iconStyle: "bg-[#F2F9FF] text-[#0A2540]", Icon: FaPaperPlane },
    { label: "Pending", value: pending, tint: "to-[#FFF3D9]/30", accent: "bg-[#D5A54D]", iconStyle: "bg-[#FFF3D9]/70 text-[#805400]", Icon: FaHourglassHalf },
    { label: "Accepted", value: accepted, tint: "to-[#E9F5E1]/40", accent: "bg-[#76B947]", iconStyle: "bg-[#E9F5E1]/70 text-[#28650C]", Icon: FaCheckCircle },
    { label: "Rejected", value: rejected, tint: "to-rose-50/65", accent: "bg-[#A73747]", iconStyle: "bg-rose-50 text-rose-800", Icon: FaTimesCircle },
  ];
  const statuses = [
    { label: "Pending", count: pending, color: "#D5A54D" },
    { label: "Accepted", count: accepted, color: "#449821" },
    { label: "Rejected", count: rejected, color: "#A73747" },
    ...(other ? [{ label: "Other", count: other, color: "#64748B" }] : []),
  ];
  const radius = 54;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;
  const activeStatuses = statuses.filter(({ count }) => count > 0);
  let offset = 0;
  const segments = activeStatuses.map(({ label, count, color }) => {
    const length = count / total * circumference;
    const rounded = length > strokeWidth + 6;
    const inset = Math.min(length / 4, rounded ? (strokeWidth + 3) / 2 : 1.5);
    const segment = { label, color, rounded, start: offset + inset, length: length - 2 * inset };
    offset += length;
    return segment;
  });
  const countsBySubTrack = new Map<string, [string, number]>();
  for (const { specific_track } of submissions) {
    const label = specific_track?.trim().replace(/\s+/g, " ") || "Unassigned sub-track";
    const key = label.toLowerCase();
    const subTrack = countsBySubTrack.get(key);
    if (subTrack) {
      subTrack[1] += 1;
    } else {
      countsBySubTrack.set(key, [label, 1]);
    }
  }
  const subTracks = [...countsBySubTrack.values()];
  const bars = [...subTracks].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const orderedSubTracks = [...subTracks].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  const assignedTrackName = submissions.find(({ track_name }) => track_name)?.track_name;
  const maxSubTrackCount = bars[0]?.[1] ?? 1;

  return (
    <section id="overview" aria-labelledby="overview-heading" className="space-y-4">
      <h2 id="overview-heading" className="border-l-4 border-[#0A2540] pl-3 text-2xl font-bold tracking-tight">Overview</h2>
      <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {metrics.map(({ label, value, tint, accent, iconStyle, Icon }) => (
          <div key={label}
            className={`@container relative isolate min-w-0 overflow-hidden rounded-2xl border border-[#0A2540]/7 bg-linear-to-br from-white via-white shadow-sm shadow-[#0A2540]/6 ${tint}`}>
            <div className="flex min-h-26 items-center gap-3 px-4 py-4 @min-[300px]:gap-5 @min-[300px]:px-6">
              <span className={`grid size-12 shrink-0 place-items-center rounded-full text-2xl @min-[260px]:size-16 @min-[260px]:text-3xl ${iconStyle}`}>
                <Icon aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <dt className="text-sm leading-tight font-medium @min-[300px]:text-base">{label}</dt>
                <dd className="mt-1.5 text-3xl leading-none font-bold tabular-nums @min-[300px]:text-4xl">{value}</dd>
              </div>
              <span aria-hidden className="hidden h-12 shrink-0 self-end items-end gap-1 opacity-18 @min-[280px]:flex">
                <span className={`h-2.5 w-2.5 rounded-xs @min-[330px]:w-3.5 ${accent}`} />
                <span className={`h-5 w-2.5 rounded-xs @min-[330px]:w-3.5 ${accent}`} />
                <span className={`h-8 w-2.5 rounded-xs @min-[330px]:w-3.5 ${accent}`} />
                <span className={`h-11 w-2.5 rounded-xs @min-[330px]:w-3.5 ${accent}`} />
              </span>
            </div>
            <span aria-hidden className={`absolute inset-x-0 bottom-0 h-0.5 opacity-70 mask-r-from-15% mask-r-to-100% ${accent}`} />
          </div>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-[4fr_5fr]">
        <div className={overviewPanel}>
          <h3 className="flex items-center gap-3 text-lg font-bold"><FaChartPie aria-hidden /> Review status</h3>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-4 sm:gap-6">
            <div className="relative grid size-32 shrink-0 place-items-center sm:size-36" aria-hidden="true">
              <svg viewBox="0 0 128 128" className="absolute inset-0 size-full">
                <g transform="rotate(-90 64 64)" fill="none" strokeWidth={strokeWidth}>
                  {segments.length <= 1 ? (
                    <circle cx="64" cy="64" r={radius} stroke={segments[0]?.color ?? "#E5E7EB"} />
                  ) : segments.map(({ label, color, rounded, start, length }) => (
                    <circle
                      key={label}
                      cx="64"
                      cy="64"
                      r={radius}
                      stroke={color}
                      strokeLinecap={rounded ? "round" : "butt"}
                      strokeDasharray={`${length} ${circumference - length}`}
                      strokeDashoffset={-start}
                    />
                  ))}
                </g>
              </svg>
              <div className="relative text-center">
                <p className="text-2xl leading-none font-bold tabular-nums">{total}</p>
                <p className="mt-1 text-xs text-slate-600">Total</p>
              </div>
            </div>
            <ul className="min-w-36 flex-1 space-y-2 text-sm">
              {statuses.map(({ label, count, color }) => (
                <li key={label} className="flex items-center gap-3 rounded-xl bg-[#F2F9FF] px-3 py-2.5">
                  <span aria-hidden="true" className="size-3 rounded-full" style={{ backgroundColor: color }} />
                  <span>{label}</span>
                  <strong className="ml-auto tabular-nums">{count}</strong>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={overviewPanel}>
          <h3 className="flex items-center gap-3 text-lg font-bold"><FaChartBar aria-hidden /> Submissions by sub-track</h3>
          {assignedTrackName && <p className="mt-1 text-sm text-slate-600">{assignedTrackName}</p>}
          {bars.length === 0 ? (
            <p className="mt-4 text-sm text-zinc-600">No submissions yet.</p>
          ) : (
            <ul className="mt-5 space-y-5">
              {bars.map(([subTrack, count]) => (
                <li key={subTrack}>
                  <div className="mb-2 flex items-baseline justify-between gap-3 text-sm font-medium">
                    <span>{subTrack}</span>
                    <strong className="tabular-nums">{count}</strong>
                  </div>
                  <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-[#F2F9FF]">
                    <div className="h-full rounded-full bg-[#0A2540]" style={{ width: (count / maxSubTrackCount * 100) + "%" }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0 lg:col-span-2">
          <SubTrackDistributionChart subTracks={orderedSubTracks} />
        </div>
      </div>
    </section>
  );
}

export default function EvaluatorOverviewPage() {
  const { submissions, loading, loaded, error, refresh } = useEvaluatorSubmissions();

  if (loaded) return (
    <>
      {error && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Could not refresh the overview. Showing the last synced totals.</p>}
      {submissions.some((item) => item.track_changes.some((change) => change.status !== "pending")) && (
        <Link href="/evaluator/submissions#track-change-notifications" className="block rounded-xl border border-sky-200 bg-white p-4 font-semibold underline">
          View your track-change decision notifications
        </Link>
      )}
      <EvaluationOverview submissions={submissions.filter((item) => item.assigned)} />
    </>
  );

  return (
    <div className="rounded-xl border border-zinc-100 bg-white p-5 shadow-sm">
      {loading && <p role="status">Loading overview…</p>}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <span>{error}</span>
          <button type="button" onClick={refresh} className="font-semibold underline">Try again</button>
        </div>
      )}
    </div>
  );
}

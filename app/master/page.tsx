"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FaArrowRight, FaChartBar, FaChartLine, FaChartPie, FaCheckCircle, FaHourglassHalf, FaPaperPlane, FaTimesCircle } from "react-icons/fa";
import { useMasterSubmissions, type ScientificTrack, type Submission } from "./useEvaluatorSubmissions";

const overviewLink = "inline-flex shrink-0 items-center gap-2 rounded-full border border-[#0A2540]/8 bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold shadow-sm hover:bg-[#4FC3F7]/12 focus-visible:outline-2";
const overviewPanel = "min-w-0 rounded-2xl border border-[#0A2540]/8 bg-[#FFFFFF] p-4 shadow-sm shadow-[#0A2540]/5 sm:p-5";

function TrackDistributionChart({ tracks }: { tracks: [string, number][] }) {
  const plotRegion = useRef<HTMLDivElement>(null);
  const [regionWidth, setRegionWidth] = useState(0);
  const hasTracks = tracks.length > 0;
  const width = Math.max(regionWidth, 340, tracks.length * 92);

  useEffect(() => {
    const region = plotRegion.current;
    if (!region) return;
    const observer = new ResizeObserver(([entry]) => setRegionWidth(Math.floor(entry.contentRect.width)));
    observer.observe(region);
    return () => observer.disconnect();
  }, [hasTracks]);
  const bottom = 154;
  const top = 25;
  const step = Math.max(1, Math.ceil(Math.max(0, ...tracks.map(([, count]) => count)) / 3));
  const ticks = [0, step, step * 2, step * 3];
  const y = (count: number) => bottom - (count / (step * 3)) * (bottom - top);
  const points = tracks.map(([track, count], index) => ({
    track,
    count,
    x: 44 + ((index + 0.5) * (width - 52)) / tracks.length,
    y: y(count),
  }));

  const line = points.map(({ x, y: position }) => `${x},${position}`).join(" ");

  return (
    <div className={overviewPanel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-3 text-lg font-bold">
          <FaChartLine aria-hidden className="text-[#0A2540]" /> Submission distribution by track
        </h3>
        <Link href="/master/submissions" className={overviewLink}>View submissions <FaArrowRight aria-hidden /></Link>
      </div>
      {!hasTracks ? (
        <p className="mt-4 text-sm text-[#0A2540]/75">No submissions yet.</p>
      ) : (
        <div ref={plotRegion} className="mt-3 overflow-x-auto" role="region" aria-label="Scientific track distribution chart" tabIndex={0}>
          <svg
            viewBox={`0 0 ${width} 186`}
            className="block w-full"
            style={{ minWidth: width }}
            role="img"
            aria-label={points.map(({ track, count }) => `${track}: ${count}`).join("; ")}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1="44" y1={y(tick)} x2={width - 8} y2={y(tick)} stroke="#0B2A4A" strokeOpacity="0.12" />
                <text x="38" y={y(tick)} dy="0.35em" textAnchor="end" className="fill-[#0A2540]/75 text-[11px]">{tick}</text>
              </g>
            ))}
            {points.length > 1 && (
              <>
                <polygon points={`${points[0].x},${bottom} ${line} ${points[points.length - 1].x},${bottom}`} fill="#4FC3F7" fillOpacity="0.10" />
                <polyline points={line} fill="none" stroke="#0B2A4A" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
              </>
            )}
            {points.map(({ track, count, x, y: position }) => (
              <g key={track}>
                <title>{`${track}: ${count}`}</title>
                <circle cx={x} cy={position} r="5" fill="#4FC3F7" stroke="#FFFFFF" strokeWidth="1.5" />
                <text x={x} y={position - 9} textAnchor="middle" className="fill-[#0B2A4A] text-[11px] font-bold">{count || "-"}</text>
                <text x={x} y="177" textAnchor="middle" className="fill-[#0A2540]/75 text-[11px]">
                  {track.match(/^Track\s+\d+/i)?.[0] ?? (track.length > 14 ? track.slice(0, 13) + "…" : track)}
                </text>
              </g>
            ))}
          </svg>
        </div>
      )}
    </div>
  );
}

function MasterOverview({ submissions, scientificTracks }: { submissions: Submission[]; scientificTracks: ScientificTrack[] }) {
  const total = submissions.length;
  const pending = submissions.filter(({ status }) => status === "pending").length;
  const accepted = submissions.filter(({ status }) => status === "accepted").length;
  const rejected = submissions.filter(({ status }) => status === "rejected").length;
  const other = total - pending - accepted - rejected;
  const metrics = [
    { label: "Total Submissions", value: total, tint: "to-[#4FC3F7]/10", accent: "bg-[#4FC3F7]", iconStyle: "bg-[#4FC3F7]/12 text-[#0A2540]", Icon: FaPaperPlane },
    { label: "Pending", value: pending, tint: "to-[#F0C674]/14", accent: "bg-[#D5A54D]", iconStyle: "bg-[#F0C674]/28 text-[#0B2A4A]", Icon: FaHourglassHalf },
    { label: "Accepted", value: accepted, tint: "to-[#76B947]/10", accent: "bg-[#76B947]", iconStyle: "bg-[#76B947]/20 text-[#1b5e20]", Icon: FaCheckCircle },
    { label: "Rejected", value: rejected, tint: "to-[#A73747]/5", accent: "bg-[#A73747]", iconStyle: "bg-[#A73747]/10 text-[#A73747]", Icon: FaTimesCircle },
  ];
  const statuses = [
    { label: "Pending", count: pending, color: "#D5A54D" },
    { label: "Accepted", count: accepted, color: "#76B947" },
    { label: "Rejected", count: rejected, color: "#A73747" },
    ...(other ? [{ label: "Other", count: other, color: "#4FC3F7" }] : []),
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
  const countsByTrack = new Map<number | null, [string, number]>(
    scientificTracks.map(({ track_id, track_name }) => [track_id, [track_name, 0]]),
  );
  for (const { track_id, track_name } of submissions) {
    const id = track_id ?? null;
    const track = countsByTrack.get(id);
    if (track) {
      track[1] += 1;
    } else {
      countsByTrack.set(id, [track_name ?? (id === null ? "Unassigned track" : `Track ID ${id}`), 1]);
    }
  }
  const tracks = [...countsByTrack.values()];
  const bars = [...tracks].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const orderedTracks = [...tracks].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }));
  const maxTrackCount = Math.max(1, bars[0]?.[1] ?? 0);

  return (
    <section id="overview" aria-labelledby="overview-heading" className="space-y-4">
      <h2 id="overview-heading" className="border-l-4 border-[#4FC3F7]/65 pl-3 text-2xl font-bold tracking-tight">Overview</h2>
      <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4 lg:gap-4">
        {metrics.map(({ label, value, tint, accent, iconStyle, Icon }) => (
          <div key={label}
            className={`@container relative isolate min-w-0 overflow-hidden rounded-2xl border border-[#0A2540]/7 bg-linear-to-br from-[#FFFFFF] via-[#FFFFFF] shadow-sm shadow-[#0A2540]/6 ${tint}`}>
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

      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
        <div className={overviewPanel + " relative isolate flex flex-col overflow-hidden"}>
          <span aria-hidden className="pointer-events-none absolute -bottom-24 -left-24 -z-10 h-36 w-80 rotate-12 rounded-[50%] bg-[#4FC3F7]/9" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-3 text-lg font-bold"><FaChartPie aria-hidden /> Review status</h3>
            <Link href="/master/abstract-decisions" className={overviewLink}>View details <FaArrowRight aria-hidden /></Link>
          </div>
          <div className="mt-5 flex flex-1 flex-wrap items-center justify-center gap-4 sm:gap-6">
            <div className="relative grid size-32 shrink-0 place-items-center sm:size-40 xl:size-44" aria-hidden="true">
              <svg viewBox="0 0 128 128" className="absolute inset-0 size-full">
                <g transform="rotate(-90 64 64)" fill="none" strokeWidth={strokeWidth}>
                  {segments.length <= 1 ? (
                    <circle cx="64" cy="64" r={radius} stroke={segments[0]?.color ?? "#F5F6FA"} />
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
                <p className="mt-1 text-xs text-[#0A2540]/75">Total</p>
              </div>
            </div>
            <ul className="min-w-36 flex-1 space-y-2 text-sm">
              {statuses.map(({ label, count, color }) => (
                <li key={label} className="flex items-center gap-3 rounded-full bg-[#4FC3F7]/8 px-4 py-2.5">
                  <span aria-hidden="true" className="size-3 rounded-full" style={{ backgroundColor: color }} />
                  <span>{label}</span>
                  <strong className="ml-auto tabular-nums">{count}</strong>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className={overviewPanel}>
          <h3 className="flex items-center gap-3 text-lg font-bold"><FaChartBar aria-hidden /> Submissions by scientific track</h3>
          {bars.length === 0 ? (
            <p className="mt-4 text-sm text-[#0A2540]/75">No submissions yet.</p>
          ) : (
            <ul className="mt-5 space-y-5">
              {bars.map(([track, count]) => (
                <li key={track} className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="mb-1.5 text-sm font-medium">{track}</p>
                    <div aria-hidden className="h-2.5 overflow-hidden rounded-full bg-[#4FC3F7]/12">
                      <div className="h-full rounded-full bg-linear-to-r from-[#0B2A4A] to-[#4FC3F7]" style={{ width: (count / maxTrackCount * 100) + "%" }} />
                    </div>
                  </div>
                  <strong className="grid min-w-10 place-items-center rounded-full bg-[#4FC3F7]/12 px-2 py-1 text-sm tabular-nums"
                    aria-label={count === 0 ? "No submissions" : undefined}>{count || "-"}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0 lg:col-span-2">
          <TrackDistributionChart tracks={orderedTracks} />
        </div>
      </div>
    </section>
  );
}

export default function MasterOverviewPage() {
  const { submissions, tracks, loading, loaded, error, refresh } = useMasterSubmissions();

  if (loaded) return (
    <>
      {error && <p role="status" className="rounded-lg border border-[#D5A54D]/45 bg-[#F0C674]/20 p-4 text-sm text-[#0A2540]">Could not refresh the overview. Showing the last synced totals.</p>}
      <Link href="/master/track-change-requests" className={overviewLink + " w-fit"}>
        Review track-change requests <FaArrowRight aria-hidden />
      </Link>
      <MasterOverview submissions={submissions} scientificTracks={tracks} />
    </>
  );

  return (
    <div className="rounded-xl border border-[#0B2A4A]/10 bg-[#FFFFFF] p-5 shadow-sm">
      {loading && <p role="status">Loading overview…</p>}
      {error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#D5A54D]/45 bg-[#F0C674]/20 p-4 text-sm text-[#0A2540]">
          <span>{error}</span>
          <button type="button" onClick={refresh} className="font-semibold underline">Try again</button>
        </div>
      )}
    </div>
  );
}

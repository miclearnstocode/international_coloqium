import { FiActivity, FiList, FiPieChart } from "react-icons/fi";

const statuses = [
  { key: "pending", label: "Pending", color: "#f28b0c" },
  { key: "accepted", label: "Accepted", color: "#10ad56" },
  { key: "rejected", label: "Rejected", color: "#ed3151" },
] as const;

export type ReviewStatus = (typeof statuses)[number]["key"];
export interface ReviewData {
  counts: Record<ReviewStatus, number>;
  months: Record<string, number>;
}

const card = "min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";
const monthFormat = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });

function SubmissionTrend({ months }: { months: ReviewData["months"] }) {
  const dates = Object.keys(months).sort();
  if (!dates.length) {
    return <p className="mt-5 text-sm text-slate-600">No dated submissions to chart yet.</p>;
  }

  const cursor = new Date(dates[0] + "-01T00:00:00Z");
  const points = [];
  while (cursor.toISOString().slice(0, 7) <= dates[dates.length - 1]) {
    points.push({
      label: monthFormat.format(cursor),
      count: months[cursor.toISOString().slice(0, 7)] ?? 0,
    });
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  const peak = Math.max(...points.map(({ count }) => count));
  const tickStep = Math.max(1, Math.ceil(peak / 4));
  const topTick = Math.max(tickStep, Math.ceil(peak / tickStep) * tickStep);
  const ticks = Array.from({ length: topTick / tickStep + 1 }, (_, index) => index * tickStep);
  const x = (index: number) => points.length === 1 ? 320 : 56 + index * 544 / (points.length - 1);
  const y = (count: number) => 126 - count / topTick * 100;
  const line = points.map(({ count }, index) => x(index) + "," + y(count)).join(" ");
  const firstX = x(0);
  const lastX = x(points.length - 1);

  return (
    <>
      <svg viewBox="0 0 640 155" className="mt-2 w-full" role="img" aria-label="Monthly abstract submission counts">
        <title>Monthly abstract submission counts</title>
        <defs>
          <linearGradient id="submission-area" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2563eb" stopOpacity=".18" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity=".03" />
          </linearGradient>
        </defs>
        <line x1="32" x2="32" y1={y(topTick)} y2={y(0)} stroke="#e2e8f0" />
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1="32" x2="626" y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" />
            <text x="25" y={y(tick)} textAnchor="end" dominantBaseline="middle" className="fill-[#52658e] text-[10px]">{tick}</text>
          </g>
        ))}
        {points.length > 1 && (
          <polygon fill="url(#submission-area)" points={firstX + "," + y(0) + " " + line + " " + lastX + "," + y(0)} />
        )}
        <polyline fill="none" stroke="#0860ec" strokeWidth="2.4" strokeLinejoin="round" points={line} />
        {points.map(({ label, count }, index) => (
          <circle key={label} cx={x(index)} cy={y(count)} r="3.5" fill="#0860ec">
            <title>{label} · {count} submissions</title>
          </circle>
        ))}
        <text x={firstX} y="145" textAnchor="middle" className="fill-[#52658e] text-[10px]">{points[0].label}</text>
        {points.length > 1 && <text x={lastX} y="145" textAnchor="middle" className="fill-[#52658e] text-[10px]">{points[points.length - 1].label}</text>}
      </svg>
      <details className="mt-2 text-sm text-slate-600">
        <summary className="cursor-pointer">Monthly counts</summary>
        <ul className="mt-2 max-h-48 overflow-auto">
          {points.map(({ label, count }) => <li key={label}>{label} · {count.toLocaleString()}</li>)}
        </ul>
      </details>
    </>
  );
}

export function ReviewCharts({ data, total }: { data: ReviewData; total: number }) {
  let offset = 0;
  const slices = statuses.map(({ key, color }) => {
    const start = offset;
    offset += total ? data.counts[key] / total * 100 : 0;
    return `${color} ${start}% ${offset}%`;
  });

  return (
    <div className="grid gap-5 lg:grid-cols-2 xl:gap-6">
      <section className={card}>
        <h2 className="flex items-center gap-3 text-lg leading-tight font-bold">
          <FiList aria-hidden className="size-5 shrink-0 text-blue-700" /> Abstracts by review status
        </h2>
        <ul className="mt-6 space-y-5">
          {statuses.map(({ key, label, color }) => (
            <li key={key} className="grid grid-cols-[5rem_minmax(0,1fr)_auto] items-center gap-3 text-sm">
              <span>{label}</span>
              <div aria-hidden className="h-2.5 overflow-hidden rounded-full bg-slate-200/80">
                <div className="h-full rounded-full" style={{ backgroundColor: color, width: (total ? data.counts[key] / total * 100 : 0) + "%" }} />
              </div>
              <strong className="min-w-8 text-right text-base tabular-nums">{data.counts[key].toLocaleString()}</strong>
            </li>
          ))}
        </ul>
      </section>

      <section className={card}>
        <h2 className="flex items-center gap-3 text-lg leading-tight font-bold">
          <FiPieChart aria-hidden className="size-5 shrink-0 text-blue-700" /> Review status breakdown
        </h2>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-5 xl:gap-8">
          <div aria-hidden="true" className="size-28 shrink-0 rounded-full xl:size-34" style={{ background: total ? `conic-gradient(${slices.join(", ")})` : "#e2e8f0" }} />
          <ul className="min-w-32 flex-1 space-y-3">
            {statuses.map(({ key, label, color }) => (
              <li key={key} className="flex items-center gap-2 text-sm">
                <span aria-hidden="true" className="size-3 rounded-full" style={{ backgroundColor: color }} />
                <span className="flex-1">{label}</span>
                <strong>{(total ? data.counts[key] / total * 100 : 0).toFixed(1)}%</strong>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={`${card} lg:col-span-2`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-3 text-lg leading-tight font-bold">
            <FiActivity aria-hidden className="size-5 shrink-0 text-blue-700" /> Abstract submissions by month
          </h2>
          <span className="flex items-center gap-2 text-sm text-[#52658e]">
            <span aria-hidden className="size-2.5 rounded-full bg-blue-600" /> Submissions
          </span>
        </div>
        <SubmissionTrend months={data.months} />
      </section>
    </div>
  );
}

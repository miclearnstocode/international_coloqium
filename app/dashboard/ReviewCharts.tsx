const statuses = [
  { key: "pending", label: "Pending", color: "#d97706" },
  { key: "accepted", label: "Accepted", color: "#15803d" },
  { key: "rejected", label: "Rejected", color: "#be123c" },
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
  const x = (index: number) => points.length === 1 ? 320 : 48 + index * 544 / (points.length - 1);
  const y = (count: number) => 150 - count / peak * 120;

  return (
    <>
      <svg viewBox="0 0 640 185" className="mt-3 w-full" role="img" aria-label="Monthly abstract submission counts">
        <title>Monthly abstract submission counts</title>
        {[0, peak].map((tick) => (
          <g key={tick}>
            <line x1="48" x2="592" y1={y(tick)} y2={y(tick)} stroke="#e2e8f0" />
            <text x="40" y={y(tick)} textAnchor="end" dominantBaseline="middle" className="fill-slate-600 text-xs">{tick}</text>
          </g>
        ))}
        <polyline fill="none" stroke="#0B2A4A" strokeWidth="3" strokeLinejoin="round" points={points.map(({ count }, index) => `${x(index)},${y(count)}`).join(" ")} />
        {points.map(({ label, count }, index) => (
          <circle key={label} cx={x(index)} cy={y(count)} r="4" fill="#15803d">
            <title>{label} · {count} submissions</title>
          </circle>
        ))}
        <text x={x(0)} y="174" textAnchor={points.length === 1 ? "middle" : "start"} className="fill-slate-600 text-xs">{points[0].label}</text>
        {points.length > 1 && <text x="592" y="174" textAnchor="end" className="fill-slate-600 text-xs">{points[points.length - 1].label}</text>}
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
  const highest = Math.max(1, ...Object.values(data.counts));
  let offset = 0;
  const slices = statuses.map(({ key, color }) => {
    const start = offset;
    offset += total ? data.counts[key] / total * 100 : 0;
    return `${color} ${start}% ${offset}%`;
  });

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section className={card}>
        <h2 className="text-lg font-bold">Abstracts by review status</h2>
        <ul className="mt-5 space-y-4">
          {statuses.map(({ key, label, color }) => (
            <li key={key}>
              <div className="mb-2 flex justify-between text-sm">
                <span>{label}</span><strong>{data.counts[key].toLocaleString()}</strong>
              </div>
              <div aria-hidden="true" className="h-3 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full" style={{ backgroundColor: color, width: `${data.counts[key] / highest * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className={card}>
        <h2 className="text-lg font-bold">Review status breakdown</h2>
        <div className="mt-5 flex flex-wrap items-center gap-6">
          <div aria-hidden="true" className="size-32 shrink-0 rounded-full" style={{ background: total ? `conic-gradient(${slices.join(", ")})` : "#e2e8f0" }} />
          <ul className="min-w-36 flex-1 space-y-3">
            {statuses.map(({ key, label, color }) => (
              <li key={key} className="flex items-center gap-2 text-sm">
                <span aria-hidden="true" className="size-3 rounded-full" style={{ backgroundColor: color }} />
                <span className="flex-1">{label}</span>
                <strong>{total ? (data.counts[key] / total * 100).toFixed(1) : "0"}%</strong>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className={`${card} xl:col-span-2`}>
        <h2 className="text-lg font-bold">Abstract submissions by month</h2>
        <SubmissionTrend months={data.months} />
      </section>
    </div>
  );
}

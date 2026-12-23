"use client";
import { t } from "../messages";
import { useState } from "react";
import {
  MousePointerClick,
  ChartColumn,
  Eye,
  Search,
  Percent,
  MailCheck,
  Table2,
  ChartSpline,
  Info,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import type { OverviewBrief } from "@/server/overview";
import { changeTone, format, type Summary } from "@/server/metrics";
import { label } from "@/server/periods";
type Metric = Summary["metrics"][number];
const palette = [
  "var(--plot)",
  "var(--prior)",
  "var(--violet)",
  "var(--amber)",
  "#4ebab2",
];
const icons = {
  sessions: MousePointerClick,
  clicks: Search,
  ctr: Percent,
  delivered: MailCheck,
  impressions: Eye,
};
// Keep every observation, break at missing days and constrain curves to adjacent values.
function series(points: Metric["points"], max: number, count: number) {
  const step = 600 / Math.max(1, count - 1);
  const y = (value: number) => 180 - (value / max) * 170;
  let line = "",
    area = "";
  points.forEach((value, i) => {
    if (value === null) return;
    const x = count === 1 ? 300 : step * i;
    const previous = points[i - 1];
    const segment =
      previous == null
        ? `M${x},${y(value)}`
        : `C${x - step * 0.58},${y(previous)} ${x - step * 0.42},${y(value)} ${x},${y(value)}`;
    line += segment;
    area += segment;
    if (points[i + 1] == null) {
      let first = i;
      while (first > 0 && points[first - 1] != null) first--;
      area += `L${x},180 H${count === 1 ? 300 : first * step} Z`;
      if (first === i) line += "h.01";
    }
  });
  return { line, area };
}
function Metadata({ m }: { m: Metric }) {
  return (
    <details className="meta">
      <summary aria-label={"Details for " + m.title}>
        <Info size={15} />
      </summary>
      <div>
        {m.source} · {m.unit}
        <br />
        Updated on {m.updated} (Madrid)
        <br />
        Coverage {m.coverage} days
        <br />
        Previous {format(m.previous, m.rate)} · {m.priorCoverage} days
      </div>
    </details>
  );
}
export function Indicators({
  metrics,
  goals = [],
}: {
  metrics: Metric[];
  goals?: OverviewBrief["goals"];
}) {
  return (
    <div className="indicators">
      {metrics.map((m, i) => {
        const Icon = icons[m.key];
        const color = palette[i];
        const max = Math.max(1, ...m.points.map((n) => n ?? 0));
        const path = series(m.points, max, m.points.length);
        const tone =
          m.delta === "N/A"
            ? "neutral"
            : changeTone(m.current, m.previous, m.rate);
        const targets = goals.filter((g) => g.key === m.key);
        const Delta = m.delta.startsWith("-") ? ArrowDownRight : ArrowUpRight;
        return (
          <article className="panel kpi" key={m.key}>
            <div className="flex items-center gap-2">
              <span
                className="icon"
                style={{
                  background:
                    "color-mix(in srgb," + color + " 13%,transparent)",
                  color:
                    i === 1 ? "var(--teal)" : i === 3 ? "var(--orange)" : color,
                }}
              >
                <Icon size={18} />
              </span>
              {m.title}
              <Metadata m={m} />
            </div>
            <div className="metricBody">
              <div>
                <strong>{format(m.current, m.rate)}</strong>
                <span className={tone}>
                  {tone !== "neutral" && <Delta size={14} aria-hidden="true" />}
                  {m.delta}
                </span>
              </div>
              <svg
                aria-hidden="true"
                viewBox="0 0 600 180"
                preserveAspectRatio="none"
                className="spark"
              >
                <defs>
                  <linearGradient id={m.key + "-fill"} x2="0" y2="1">
                    <stop stopColor={color} stopOpacity=".25" />
                    <stop offset="1" stopColor={color} stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <path d={path.area} fill={"url(#" + m.key + "-fill)"} />
                <path
                  strokeLinecap="round"
                  d={path.line}
                  stroke={color}
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
              </svg>
            </div>
            {targets.map((g) => (
              <div key={g.id} className="kpiGoal">
                <span>
                  {g.progress === null
                    ? "Goal on hold"
                    : g.progress + "% of goal"}{" "}
                  · {g.target}
                </span>
                {g.progress !== null && (
                  <progress
                    aria-label={m.title + " goal of " + g.target}
                    max={100}
                    value={Math.min(100, g.progress)}
                  />
                )}
              </div>
            ))}
          </article>
        );
      })}
    </div>
  );
}
export function Trend({
  data,
  view,
}: {
  data: Summary;
  view: "overview" | "channels";
}) {
  const [selected, set] = useState(0);
  const index = selected < data.metrics.length ? selected : 0;
  const chart = (
    <DailyChart
      data={data}
      index={index}
      set={set}
      overview={view === "overview"}
    />
  );
  if (view === "overview" || data.metrics.length === 1) return chart;
  return (
    <div className="charts">
      {chart}
      <Indicators metrics={data.metrics.filter((_, i) => i !== index)} />
    </div>
  );
}
function DailyChart({
  data,
  index,
  set,
  overview,
}: {
  data: Summary;
  index: number;
  set: (index: number) => void;
  overview: boolean;
}) {
  const [bars, setBars] = useState(!overview),
    [table, show] = useState(false),
    [hover, point] = useState<number | null>(null);
  const m = data.metrics[index],
    { days, prior } = data.period;
  const count = Math.max(days.length, prior.length);
  const max = Math.max(1, ...[...m.points, ...m.prior].map((n) => n ?? 0));
  const scale = max > 100 ? Math.ceil(max / 400) * 400 : Math.ceil(max);
  const barWidth = Math.min(28, (600 / Math.max(1, count - 1)) * 0.7);
  const current = series(m.points, scale, count);
  const previous = series(m.prior, scale, count);
  return (
    <section className="panel trend">
      <div className="flex justify-between items-center flex-wrap gap-2">
        {overview ? (
          <h2>{t("daily")}</h2>
        ) : (
          <div>
            <div className="metricTitle">
              <h2>{m.title}</h2>
              <Metadata m={m} />
            </div>
            <strong className="totalValue">{format(m.current, m.rate)}</strong>{" "}
            <span
              className={
                m.delta === "N/A"
                  ? "neutral"
                  : changeTone(m.current, m.previous, m.rate)
              }
            >
              {m.delta}
            </span>
          </div>
        )}
        <div className="chartActions">
          {data.metrics.length > 1 && (
            <select
              aria-label="Trend metric"
              value={index}
              onChange={(e) => set(+e.target.value)}
            >
              {data.metrics.map((m, i) => (
                <option value={i} key={m.key}>
                  {m.title}
                </option>
              ))}
            </select>
          )}
          {!overview && !table && (
            <button
              aria-label={bars ? "Show lines" : "Show bars"}
              title={bars ? "Show lines" : "Show bars"}
              onClick={() => setBars(!bars)}
            >
              {bars ? <ChartSpline size={17} /> : <ChartColumn size={17} />}
            </button>
          )}
          <button
            aria-label={table ? "Show chart" : "Show daily table"}
            onClick={() => show(!table)}
          >
            {table ? <ChartSpline size={18} /> : <Table2 size={18} />}
          </button>
        </div>
      </div>
      <div className="legend">
        <span />
        {t("currentPeriod")}
        {prior.length > 0 && (
          <>
            <span />
            {t("previousPeriod")}
          </>
        )}
      </div>
      {table ? (
        <div
          tabIndex={0}
          role="region"
          aria-label="Daily data"
          className="scroll"
        >
          <table>
            <caption className="sr-only">{m.title}</caption>
            <thead>
              <tr>
                {["Date", t("current"), "Previous date", t("previous")].map(
                  (t) => (
                    <th key={t} scope="col">
                      {t}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: count }, (_, i) => (
                <tr key={i}>
                  <th scope="row">{days[i] || "N/A"}</th>
                  <td>{format(m.points[i] ?? null, m.rate)}</td>
                  <td>{prior[i] || "N/A"}</td>
                  <td>{format(m.prior[i] ?? null, m.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <figure
          aria-label={
            m.title + " per day. Select Show daily table to view the values."
          }
        >
          <div
            className="plot"
            onPointerLeave={() => point(null)}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              point(
                Math.max(
                  0,
                  Math.min(
                    count - 1,
                    Math.round(((e.clientX - box.x) / box.width) * (count - 1)),
                  ),
                ),
              );
            }}
          >
            {[0, 1, 2, 3, 4].map((t) => (
              <div
                className="gridline"
                style={{ bottom: ((t * 170) / 4 / 180) * 100 + "%" }}
                key={t}
              >
                <span>{format((scale * t) / 4, m.rate)}</span>
              </div>
            ))}
            <svg
              viewBox="0 0 600 180"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="fade" x2="0" y2="1">
                  <stop stopColor="var(--plot)" stopOpacity=".28" />
                  <stop offset="1" stopColor="var(--plot)" stopOpacity=".01" />
                </linearGradient>
              </defs>
              {bars ? (
                m.points.map((value, i) =>
                  value === null ? null : (
                    <rect
                      key={i}
                      x={
                        (count === 1 ? 300 : (i * 600) / (count - 1)) -
                        barWidth / 2
                      }
                      y={180 - (value / scale) * 170}
                      width={barWidth}
                      height={(value / scale) * 170}
                      fill="var(--plot)"
                      opacity={hover === null || hover === i ? 1 : 0.6}
                    />
                  ),
                )
              ) : (
                <path d={current.area} fill="url(#fade)" />
              )}
              <path
                d={previous.line}
                stroke="var(--surface)"
                strokeWidth="4"
                strokeDasharray="6 5"
                strokeLinecap="round"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={previous.line}
                strokeDasharray="6 5"
                strokeLinecap="round"
                stroke="var(--prior)"
                strokeWidth="2"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
              {!bars && (
                <path
                  d={current.line}
                  strokeLinecap="round"
                  stroke="var(--plot)"
                  strokeWidth="2.6"
                  strokeLinejoin="round"
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
            {hover !== null && (
              <div
                className="crosshair"
                style={{
                  left: (count === 1 ? 0.5 : hover / (count - 1)) * 100 + "%",
                }}
              >
                {[m.points[hover], m.prior[hover]].map((v, i) =>
                  v != null ? (
                    <i
                      key={i}
                      style={{
                        bottom: (((v / scale) * 170) / 180) * 100 + "%",
                        background: i ? "var(--prior)" : "var(--plot)",
                      }}
                    />
                  ) : null,
                )}
              </div>
            )}
            {hover !== null && (
              <div
                className="tooltip"
                style={{
                  left: (count === 1 ? 0.5 : hover / (count - 1)) * 100 + "%",
                  transform:
                    hover >= count / 2
                      ? "translateX(calc(-100% - 12px))"
                      : "translateX(12px)",
                }}
              >
                {days[hover] && (
                  <p>
                    {label(days[hover], false)} ·{" "}
                    {format(m.points[hover], m.rate)}
                  </p>
                )}
                {prior[hover] && (
                  <p>
                    {label(prior[hover], false)} ·{" "}
                    {format(m.prior[hover], m.rate)}
                  </p>
                )}
              </div>
            )}
          </div>
          <figcaption>
            {days.map((d, i) =>
              i % Math.ceil(days.length / 6) === 0 ? (
                <span
                  key={d}
                  style={{
                    left: (count === 1 ? 0.5 : i / (count - 1)) * 100 + "%",
                  }}
                >
                  {label(d, false)}
                </span>
              ) : null,
            )}
          </figcaption>
        </figure>
      )}
    </section>
  );
}
export function Channels({ data }: { data: Summary }) {
  const total = data.metrics[0].current;

  return (
    <section className="panel traffic">
      <h2>{t("traffic")}</h2>
      {total ? (
        <ul>
          {data.channels.map((r, i) => {
            const percent =
              r.current === null ? null : (r.current * 100) / total;
            return (
              <li key={r.name}>
                <span>
                  <i style={{ background: palette[i] }} />
                  {r.name}
                </span>
                <b>{format(r.current)}</b>
                <span>
                  {format(
                    percent === null ? null : Math.round(percent * 10) / 10,
                    true,
                  )}
                </span>
                <div aria-hidden="true">
                  <div
                    style={{
                      width: (percent ?? 0) + "%",
                      background: palette[i],
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>No session data</p>
      )}
    </section>
  );
}

export function ChannelRing({ data }: { data: Summary }) {
  const total = data.metrics[0].current;
  if (!total || !data.channels.length)
    return (
      <section className="panel channelRing">
        <h2>{t("traffic")}</h2>
        <p>{t("noData")}</p>
      </section>
    );
  const segments: string[] = [];
  let end = 0;
  for (const [i, row] of data.channels.entries()) {
    const start = end;
    end += (100 * (row.current ?? 0)) / total;
    const stop = Math.max(start, end - 0.45);
    segments.push(
      `${palette[i]} ${start}% ${stop}%, var(--surface) ${stop}% ${end}%`,
    );
  }
  return (
    <section className="panel channelRing">
      <h2>{t("traffic")}</h2>
      <div
        className="ring"
        style={{ background: "conic-gradient(" + segments.join(",") + ")" }}
      >
        <div>
          <strong>{format(total)}</strong>
          {t("sessions")}
        </div>
      </div>
      <ul>
        {data.channels.map((row, i) => (
          <li key={row.name}>
            <i style={{ background: palette[i] }} />
            {row.name}
            <b>
              {format(
                row.current === null
                  ? null
                  : Math.round((row.current * 1000) / total) / 10,
                true,
              )}
            </b>
          </li>
        ))}
      </ul>
    </section>
  );
}

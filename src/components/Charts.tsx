"use client";
import { es } from "../messages";
import { useState } from "react";
import {
  MousePointerClick,
  Search,
  Percent,
  MailCheck,
  Table2,
  ChartSpline,
  Info,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import { format, type Summary } from "@/server/metrics";
import { label } from "@/server/periods";
type Metric = Summary["metrics"][number];
const palette = [
  "var(--plot)",
  "var(--prior)",
  "var(--violet)",
  "var(--amber)",
  "#4ebab2",
];
const icons = [MousePointerClick, Search, Percent, MailCheck];
// Keep every observation, break at missing days and constrain curves to adjacent values.
function series(points: Metric["points"], max: number, count: number) {
  const step = 600 / (count - 1);
  const y = (value: number) => 180 - (value / max) * 170;
  let line = "",
    area = "";
  points.forEach((value, i) => {
    if (value === null) return;
    const x = step * i;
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
      area += `L${x},180 H${first * step} Z`;
      if (first === i) line += "h.01";
    }
  });
  return { line, area };
}
export function Indicators({ metrics }: { metrics: Metric[] }) {
  return (
    <div className="indicators">
      {metrics.slice(0, 4).map((m, i) => {
        const Icon = icons[i];
        const color = palette[i];
        const max = Math.max(1, ...m.points.map((n) => n ?? 0));
        const path = series(m.points, max, m.points.length);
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
              <details className="meta">
                <summary aria-label={"Detalles de " + m.title}>
                  <Info size={15} />
                </summary>
                <div>
                  {m.source} · {m.unit}
                  <br />
                  Actualizado el {m.updated} (Madrid)
                  <br />
                  Cobertura de {m.coverage} días
                  <br />
                  Anterior {format(m.previous, m.rate)} · {m.priorCoverage} días
                </div>
              </details>
            </div>
            <div className="metricBody">
              <div>
                <strong>{format(m.current, m.rate)}</strong>
                <span
                  className={
                    m.delta.startsWith("-")
                      ? "negative"
                      : m.delta.startsWith("+")
                        ? "positive"
                        : ""
                  }
                >
                  {/^[+-]/.test(m.delta) && (
                    <Delta size={14} aria-hidden="true" />
                  )}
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
          </article>
        );
      })}
    </div>
  );
}
export function Trend({ data }: { data: Summary }) {
  const [index, set] = useState(0),
    [table, show] = useState(false),
    [hover, point] = useState<number | null>(null);
  const m = data.metrics[index],
    { days, prior } = data.period;
  const count = Math.max(days.length, prior.length);
  const max = Math.max(1, ...[...m.points, ...m.prior].map((n) => n ?? 0));
  const scale = max > 100 ? Math.ceil(max / 400) * 400 : Math.ceil(max);
  const current = series(m.points, scale, count);
  return (
    <section className="panel trend">
      <div className="flex justify-between items-center flex-wrap gap-2">
        <h2>{es.daily}</h2>
        <div className="flex items-center gap-3">
          <select
            aria-label="Indicador de tendencia"
            value={index}
            onChange={(e) => set(+e.target.value)}
          >
            {data.metrics.map((m, i) => (
              <option value={i} key={m.key}>
                {m.title}
              </option>
            ))}
          </select>
          <button
            aria-label={table ? "Ver gráfico" : "Ver tabla diaria"}
            onClick={() => show(!table)}
          >
            {table ? <ChartSpline size={18} /> : <Table2 size={18} />}
          </button>
        </div>
      </div>
      <div className="legend">
        <span />
        {es.currentPeriod}
        <span />
        {es.previousPeriod}
      </div>
      {table ? (
        <div
          tabIndex={0}
          role="region"
          aria-label="Datos diarios"
          className="scroll"
        >
          <table>
            <caption className="sr-only">{m.title}</caption>
            <thead>
              <tr>
                {["Fecha", es.current, "Fecha anterior", es.previous].map(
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
                  <th scope="row">{days[i] || "N/D"}</th>
                  <td>{format(m.points[i] ?? null, m.rate)}</td>
                  <td>{prior[i] || "N/D"}</td>
                  <td>{format(m.prior[i] ?? null, m.rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <figure
          aria-label={
            m.title +
            " por día. Usa Ver tabla diaria para consultar los valores."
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
              <path d={current.area} fill="url(#fade)" />
              <path
                d={series(m.prior, scale, count).line}
                strokeDasharray="6 5"
                strokeLinecap="round"
                stroke="var(--prior)"
                strokeWidth="2"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={current.line}
                strokeLinecap="round"
                stroke="var(--plot)"
                strokeWidth="2.6"
                strokeLinejoin="round"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {hover !== null && (
              <div
                className="crosshair"
                style={{ left: (hover / (count - 1)) * 100 + "%" }}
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
                  left: (hover / (count - 1)) * 100 + "%",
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
                <span key={d} style={{ left: (i / (count - 1)) * 100 + "%" }}>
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

  const segments = data.channels.map((r, i) => {
    const start =
      (data.channels.slice(0, i).reduce((a, b) => a + (b.current ?? 0), 0) /
        (total || 1)) *
      100;
    const end = start + ((r.current ?? 0) / (total || 1)) * 100;
    return (
      palette[i] +
      " " +
      start +
      "% " +
      (end - 0.45) +
      "%, var(--surface) " +
      (end - 0.45) +
      "% " +
      end +
      "%"
    );
  });
  return (
    <section className="panel traffic">
      <h2>{es.traffic}</h2>
      {total ? (
        <>
          <div
            className="ring"
            style={{ background: "conic-gradient(" + segments.join(",") + ")" }}
          >
            <div>
              <strong>{format(total)}</strong>
              {es.sessions}
            </div>
          </div>
          <ul>
            {data.channels.map((r, i) => (
              <li key={r.name}>
                <i style={{ background: palette[i] }} />
                {r.name}
                <b>
                  {format(
                    Math.round(((r.current ?? 0) * 1000) / total) / 10,
                    true,
                  )}
                </b>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>Sin datos de sesiones</p>
      )}
    </section>
  );
}

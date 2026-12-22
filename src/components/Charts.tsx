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
} from "lucide-react";
import { format, type Summary } from "@/server/metrics";
import { label } from "@/server/periods";
type Metric = Summary["metrics"][number];
const palette = [
  "var(--plot)",
  "#06bce6",
  "var(--violet)",
  "#f3a04d",
  "#4ebab2",
];
const icons = [MousePointerClick, Search, Percent, MailCheck];
function line(points: Metric["points"], max: number, count: number) {
  let path = "";
  points.forEach((value, i) => {
    if (value !== null)
      path +=
        (i && points[i - 1] != null ? "L" : "M") +
        (i * 600) / (count - 1) +
        " " +
        (180 - (value / max) * 170) +
        " ";
  });
  return path;
}
export function Indicators({ metrics }: { metrics: Metric[] }) {
  return (
    <div className="indicators">
      {metrics.slice(0, 4).map((m, i) => {
        const Icon = icons[i];
        const color = palette[i];
        const max = Math.max(1, ...m.points.map((n) => n ?? 0));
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
            <div className="flex items-end justify-between gap-2 mt-4">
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
                  {m.delta}
                </span>
              </div>
              <svg
                aria-hidden="true"
                viewBox="0 0 600 180"
                preserveAspectRatio="none"
                width="38%"
                height="46"
              >
                <path
                  d={line(m.points, max, m.points.length)}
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
  const current = line(m.points, scale, count);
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
                  <stop stopColor="var(--plot)" stopOpacity=".17" />
                  <stop offset="1" stopColor="var(--plot)" stopOpacity=".01" />
                </linearGradient>
              </defs>
              {m.points.every((v) => v !== null) && (
                <path
                  d={
                    current +
                    "L" +
                    ((days.length - 1) * 600) / (count - 1) +
                    " 180 L0 180 Z"
                  }
                  fill="url(#fade)"
                />
              )}
              <path
                d={line(m.prior, scale, count)}
                strokeDasharray="5 5"
                stroke="var(--prior)"
                strokeWidth="2"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
              <path
                d={current}
                stroke="var(--plot)"
                strokeWidth="2.6"
                strokeLinejoin="round"
                fill="none"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {hover !== null && (
              <div
                className="tooltip"
                style={{
                  left: Math.min(70, (hover / (count - 1)) * 100) + "%",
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
    return palette[i] + " " + start + "% " + end + "%";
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

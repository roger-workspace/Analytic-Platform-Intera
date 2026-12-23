"use client";
import { useState } from "react";
import { format } from "@/server/metrics";
import { label } from "@/server/periods";
import { displayValue, funnels, type Analysis, type Metric } from "@/insights";
import { ProviderMark } from "../ProviderMark";

export function Performance({ analysis }: { analysis: Analysis }) {
  const { rows, days } = analysis;
  const [metric, select] = useState<Metric>("sessions");
  const [index, focusDay] = useState<number | null>(null);
  const active = rows.find((r) => r.key === metric) ?? rows[0];
  const peak = Math.max(1, ...active.now.values.map((n) => n ?? 0));
  const day = index !== null && index < days.length ? index : days.length - 1;
  return (
    <>
      <div className="insTiles">
        {rows.map((r) => (
          <button
            type="button"
            key={r.key}
            aria-pressed={r === active}
            onClick={() => select(r.key)}
          >
            <span>{r.title}</span>
            <strong>{displayValue(r, r.now.value)}</strong>
            <small>
              {r.note ??
                (r.delta === "N/A"
                  ? "No comparison"
                  : r.delta + " vs previous")}
            </small>
          </button>
        ))}
      </div>
      <section className="panel insPlot">
        <div className="insBetween">
          <div>
            <h2>{active.title}</h2>
            <p>
              {active.source} · {active.now.coverage} of {days.length} days
              available
            </p>
          </div>
          <output>
            {label(days[day])} ·{" "}
            <strong>{displayValue(active, active.now.values[day])}</strong>
          </output>
        </div>
        <div
          className="insBars"
          aria-hidden="true"
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            focusDay(
              Math.max(
                0,
                Math.min(
                  days.length - 1,
                  Math.floor(
                    ((event.clientX - rect.left) * days.length) / rect.width,
                  ),
                ),
              ),
            );
          }}
        >
          {active.now.values.map((n, i) => (
            <div
              key={days[i]}
              className={n === null ? "absent" : ""}
              data-active={day === i}
            >
              <i style={{ height: ((n ?? 0) * 100) / peak + "%" }} />
            </div>
          ))}
        </div>
        <input
          type="range"
          aria-label="Inspect day"
          aria-valuetext={
            label(days[day]) +
            " · " +
            displayValue(active, active.now.values[day])
          }
          min="0"
          max={days.length - 1}
          value={day}
          onChange={(e) => focusDay(Number(e.target.value))}
        />
        <div className="insBetween">
          <small>{label(days[0])}</small>
          <small>{label(days.at(-1)!)}</small>
        </div>
      </section>
      <Results analysis={analysis} compare daily={false} />
    </>
  );
}
export function Funnels({ analysis }: { analysis: Analysis }) {
  const pairs = funnels(analysis);
  if (!pairs.length)
    return (
      <section className="panel">
        <h2>No matching funnel</h2>
        <p>
          Select all segments and a source with both stages. Search Console
          tracks impressions and clicks. Brevo requires live sends and
          deliveries.
        </p>
      </section>
    );
  return (
    <div className="insFunnels">
      {pairs.map(({ entry, exit, current, previous, delta }) => (
        <section className="panel" key={entry.key}>
          <div className="insBetween">
            <div className="insRow">
              <ProviderMark name={entry.source} />
              <div>
                <h2>{entry.source}</h2>
                <p>
                  {entry.key === "sent"
                    ? "Delivery rate"
                    : "Organic click-through rate"}
                </p>
              </div>
            </div>
            <strong className="insBig">{format(current, true)}</strong>
          </div>
          {[entry, exit].map((r, i) => (
            <div key={r.key} className="insStage">
              <div className="insBetween">
                <span>
                  {i + 1} · {r.title}
                </span>
                <strong>{format(r.now.value)}</strong>
              </div>
              <div className="insTrack">
                <i
                  style={{
                    width:
                      (current === null ? 0 : i === 0 ? 100 : current) + "%",
                  }}
                />
              </div>
            </div>
          ))}
          {current === null ? (
            <p role="status">
              A rate requires complete stages, a nonzero starting count and
              consistent totals.
            </p>
          ) : (
            <div className="insBetween">
              <p>
                {format(entry.now.value! - exit.now.value!)}{" "}
                {entry.key === "sent" ? "not delivered" : "without a click"}
              </p>
              <p>
                Previous {format(previous, true)} · {delta}
              </p>
            </div>
          )}
          {(entry.note || exit.note) && <p>{entry.note || exit.note}</p>}
        </section>
      ))}
    </div>
  );
}

export function Results({
  analysis,
  compare,
  daily,
}: {
  analysis: Analysis;
  compare: boolean;
  daily: boolean;
}) {
  const { days, rows } = analysis;
  return (
    <>
      <div
        className="scroll"
        tabIndex={0}
        role="region"
        aria-label="Selected metrics"
      >
        <table>
          <caption className="sr-only">Metric totals</caption>
          <thead>
            <tr>
              <th scope="col">Metric</th>
              <th scope="col">Source</th>
              <th scope="col">Current</th>
              {compare && (
                <>
                  <th scope="col">Previous</th>
                  <th scope="col">Change</th>
                </>
              )}
              <th scope="col">Coverage</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.title}</th>
                <td>{r.source}</td>
                <td>{displayValue(r, r.now.value)}</td>
                {compare && (
                  <>
                    <td>
                      {displayValue(
                        r,
                        r.before.complete ? r.before.value : null,
                      )}
                    </td>
                    <td>{r.delta}</td>
                  </>
                )}
                <td>
                  {r.now.coverage}/{days.length} {r.note}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {daily && (
        <div
          className="scroll insDaily"
          tabIndex={0}
          role="region"
          aria-label="Daily breakdown"
        >
          <table>
            <caption className="sr-only">Daily breakdown</caption>
            <thead>
              <tr>
                <th scope="col">Day</th>
                {rows.map((r) => (
                  <th key={r.key} scope="col">
                    {r.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {days.map((day, i) => (
                <tr key={day}>
                  <th scope="row">{label(day)}</th>
                  {rows.map((r) => (
                    <td key={r.key}>{displayValue(r, r.now.values[i])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

"use client";
import { useState } from "react";
import {
  Activity,
  Bell,
  ChartNoAxesColumnDecreasing,
  FilePenLine,
  RotateCcw,
  Target,
} from "lucide-react";
import {
  analyze,
  activeRules,
  anomalies,
  defaults,
  metrics,
  sources,
  weekdays,
  type Dataset,
  type Filters,
  type Saved,
  type Settings,
} from "@/insights";
import { interval } from "@/server/periods";
import { Performance, Funnels } from "./Results";
import { Rules } from "./Rules";
import { Builder } from "./Builder";
import "./insights.css";

const sections = [
  ["Performance", Activity],
  ["Funnels", ChartNoAxesColumnDecreasing],
  ["Goals", Target],
  ["Alerts", Bell],
  ["Report builder", FilePenLine],
] as const;
type Section = (typeof sections)[number][0];
type Props = {
  data: Dataset;
  saved: Saved;
  role: string;
  builder?: boolean;
  domain?: string;
  section?: "Goals" | "Alerts";
};
export function Insights({
  data,
  saved,
  role,
  builder,
  section,
  domain,
}: Props) {
  const writable = role !== "reader";
  const [tab, go] = useState<Section>(
    builder && writable ? "Report builder" : (section ?? "Performance"),
  );
  const [filters, setFilters] = useState<Filters>(defaults);
  const [store, setStore] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const { settings } = store;
  const analysis = analyze(data, filters);
  const { rows } = analysis;
  const count =
    anomalies(rows).length +
    activeRules(rows, settings.rules, filters).filter(
      (r) => r.rule.condition !== "Target" && r.met,
    ).length;
  const segments = data.segments.filter(
    (s) =>
      filters.source === "All sources" ||
      metrics[s.metric].source === filters.source,
  );
  const bySource = sources.filter(
    (s) =>
      s === "All sources" ||
      Object.entries(metrics).some(
        ([key, m]) => m.source === s && Object.hasOwn(data.totals, key),
      ),
  );
  async function save(next: Settings) {
    if (busy) return false;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch("/api/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: data.mode,
          revision: store.revision,
          settings: next,
        }),
      });
      if (!res.ok) {
        setMessage(
          res.status === 409
            ? "These settings changed in another session. Reload before editing."
            : res.status === 401
              ? "Sign in again."
              : "Could not save your settings. Check the selection and try again.",
        );
        return false;
      }
      const result = await res.json();
      setStore({ available: true, settings: next, revision: result.revision });
      setMessage("Saved to your account.");
      return true;
    } catch {
      setMessage("Could not confirm the save. Reload to check your settings.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  function apply(f: Filters) {
    setFilters(f);
    setMessage("");
  }
  const canWrite = writable && store.available;
  return (
    <div className="insights">
      <div className="insRow insFields">
        <label>
          Source
          <select
            value={filters.source}
            onChange={(e) =>
              apply({
                ...filters,
                source: e.target.value as Filters["source"],
                segment: "",
              })
            }
          >
            {!bySource.includes(filters.source) && (
              <option disabled value={filters.source}>
                {filters.source} (unavailable)
              </option>
            )}
            {bySource.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        {data.mode === "demo" && (
          <label>
            Segment
            <select
              disabled={!segments.length && !filters.segment}
              value={filters.segment}
              onChange={(e) => apply({ ...filters, segment: e.target.value })}
            >
              <option value="">All segments</option>
              {filters.segment &&
                !segments.some((s) => s.name === filters.segment) && (
                  <option disabled value={filters.segment}>
                    {filters.segment} (unavailable)
                  </option>
                )}
              {segments.map((s) => (
                <option key={s.name}>{s.name}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Day type
          <select
            value={filters.days}
            onChange={(e) =>
              apply({ ...filters, days: e.target.value as Filters["days"] })
            }
          >
            {weekdays.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
        </label>
        <button className="secondary" onClick={() => apply(defaults)}>
          <RotateCcw size={14} />
          Reset filters
        </button>
        <small>
          {analysis.days.length} of {data.days.length} days
        </small>
      </div>
      <div className="insTabs" role="group" aria-label="Insight views">
        {sections.map(
          ([name, Icon]) =>
            (writable || name !== "Report builder") && (
              <button
                key={name}
                aria-pressed={tab === name}
                onClick={() => {
                  go(name);
                  setMessage("");
                }}
              >
                <Icon size={16} />
                {name}
                {name === "Alerts" && count > 0 && <b>{count}</b>}
              </button>
            ),
        )}
      </div>
      {writable && !store.available && (
        <p className="hint">
          Saving is unavailable. Ask your administrator to enable Insights
          storage.
        </p>
      )}
      {message && (
        <p role="status" className="hint">
          {message}
        </p>
      )}
      {tab === "Report builder" && writable ? (
        <Builder
          analysis={analysis}
          filters={filters}
          apply={apply}
          mode={data.mode}
          period={(domain ? domain + " · " : "") + interval(data.days)}
          prior={interval(data.prior)}
          templates={settings.templates}
          busy={busy}
          canSave={canWrite && role !== "director"}
          save={(templates) => save({ ...settings, templates })}
        />
      ) : !rows.length || !analysis.days.length ? (
        <section className="panel">
          <h2>No matching data</h2>
          <p>
            Change your filters or choose a period with data from a connected
            source.
          </p>
        </section>
      ) : tab === "Performance" ? (
        <Performance analysis={analysis} />
      ) : tab === "Funnels" ? (
        <Funnels analysis={analysis} />
      ) : (
        <Rules
          apply={apply}
          key={JSON.stringify([tab, filters, rows.map((r) => r.key)])}
          goals={tab === "Goals"}
          rules={settings.rules}
          filters={filters}
          analysis={analysis}
          busy={busy}
          canWrite={canWrite}
          save={(rules) => save({ ...settings, rules })}
        />
      )}
    </div>
  );
}

import { useState } from "react";
import { Bell, Target } from "lucide-react";
import {
  conditions,
  displayValue,
  evaluate,
  type Analysis,
  type Filters,
  type Rule,
  type Metric,
  type Reading,
} from "@/insights";

export function activeRules(rows: Reading[], rules: Rule[], filters: Filters) {
  return rules.flatMap((rule) => {
    const row = rows.find((r) => r.key === rule.metric);
    if (!row || rule.days !== filters.days || rule.segment !== filters.segment)
      return [];
    return [{ rule, row, met: evaluate(row, rule.condition, rule.value) }];
  });
}
export function anomalies(rows: Reading[]) {
  return rows.filter((r, i) =>
    r.note
      ? rows.findIndex(
          (other) => other.note === r.note && other.source === r.source,
        ) === i
      : evaluate(r, "Drop by %", 20) === true,
  );
}

type Props = {
  apply: (filters: Filters) => void;
  analysis: Analysis;
  goals: boolean;
  filters: Filters;
  rules: Rule[];
  canWrite: boolean;
  busy: boolean;
  save: (rules: Rule[]) => Promise<boolean>;
};
export function Rules({
  apply,
  analysis,
  goals,
  filters,
  rules,
  canWrite,
  busy,
  save,
}: Props) {
  const { rows } = analysis;
  const [editing, edit] = useState<Rule | null>(null);
  const [metric, select] = useState<Metric>(rows[0].key);
  const [condition, setCondition] = useState<Rule["condition"]>(
    goals ? "Target" : "Drop by %",
  );
  const [value, setValue] = useState("");
  const matches = activeRules(rows, rules, filters).filter(
    (r) => (r.rule.condition === "Target") === goals,
  );
  const hidden = rules.filter(
    (rule) =>
      (rule.condition === "Target") === goals &&
      !matches.some((m) => m.rule.id === rule.id),
  );
  const type = goals ? "goal" : "alert";
  const alerts = anomalies(rows);
  const max =
    condition === "Drop by %" || (metric === "ctr" && condition !== "Rise by %")
      ? 100
      : 1e12;
  const relative = condition.endsWith("%");
  function start(rule: Rule | null) {
    edit(rule);
    select(rule?.metric ?? rows[0].key);
    setValue(rule ? String(rule.value) : "");
    setCondition(rule?.condition ?? (goals ? "Target" : "Drop by %"));
  }
  return (
    <>
      {!goals && (
        <section className="panel insRules">
          <h2>Automatic alerts</h2>
          <p>
            Data quality issues and drops of at least 20% from the previous
            period. Evaluated in this view as data and filters change.
          </p>
          {alerts.map((r) => (
            <div key={r.key} className="insItem">
              <Bell size={16} />
              <strong>{r.note ? r.source : r.title}</strong>
              <span>{r.note ?? r.delta + " vs previous"}</span>
            </div>
          ))}
          {!alerts.length && (
            <p>
              {rows.some((r) => r.comparable && r.before.value)
                ? "No automatic alerts for this selection."
                : "Waiting for a comparable period."}
            </p>
          )}
        </section>
      )}
      <section className="panel insRules">
        <h2>{goals ? "Period goals" : "My alert rules"}</h2>
        <p>
          {goals
            ? "Track a target for each selected period."
            : "Set a threshold or a relative change from the previous period."}{" "}
          Rules follow the selected segment and day filter. Incomplete or
          provisional results stay on hold.
        </p>
        {canWrite && (
          <form
            className="insRow insFields"
            onSubmit={async (e) => {
              e.preventDefault();
              const next: Rule = {
                id: editing?.id ?? crypto.randomUUID(),
                metric,
                condition,
                value: Number(value),
                segment: filters.segment,
                days: filters.days,
              };
              if (
                await save(
                  editing
                    ? rules.map((r) => (r.id === next.id ? next : r))
                    : [...rules, next],
                )
              )
                start(null);
            }}
          >
            <label>
              Metric
              <select
                value={metric}
                onChange={(e) => select(e.target.value as Metric)}
              >
                {rows.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
            {!goals && (
              <label>
                Trigger
                <select
                  value={condition}
                  onChange={(e) =>
                    setCondition(e.target.value as Rule["condition"])
                  }
                >
                  {conditions.slice(1).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {goals ? "Target" : "Threshold"}
              {relative || metric === "ctr" ? " (%)" : ""}
              <input
                required
                type="number"
                step={relative || metric === "ctr" ? 0.01 : 1}
                min={relative || metric === "ctr" ? 0.01 : 1}
                max={max}
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </label>
            <button
              className="primary"
              disabled={busy || (!editing && rules.length >= 40)}
            >
              {editing ? "Update " : "Add "}
              {type}
            </button>
            {editing && (
              <button
                type="button"
                className="secondary"
                onClick={() => start(null)}
              >
                Cancel
              </button>
            )}
          </form>
        )}
        {!canWrite && <p>Read-only access.</p>}
        {rules.length >= 40 && (
          <p>40 rules saved. Remove a rule before adding another.</p>
        )}
        {!matches.length && <p>No {type}s for these filters.</p>}
        {matches.map(({ rule, row, met }) => {
          const percent =
            row.now.value === null || row.note
              ? null
              : (row.now.value * 100) / rule.value;
          return (
            <div className="insItem" key={rule.id}>
              {goals ? <Target size={18} /> : <Bell size={18} />}
              <div>
                <strong>{row.title}</strong>
                <p>
                  {rule.condition} {rule.value}
                  {rule.condition.endsWith("%") || rule.metric === "ctr"
                    ? "%"
                    : ""}{" "}
                  · Current {displayValue(row, row.now.value)}
                  {rule.condition.endsWith("%")
                    ? " · Previous " + displayValue(row, row.before.value)
                    : ""}
                </p>
                {goals && percent !== null && (
                  <progress
                    aria-label={row.title + " progress"}
                    value={Math.min(100, percent)}
                    max={100}
                  />
                )}
              </div>
              <strong
                className={
                  met === null
                    ? ""
                    : met
                      ? goals
                        ? "positive"
                        : "negative"
                      : ""
                }
              >
                {met === null
                  ? "On hold"
                  : goals
                    ? met
                      ? "Reached"
                      : Math.floor(percent!) + "% complete"
                    : met
                      ? "Triggered"
                      : "Monitoring"}
              </strong>
              {canWrite && (
                <div className="insRow">
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => start(rule)}
                  >
                    Edit
                  </button>
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={async () => {
                      if (
                        (await save(rules.filter((r) => r.id !== rule.id))) &&
                        editing?.id === rule.id
                      )
                        start(null);
                    }}
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          );
        })}
        {hidden.length > 0 && (
          <details>
            <summary>
              {hidden.length} other {type}
              {hidden.length > 1 ? "s" : ""} outside these filters
            </summary>
            {hidden.map((r) => (
              <div key={r.id} className="insItem">
                <span>
                  {r.metric} · {r.segment || "All segments"} · {r.days} ·{" "}
                  {r.condition} {r.value}
                </span>
                <button
                  className="secondary"
                  onClick={() =>
                    apply({
                      days: r.days,
                      source: "All sources",
                      segment: r.segment,
                    })
                  }
                >
                  Show
                </button>
                {canWrite && (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() =>
                      save(rules.filter((item) => item.id !== r.id))
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </details>
        )}
      </section>
    </>
  );
}

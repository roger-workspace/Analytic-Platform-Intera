import { useState } from "react";
import { Download, Printer, Save } from "lucide-react";
import {
  reportCSV,
  type Analysis,
  type Filters,
  type Template,
  type Mode,
  type Metric,
} from "@/insights";
import { Results } from "./Results";

type Props = {
  analysis: Analysis;
  mode: Mode;
  filters: Filters;
  period: string;
  prior: string;
  templates: Template[];
  busy: boolean;
  canSave: boolean;
  save: (templates: Template[]) => Promise<boolean>;
  apply: (filters: Filters) => void;
};
export function Builder({
  analysis,
  mode,
  filters,
  period,
  prior,
  templates,
  busy,
  canSave,
  save,
  apply,
}: Props) {
  const [title, setTitle] = useState("Marketing performance");
  const [picked, pick] = useState<Metric[] | null>(null);
  const [daily, setDaily] = useState(false);
  const [compare, setCompare] = useState(true);
  const [editing, edit] = useState<string | null>(null);
  const rows = analysis.rows.filter((r) => !picked || picked.includes(r.key));
  const preview = { ...analysis, rows };
  const valid = !!title.trim() && !!rows.length && analysis.days.length > 0;
  function load(item: Template | null) {
    edit(item?.id ?? null);
    pick(item?.metrics ?? null);
    setTitle(item?.title ?? "Marketing performance");
    setDaily(item?.daily ?? false);
    setCompare(item?.compare ?? true);
    if (item) apply(item.filters);
  }
  function download() {
    const contents = reportCSV(
      title.trim(),
      filters,
      preview,
      compare,
      daily,
      mode,
      period,
      prior,
    );
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob(["\ufeff", contents], { type: "text/csv;charset=utf-8" }),
    );
    link.download =
      "INTERA-" +
      mode +
      "-" +
      analysis.days[0] +
      "-" +
      analysis.days.at(-1) +
      ".csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  return (
    <div className="insBuild">
      <section className="panel insEditor">
        <h2>Report builder</h2>
        {!!templates.length && (
          <label>
            Saved templates
            <select
              disabled={busy}
              value={editing ?? ""}
              onChange={(e) =>
                load(templates.find((t) => t.id === e.target.value) ?? null)
              }
            >
              <option value="">New report</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Report title
          <input
            value={title}
            required
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <fieldset>
          <legend>Metrics</legend>
          {analysis.rows.map((r) => (
            <label key={r.key}>
              <input
                type="checkbox"
                checked={rows.includes(r)}
                onChange={(e) =>
                  pick(
                    e.target.checked
                      ? [...(picked ?? []), r.key]
                      : (picked ?? analysis.rows.map((a) => a.key)).filter(
                          (k) => k !== r.key,
                        ),
                  )
                }
              />
              {r.title}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Include</legend>
          <label>
            <input
              type="checkbox"
              checked={compare}
              onChange={(e) => setCompare(e.target.checked)}
            />
            Previous period
          </label>
          <label>
            <input
              type="checkbox"
              checked={daily}
              onChange={(e) => setDaily(e.target.checked)}
            />
            Daily breakdown
          </label>
        </fieldset>
        {canSave && (
          <>
            <p>
              Templates reuse these filters and metrics with the selected dates.
            </p>
            <button
              className="secondary"
              disabled={busy || !valid || (!editing && templates.length >= 20)}
              onClick={async () => {
                const item: Template = {
                  title: title.trim(),
                  id: editing ?? crypto.randomUUID(),
                  filters,
                  metrics: rows.map((r) => r.key),
                  compare,
                  daily,
                };
                if (
                  await save(
                    editing
                      ? templates.map((t) => (t.id === editing ? item : t))
                      : [...templates, item],
                  )
                )
                  edit(item.id);
              }}
            >
              <Save size={15} />
              {editing ? "Update template" : "Save template"}
            </button>
            {templates.length >= 20 && (
              <p>20 templates saved. Remove a template to add another.</p>
            )}
            {editing && (
              <button
                className="secondary"
                disabled={busy}
                onClick={async () => {
                  if (await save(templates.filter((t) => t.id !== editing)))
                    load(null);
                }}
              >
                Remove template
              </button>
            )}
          </>
        )}
      </section>
      <section className="panel insPreview">
        <div className="insBetween">
          <h2>{title.trim() || "Untitled report"}</h2>
          <div className="insRow">
            <button
              className="secondary"
              disabled={!valid}
              onClick={() => window.print()}
            >
              <Printer size={15} />
              Print
            </button>
            <button className="primary" disabled={!valid} onClick={download}>
              <Download size={15} />
              Export CSV
            </button>
          </div>
        </div>
        <p>
          {mode === "demo" ? "Demo" : "Live"} · {period} · {filters.source} ·{" "}
          {filters.segment || "All segments"} · {filters.days}
        </p>
        {compare && <p>Previous period · {prior}</p>}
        {!valid ? (
          <p role="status">
            Enter a title and select at least one available metric and day.
          </p>
        ) : (
          <Results analysis={preview} daily={daily} compare={compare} />
        )}
      </section>
    </div>
  );
}

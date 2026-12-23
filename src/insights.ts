import { change, ctr, format } from "./server/metrics";

export const metrics = {
  sessions: { title: "Sessions", source: "GA4" },
  impressions: { title: "Impressions", source: "Search Console" },
  clicks: { title: "Organic clicks", source: "Search Console" },
  ctr: { title: "Organic CTR", source: "Search Console" },
  sent: { title: "Emails sent", source: "Brevo" },
  delivered: { title: "Emails delivered", source: "Brevo" },
} as const;
export type Metric = keyof typeof metrics;
export const metricKeys = Object.keys(metrics) as Metric[];
export const sources = [
  "All sources",
  "GA4",
  "Search Console",
  "Brevo",
] as const;
export const weekdays = ["All days", "Weekdays", "Weekends"] as const;
export type Filters = {
  source: (typeof sources)[number];
  segment: string;
  days: (typeof weekdays)[number];
};
export const defaults: Filters = {
  source: "All sources",
  segment: "",
  days: "All days",
};
export type Mode = "demo" | "live" | "personal";
type Values = (number | null)[];
export type Series = { current: Values; prior: Values; note?: string };
export type Dataset = {
  mode: Mode;
  days: string[];
  prior: string[];
  totals: Partial<Record<Metric, Series>>;
  segments: {
    name: string;
    metric: "sessions" | "delivered";
    series: Series;
  }[];
};
export const conditions = [
  "Target",
  "Below",
  "Above",
  "Drop by %",
  "Rise by %",
] as const;
export type Rule = {
  id: string;
  metric: Metric;
  condition: (typeof conditions)[number];
  value: number;
  segment: string;
  days: Filters["days"];
};
export type Template = {
  id: string;
  title: string;
  filters: Filters;
  metrics: Metric[];
  compare: boolean;
  daily: boolean;
};
export type Settings = { rules: Rule[]; templates: Template[] };
export type Saved = {
  settings: Settings;
  revision: string | null;
  available: boolean;
};
export const empty: Settings = { rules: [], templates: [] };

function matches(day: string, days: Filters["days"]) {
  const n = new Date(day + "T00:00:00Z").getUTCDay();
  return (
    days === "All days" ||
    (days === "Weekdays" ? n > 0 && n < 6 : n === 0 || n === 6)
  );
}
export function analyze(data: Dataset, filters: Filters) {
  const segment = data.segments.find((s) => s.name === filters.segment);
  const totals: Dataset["totals"] = filters.segment
    ? segment
      ? { [segment.metric]: segment.series }
      : {}
    : data.totals;
  function window(which: "current" | "prior") {
    const dates = which === "current" ? data.days : data.prior;
    const indices = dates.flatMap((day, i) =>
      matches(day, filters.days) ? [i] : [],
    );
    const daily = (key: Metric) =>
      indices.map((i) => totals[key]?.[which][i] ?? null);
    function measure(key: Metric) {
      const rate = key === "ctr";
      const clicks = daily("clicks"),
        impressions = daily("impressions");
      const values = rate
        ? clicks.map((v, i) => ctr(v, impressions[i]))
        : daily(key);
      const present = values.map((v, i) =>
        rate ? clicks[i] != null && impressions[i] != null : v !== null,
      );
      const coverage = present.filter(Boolean).length;
      const sum = (arr: Values) =>
        arr.reduce<number>((s, n, i) => s + (present[i] ? (n ?? 0) : 0), 0);
      const value = !coverage
        ? null
        : rate
          ? ctr(sum(clicks), sum(impressions))
          : sum(values);
      return {
        value,
        values,
        coverage,
        complete: coverage > 0 && coverage === indices.length,
      };
    }
    return { days: indices.map((i) => dates[i]), measure };
  }
  const current = window("current"),
    previous = window("prior");
  const rows = metricKeys.flatMap((key) => {
    if (
      filters.source !== "All sources" &&
      metrics[key].source !== filters.source
    )
      return [];
    const series =
      key === "ctr" ? totals.clicks && totals.impressions : totals[key];
    if (!series) return [];
    const now = current.measure(key),
      before = previous.measure(key);
    const note = series.note || (!now.complete ? "Incomplete period" : null);
    const comparable =
      !note && before.complete && before.value !== null && now.value !== null;
    const delta = comparable
      ? change(now.value, before.value, key === "ctr")
      : "N/A";
    return [{ key, ...metrics[key], now, before, note, delta, comparable }];
  });
  return { rows, days: current.days, prior: previous.days };
}
export type Analysis = ReturnType<typeof analyze>;
export type Reading = Analysis["rows"][number];
export const displayValue = (r: Reading, value: number | null) =>
  format(value, r.key === "ctr");
export function evaluate(
  r: Reading,
  condition: Rule["condition"],
  target: number,
) {
  const { now, before } = r;
  if (r.note || now.value === null) return null;
  if (condition === "Target") return now.value >= target;
  if (condition === "Below") return now.value < target;
  if (condition === "Above") return now.value > target;
  if (!r.comparable || !before.value) return null;
  const difference = ((now.value - before.value) * 100) / before.value;
  return condition === "Drop by %"
    ? difference <= -target
    : difference >= target;
}
export function funnels({ rows }: Analysis) {
  return (
    [
      ["impressions", "clicks"],
      ["sent", "delivered"],
    ] as const
  ).flatMap(([start, end]) => {
    const entry = rows.find((r) => r.key === start),
      exit = rows.find((r) => r.key === end);
    if (!entry || !exit) return [];
    const rate = (period: "now" | "before") => {
      const a = entry[period],
        b = exit[period];
      if (
        !a.complete ||
        !b.complete ||
        !a.value ||
        b.value === null ||
        b.value > a.value
      )
        return null;
      return ctr(b.value, a.value);
    };
    const current = rate("now"),
      previous = rate("before");
    return [
      {
        entry,
        exit,
        current,
        previous,
        delta:
          entry.note || exit.note ? "N/A" : change(current, previous, true),
      },
    ];
  });
}
export function reportCSV(
  title: string,
  filters: Filters,
  analysis: Analysis,
  compare: boolean,
  daily: boolean,
  mode: Mode,
  period: string,
  prior: string,
) {
  const { rows, days } = analysis;
  const output: (string | number | null)[][] = [
    [title],
    [
      mode,
      period,
      filters.source,
      filters.segment || "All segments",
      filters.days,
    ],
  ];
  if (compare) output.push(["Previous period", prior]);
  const name = (row: Reading) => row.title + (row.key === "ctr" ? " (%)" : "");
  output.push([
    "Source",
    "Metric",
    "Total",
    "Coverage",
    "Status",
    ...(compare ? ["Previous", "Change"] : []),
  ]);
  for (const r of rows)
    output.push([
      r.source,
      name(r),
      r.now.value,
      r.now.coverage + "/" + days.length,
      r.note || "Complete",
      ...(compare ? [r.before.complete ? r.before.value : null, r.delta] : []),
    ]);
  if (daily)
    output.push(
      [],
      ["Day", ...rows.map(name)],
      ...days.map((day, i) => [day, ...rows.map((r) => r.now.values[i])]),
    );
  return output
    .map((line) =>
      line
        .map((v) => {
          if (typeof v === "number") return String(v);
          const text = v ?? "N/A";
          return (
            '"' +
            (/^[\s]*[=+@-]/.test(text) ? "'" : "") +
            text.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
}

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

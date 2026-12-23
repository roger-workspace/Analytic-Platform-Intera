import { t } from "../messages";
import type { Row, Source } from "./connectors/demo";
import { label, interval, period, demoRange } from "./periods";
export type Period = ReturnType<typeof period | typeof demoRange>;
type Value = number | null;
export const demoLabel = t("demo");
export const format = (n: Value, rate = false) =>
  n === null
    ? "N/A"
    : new Intl.NumberFormat("en-GB", {
        maximumFractionDigits: rate ? 2 : 0,
        useGrouping: "always",
      }).format(n) + (rate ? " %" : "");
export function change(
  current: Value,
  previous: Value,
  rate = false,
  legacy = false,
) {
  if (current === null || previous === null) return legacy ? "N/D" : "N/A";
  const n =
    rate || !previous
      ? current - previous
      : ((current - previous) * 100) / previous;
  if (!legacy && Math.abs(n) < (rate ? 0.005 : 0.05))
    return rate ? "0 pp" : previous ? "0 %" : "0";
  return (
    (n > 0 ? "+" : "") +
    n.toLocaleString(legacy ? "es-ES" : "en-GB", {
      maximumFractionDigits: rate ? 2 : 1,
    }) +
    (rate ? " pp" : previous ? " %" : "")
  );
}
// The dashboard uses percentage points for rates and relative change for counts.
export function changeTone(current: Value, previous: Value, rate = false) {
  if (current === null || previous === null || (!rate && !previous))
    return "neutral";
  const difference = current - previous;
  if (
    rate
      ? Math.abs(difference) < 0.1 - 1e-10
      : Math.abs(difference) * 100 < previous
  )
    return "neutral";
  return difference < 0 ? "negative" : "positive";
}
function sum(values: Value[]) {
  const valid = values.filter((x) => x !== null);
  return valid.length ? valid.reduce((a, b) => a + b, 0) : null;
}
export function ctr(clicks: Value, impressions: Value) {
  return clicks === null || !impressions ? null : (clicks * 100) / impressions;
}
const definitions = [
  ["sessions", t("sessions"), "GA4", "sesiones"],
  ["clicks", t("clicks"), "Search Console", "clics"],
  ["ctr", t("ctr"), "Search Console", "%"],
  ["delivered", t("delivered"), "Brevo", "entregas"],
  ["impressions", t("impressions"), "Search Console", "impresiones"],
] as const;
export function summarizeWithDaily(
  p: Period,
  rows: Row[],
  disabled: Source[] = [],
) {
  const selected = rows.filter(
    (r) =>
      r.day >= (p.prior[0] ?? p.start) &&
      r.day <= p.end &&
      !disabled.includes(r.source),
  );
  const index = new Map(
    selected.map((r) => [[r.day, r.metric, r.dimension].join("|"), r]),
  );
  function series(days: string[], metric: string, dimension = "") {
    const values = days.map((day) => {
      const get = (name: string) =>
        index.get([day, name, dimension].join("|"))?.value ?? null;
      if (metric === "ctr") return ctr(get("clicks"), get("impressions"));
      return get(metric);
    });
    return values;
  }
  function total(days: string[], metric: string, dimension = "") {
    if (metric === "ctr") {
      const clicks = series(days, "clicks"),
        impressions = series(days, "impressions");
      const valid = (i: number) =>
        clicks[i] !== null && impressions[i] !== null;
      return ctr(
        sum(clicks.filter((_, i) => valid(i))),
        sum(impressions.filter((_, i) => valid(i))),
      );
    }
    return sum(series(days, metric, dimension));
  }
  const warnings = new Set<string>();
  const metrics = definitions.map(([key, title, source, unit]) => {
    const rate = key === "ctr";
    const current = total(p.days, key),
      previous = total(p.prior, key);
    const points = series(p.days, key),
      prior = series(p.prior, key);
    const records = selected.filter(
      (r) =>
        r.source === source &&
        (rate
          ? ["clicks", "impressions"].includes(r.metric)
          : r.metric === key) &&
        !r.dimension,
    );
    const provisional = records.filter((r) => r.provisional);
    const coverage = (days: string[]) => {
      if (!days.length) return "N/A";
      const available = new Set(
        records
          .filter(
            (r) =>
              r.value !== null &&
              (!rate ||
                ["clicks", "impressions"].every(
                  (k) => index.get([r.day, k, ""].join("|"))?.value != null,
                )),
          )
          .map((r) => r.day),
      );
      const absent = days.filter((day) => !available.has(day));
      if (absent.length && !disabled.includes(source))
        warnings.add(source + " sin datos el " + absent.join(", "));
      return days.length - absent.length + "/" + days.length;
    };
    if (disabled.includes(source)) warnings.add(source + " sin conectar");
    if (provisional.length)
      warnings.add(source + " provisional desde " + provisional[0].day);
    const stamp = records
      .map((r) => r.updated)
      .sort()
      .at(-1);
    return {
      key,
      title,
      source,
      unit: String(unit),
      rate,
      current,
      previous,
      points,
      prior,
      delta: change(current, previous, rate, true),
      coverage: coverage(p.days),
      priorCoverage: coverage(p.prior),
      updated: stamp
        ? new Date(stamp).toLocaleString("es-ES", {
            dateStyle: "short",
            timeStyle: "short",
            timeZone: "Europe/Madrid",
          })
        : "N/D",
    };
  });
  function breakdown(key: string) {
    return [
      ...new Set(
        selected
          .filter((r) => r.metric === key && r.dimension)
          .map((r) => r.dimension),
      ),
    ]
      .map((name) => {
        const current = total(p.days, key, name),
          previous = total(p.prior, key, name);
        return {
          name,
          current,
          previous,
          delta: change(current, previous, false, true),
        };
      })
      .sort((a, b) => (b.current ?? 0) - (a.current ?? 0));
  }
  const summary = {
    period: p,
    dates: interval(p.days, true),
    comparison: interval(p.prior, true),
    metrics,
    warnings: [...warnings],
    pages: breakdown("sessions"),
    campaigns: breakdown("delivered"),
    channels: breakdown("channel"),
  };
  // Daily breakdowns stay outside the snapshot used to match generated reports.
  const breakdownSeries = (days: string[]) => ({
    channels: summary.channels.map((row) => series(days, "channel", row.name)),
    pages: summary.pages.map((row) => series(days, "sessions", row.name)),
    campaigns: summary.campaigns.map((row) =>
      series(days, "delivered", row.name),
    ),
  });
  return {
    summary,
    daily: breakdownSeries(p.days),
    previousDaily: () => breakdownSeries(p.prior),
  };
}
export function summarize(p: Period, rows: Row[], disabled: Source[] = []) {
  return summarizeWithDaily(p, rows, disabled).summary;
}
export type Summary = ReturnType<typeof summarize>;

// Old reports are signed and matched by their full snapshot, including labels.
// Keep the original payload intact and localize only the rendered copy.
const oldTitles = {
  sessions: "Sesiones",
  clicks: "Clics orgánicos",
  ctr: "CTR orgánico",
  delivered: "Emails entregados",
  impressions: "Impresiones",
};
export function originalSnapshot(s: Summary) {
  return {
    ...s,
    metrics: s.metrics.map((m) => ({ ...m, title: oldTitles[m.key] })),
  };
}
const dimensions = new Map([
  ["Boletín INTERA", "INTERA newsletter"],
  ["Novedades de producto", "Product news"],
  ["Agenda de eventos", "Events calendar"],
  ["Búsqueda orgánica", "Organic search"],
  ["Directo", "Direct"],
  ["Referencias", "Referral"],
  ["Redes sociales", "Social media"],
]);
const units = {
  sessions: "sessions",
  clicks: "clicks",
  ctr: "%",
  impressions: "impressions",
  delivered: "deliveries",
};
export function isProvisional(warning: string) {
  return warning.includes(" data is provisional from ");
}
export function displaySummary(s: Summary): Summary {
  const breakdown = (rows: Summary["pages"]) =>
    rows.map((r) => ({
      ...r,
      name: dimensions.get(r.name) ?? r.name,
      delta: change(r.current, r.previous),
    }));
  return {
    ...s,
    dates: interval(s.period.days),
    comparison: interval(s.period.prior),
    metrics: s.metrics.map((m) => ({
      ...m,
      title: t(m.key),
      unit: units[m.key],
      updated: m.updated === "N/D" ? "N/A" : m.updated,
      delta: change(m.current, m.previous, m.rate),
    })),
    warnings: s.warnings.map((w) =>
      w
        .replace(" sin datos el ", " missing data on ")
        .replace(" sin conectar", " disconnected")
        .replace(
          / provisional desde (\d{4}-\d{2}-\d{2})$/,
          (_, day: string) => " data is provisional from " + label(day),
        ),
    ),
    pages: breakdown(s.pages),
    channels: breakdown(s.channels),
    campaigns: breakdown(s.campaigns),
  };
}

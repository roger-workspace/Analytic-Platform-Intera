import type { ClientBase } from "pg";
import {
  conditions,
  empty,
  metricKeys,
  sources,
  weekdays,
  type Dataset,
  type Mode,
  type Saved,
  type Settings,
} from "../insights";
import {
  isProvisional,
  type Summary,
  type summarizeWithDaily,
} from "./metrics";
import type { Report } from "./connectors/live/report";

export function demoDataset(
  s: Summary,
  daily: ReturnType<typeof summarizeWithDaily>["daily"],
  prior: typeof daily,
): Dataset {
  const labels = { channels: "Channel", pages: "Page", campaigns: "Campaign" };
  const totals = demoTotals(s);
  return {
    mode: "demo",
    days: s.period.days,
    prior: s.period.prior,
    totals,
    segments: (["channels", "pages", "campaigns"] as const).flatMap((group) =>
      s[group].map((r, i) => ({
        name: labels[group] + " · " + r.name,
        metric:
          group === "campaigns"
            ? ("delivered" as const)
            : ("sessions" as const),
        series: { current: daily[group][i], prior: prior[group][i] },
      })),
    ),
  };
}
export function liveDataset(report: Report): Dataset {
  const totals: Dataset["totals"] = {};
  for (const s of report.sources) {
    for (const r of s.readings)
      totals[r.key] = {
        current: r.current.daily,
        prior: r.prior.daily,
        note: s.stale || s.status !== "ok" ? s.note : undefined,
      };
  }
  return {
    mode: "live",
    days: report.period.days,
    prior: report.period.prior,
    totals,
    segments: [],
  };
}
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const shape = (v: unknown, keys: string): v is Record<string, unknown> =>
  record(v) && Object.keys(v).sort().join(" ") === keys;
const has = (list: readonly string[], v: unknown) =>
  typeof v === "string" && list.includes(v);
const text = (v: unknown, max: number): v is string =>
  typeof v === "string" && v.length <= max && !/[\p{Cc}]/u.test(v);
export const validId = (v: unknown) =>
  typeof v === "string" &&
  /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
export function validSettings(s: unknown, mode: Mode): s is Settings {
  if (
    !shape(s, "rules templates") ||
    !Array.isArray(s.rules) ||
    !Array.isArray(s.templates) ||
    s.rules.length > 40 ||
    s.templates.length > 20
  )
    return false;
  const seen = new Set<string>();
  const id = (v: unknown) => {
    if (typeof v !== "string" || !validId(v) || seen.has(v)) return false;
    seen.add(v);
    return true;
  };
  const segment = (v: unknown) => text(v, 100) && (!v || mode === "demo");
  return (
    s.rules.every(
      (r: unknown) =>
        shape(r, "condition days id metric segment value") &&
        id(r.id) &&
        has(metricKeys, r.metric) &&
        has(conditions, r.condition) &&
        has(weekdays, r.days) &&
        segment(r.segment) &&
        typeof r.value === "number" &&
        Number.isFinite(r.value) &&
        r.value > 0 &&
        r.value <= 1e12 &&
        (!(
          r.condition === "Drop by %" ||
          (r.metric === "ctr" && r.condition !== "Rise by %")
        ) ||
          r.value <= 100),
    ) &&
    s.templates.every(
      (t: unknown) =>
        shape(t, "compare daily filters id metrics title") &&
        id(t.id) &&
        text(t.title, 80) &&
        !!t.title.trim() &&
        typeof t.compare === "boolean" &&
        typeof t.daily === "boolean" &&
        Array.isArray(t.metrics) &&
        t.metrics.length > 0 &&
        t.metrics.length <= metricKeys.length &&
        new Set(t.metrics).size === t.metrics.length &&
        t.metrics.every((m: unknown) => has(metricKeys, m)) &&
        shape(t.filters, "days segment source") &&
        has(sources, t.filters.source) &&
        has(weekdays, t.filters.days) &&
        segment(t.filters.segment),
    )
  );
}
const preferences = (mode: Mode) =>
  mode === "personal"
    ? "integration_setup.personal_preferences"
    : "integration_setup.insight_preferences";
export async function insightSettings(
  db: ClientBase,
  mode: Mode,
): Promise<Saved> {
  const available = !!(
    await db.query("select to_regclass($1) is not null as ready", [
      preferences(mode),
    ])
  ).rows[0].ready;
  const row = available
    ? (
        await db.query(
          `select settings,revision from ${preferences(mode)} where owner_id=public.actor() and mode=$1`,
          [mode],
        )
      ).rows[0]
    : null;
  if (row && !validSettings(row.settings, mode))
    return { available: false, settings: empty, revision: null };
  return {
    available,
    settings: row?.settings ?? empty,
    revision: row?.revision ?? null,
  };
}
export async function saveInsights(
  db: ClientBase,
  mode: Mode,
  settings: Settings,
  revision: string | null,
): Promise<string | null> {
  const res = revision
    ? await db.query(
        `update ${preferences(mode)} set settings=$2,revision=gen_random_uuid() where mode=$1 and owner_id=public.actor() and revision=$3 returning revision`,
        [mode, settings, revision],
      )
    : await db.query(
        `insert into ${preferences(mode)}(mode,settings) values($1,$2) on conflict do nothing returning revision`,
        [mode, settings],
      );
  return res.rows[0]?.revision ?? null;
}

export function demoTotals(s: Summary) {
  const totals: Dataset["totals"] = {};
  for (const m of s.metrics) {
    if (s.warnings.includes(m.source + " disconnected")) continue;
    const provisional = s.warnings.some(
      (w) => w.startsWith(m.source + " ") && isProvisional(w),
    );
    totals[m.key] = {
      current: m.points,
      prior: m.prior,
      note: provisional ? "Provisional" : undefined,
    };
  }
  return totals;
}

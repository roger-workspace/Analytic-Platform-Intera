import type { ClientBase } from "pg";
import { period, shift, interval, range } from "../../periods";
import { change, ctr, format } from "../../metrics";
import {
  catalog,
  dayIn,
  providers,
  validDay,
  failures,
  type Provider,
  type Metric,
  type Point,
} from "./model";

export function selection(date?: string, kind?: string, now = new Date()) {
  const today = dayIn(now, "Europe/Madrid");
  const fallback = shift(
    period(kind === "month" ? "month" : "week", today).start,
    -1,
  );
  const day =
    typeof date === "string" &&
    validDay(date) &&
    date >= "2001-01-01" &&
    date <= today
      ? date
      : fallback;
  return period(kind === "month" ? "month" : "week", day);
}
export function insightRange(from?: string, to?: string, now = new Date()) {
  if (
    typeof from !== "string" ||
    typeof to !== "string" ||
    !validDay(from) ||
    !validDay(to) ||
    from < "2001-01-01" ||
    to > dayIn(now, "Europe/Madrid") ||
    from > to ||
    shift(from, 364) < to
  )
    return;
  const days = range(from, to);
  return {
    start: from,
    end: to,
    days,
    prior: range(shift(from, -days.length), shift(from, -1)),
    kind: "range" as const,
    key: "range-" + from + "-" + to,
  };
}
type Period =
  ReturnType<typeof selection> | NonNullable<ReturnType<typeof insightRange>>;
type SourceStatus = {
  provider: Provider;
  success: string | null;
  status: "ok" | "partial" | "error" | null;
  error: keyof typeof failures | null;
  through: string | null;
  missing: number | null;
  latest: string | null;
};
const names = {
  sessions: "Sessions",
  clicks: "Clicks",
  impressions: "Impressions",
  sent: "Sends",
  delivered: "Deliveries",
  ctr: "Organic CTR",
};
type Measure = Metric | "ctr";
export function summarizeLive(
  p: Period,
  source: SourceStatus,
  points: Point[],
  today: string,
) {
  const spec = catalog[source.provider];
  const index = new Map(points.map((r) => [r.day + r.metric, r.value]));
  const metrics: Measure[] = [...spec.metrics];
  if (source.provider === "search") metrics.push("ctr");
  const readings = metrics.map((key) => {
    const rate = key === "ctr";
    function summarize(days: string[]) {
      const get = (day: string, metric: Metric) =>
        index.get(day + metric) ?? null;
      const daily = days.map((day) =>
        key === "ctr"
          ? ctr(get(day, "clicks"), get(day, "impressions"))
          : get(day, key),
      );
      const available = days.filter((day) =>
        key === "ctr"
          ? get(day, "clicks") !== null && get(day, "impressions") !== null
          : get(day, key) !== null,
      );
      const sum = (metric: Metric) =>
        available.reduce((total, day) => total + get(day, metric)!, 0);
      const value = !available.length
        ? null
        : key === "ctr"
          ? ctr(sum("clicks"), sum("impressions"))
          : sum(key);
      return { daily, value, coverage: available.length };
    }
    const current = summarize(p.days),
      prior = summarize(p.prior);
    const complete =
      current.coverage === p.days.length && prior.coverage === p.prior.length;
    const delta = complete ? change(current.value, prior.value, rate) : "N/A";
    const alert =
      source.status === "ok" &&
      complete &&
      !rate &&
      !!prior.value &&
      current.value !== null &&
      current.value <= prior.value * 0.8;
    return {
      key,
      name: names[key],
      rate,
      current,
      prior,
      delta,
      alert,
      complete,
    };
  });
  const stale =
    !source.success ||
    source.success < shift(today, -1) ||
    !source.through ||
    source.through < shift(today, -spec.lag - 1);
  const note = source.error
    ? failures[source.error]
    : !source.success
      ? "Waiting for first sync"
      : stale
        ? "Sync overdue"
        : source.status === "partial"
          ? "Partial sync"
          : "Synced";
  return { ...source, note, stale, readings };
}

export async function readReport(db: ClientBase, p: Period) {
  const today = dayIn(new Date(), "Europe/Madrid");
  const installed = (
    await db.query(
      "select to_regclass('intera_live.sources') is not null as enabled",
    )
  ).rows[0].enabled;
  const sources: ReturnType<typeof summarizeLive>[] = [];
  if (installed) {
    const { rows } =
      await db.query<SourceStatus>(`select s.provider,r.status,r.error_code as error,r.missing,r.run_day::text as latest,
 good.run_day::text as success,(select max(day)::text from intera_live.points where provider=s.provider) as through
 from intera_live.sources s
 left join lateral (select * from intera_live.runs where provider=s.provider order by run_day desc limit 1) r on true
 left join lateral (select * from intera_live.runs where provider=s.provider and status<>'error' order by run_day desc limit 1) good on true
 where s.enabled order by s.provider`);
    const points = (
      await db.query<Point & { provider: Provider }>(
        `select provider,day::text,metric,value::float8 from intera_live.points
 where day between $1 and $2 order by day`,
        [p.prior[0], p.end],
      )
    ).rows;
    for (const source of rows) {
      if (providers.includes(source.provider))
        sources.push(
          summarizeLive(
            p,
            source,
            points.filter((v) => v.provider === source.provider),
            today,
          ),
        );
    }
  }
  return {
    period: p,
    dates: interval(p.days),
    before: interval(p.prior),
    sources,
  };
}
export type Report = Awaited<ReturnType<typeof readReport>> & {
  ga4Domain?: string;
  imports?: { name: string; readings: import("../../../manual").Reading[] }[];
};
export const display = (v: number | null, rate = false) => format(v, rate);

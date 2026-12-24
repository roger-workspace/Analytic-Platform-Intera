import type { ClientBase } from "pg";
import {
  dayIn,
  plan,
  providers,
  validate,
  type Provider,
  type Point,
  type Connector,
  type failures,
} from "./connectors/live/model";
import {
  insightRange,
  summarizeLive,
  type Report,
} from "./connectors/live/report";
import { client, count, record, type Transport } from "./connectors/live/http";
import { googleConnector } from "./connectors/live/google";
import { brevoConnector } from "./connectors/live/brevo";
import { shift, interval } from "./periods";
import { type Summary } from "./metrics";
import { metricName, type Reading } from "../manual";
import { t } from "../messages";

export type Feed = {
  provider: Provider | "linkedin" | "youtube";
  account: string;
  domain?: string;
  issue?: keyof typeof failures | null;
  readings: Point[] | Reading[];
  revision: string;
  updated: string;
  through: string;
  key_id: string | null;
  key_revision: string | null;
};
export const isConnector = (s: string): s is Provider =>
  providers.includes(s as Provider);
export async function feeds(db: ClientBase): Promise<Feed[] | null> {
  const ready = (
    await db.query(
      "select to_regclass('integration_setup.dashboard_sources') is not null as ready",
    )
  ).rows[0].ready;
  if (!ready) return null;
  return (
    await db.query<Feed>(`select d.provider,d.account,d.readings,d.revision,d.key_id,d.key_revision,d.through::text,
 to_char(d.updated_at at time zone 'Europe/Madrid','YYYY-MM-DD') as updated
 from integration_setup.dashboard_sources d
 left join integration_setup.personal_keys k on d.key_id=k.id and k.owner_id=d.owner_id
 where d.owner_id=public.actor() and (d.key_id is null or (k.revision=d.key_revision and k.service=d.provider))
 order by d.provider`)
  ).rows;
}
export function dashboardPeriod(items: Feed[], key?: string, now = new Date()) {
  const today = dayIn(now, "Europe/Madrid");
  const requested =
    typeof key === "string" &&
    /^range-(\d{4}-\d{2}-\d{2})-(\d{4}-\d{2}-\d{2})$/.exec(key);
  const custom = requested && insightRange(requested[1], requested[2], now);
  const active = items.filter((s) => isConnector(s.provider));
  const latest = (active.length ? active : items).map((s) => s.through).sort();
  const end = latest.at(-1) ?? shift(today, -1);
  const common =
    active.length && shift(end, -29) <= latest[0] ? latest[0] : end;
  return (
    custom ||
    insightRange(shift(common, -29), common, now) ||
    insightRange(shift(today, -30), shift(today, -1), now)!
  );
}
export function dashboardReport(
  items: Feed[],
  key?: string,
  now = new Date(),
): Report {
  const period = dashboardPeriod(items, key, now);
  const today = dayIn(now, "Europe/Madrid");
  const sources = items.flatMap((f) => {
    if (!isConnector(f.provider)) return [];
    return [
      summarizeLive(
        period,
        {
          provider: f.provider,
          success: f.updated,
          latest: f.updated,
          through: f.through,
          status: f.issue ? "error" : "ok",
          missing: null,
          error: f.issue ?? null,
        },
        f.readings as Point[],
        today,
      ),
    ];
  });
  const imports = items.flatMap((f) => {
    if (isConnector(f.provider)) return [];
    const readings = (f.readings as Reading[])
      .filter((r) => r.date >= period.start && r.date <= period.end)
      .map((r) => ({ ...r, metric: metricName(r.metric) }))
      .sort((a, b) => a.date.localeCompare(b.date));
    return readings.length
      ? [{ name: f.provider === "linkedin" ? "LinkedIn" : "YouTube", readings }]
      : [];
  });
  return {
    imports,
    ga4Domain: items.find((f) => f.provider === "ga4")?.domain,
    period,
    dates: interval(period.days),
    before: interval(period.prior),
    sources,
  };
}
export function chartSummary(report: Report): Summary {
  const { period, dates, before, sources } = report;
  const metrics: Summary["metrics"] = [];
  const names = {
    ga4: "GA4",
    search: "Search Console",
    brevo: "Brevo",
  } as const;
  for (const s of sources) {
    for (const r of s.readings) {
      if (r.key === "sent") continue;
      metrics.push({
        key: r.key,
        title: t(r.key),
        source: names[s.provider],
        unit: r.rate ? "%" : r.name.toLowerCase(),
        rate: r.rate,
        current: r.current.value,
        previous: r.prior.value,
        points: r.current.daily,
        prior: r.prior.daily,
        delta: s.stale || s.error ? "N/A" : r.delta,
        coverage: r.current.coverage + "/" + period.days.length,
        priorCoverage: r.prior.coverage + "/" + period.prior.length,
        updated: s.success ?? "N/A",
      });
    }
  }
  const order = ["sessions", "clicks", "ctr", "delivered", "impressions"];
  metrics.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  return {
    period,
    dates,
    comparison: before,
    metrics,
    warnings: [],
    channels: [],
    pages: [],
    campaigns: [],
  };
}
export async function pullMetrics(
  provider: Provider,
  target: string,
  token: string,
  previous: Pick<Feed, "account" | "through" | "readings"> | undefined,
  now = new Date(),
  send: Transport = fetch,
  wait?: (ms: number) => Promise<void>,
) {
  const request = client(send, wait);
  const account =
    provider === "brevo"
      ? String(
          count(
            record(
              await request("https://api.brevo.com/v3/account", {
                headers: { "api-key": token },
              }),
            ).user_id,
          ),
        )
      : target;
  const connector =
    provider === "brevo"
      ? brevoConnector(account, token, request, wait)
      : googleConnector(provider, account, { accessToken: token }, request);
  if (provider !== "brevo") await connector.verify();
  return collectMetrics(provider, account, connector, previous, now);
}
export async function collectMetrics(
  provider: Provider,
  account: string,
  connector: Connector,
  previous: Pick<Feed, "account" | "through" | "readings"> | undefined,
  now: Date,
) {
  const carry = previous?.account === account ? previous : undefined;
  const initial = plan(provider, now);
  const incremental = carry && plan(provider, now, carry.through);
  const window =
    incremental && incremental.start > initial.start ? incremental : initial;
  const batch = await connector.extract(window);
  validate(provider, window, batch);
  const merged = new Map<string, Point>();
  for (const point of [...((carry?.readings as Point[]) ?? []), ...batch]) {
    if (point.day >= shift(window.end, -364))
      merged.set(point.day + point.metric, point);
  }
  const readings = [...merged.values()];
  const through = batch
    .map((p) => p.day)
    .sort()
    .at(-1)!;
  return {
    account,
    readings,
    through: carry && carry.through > through ? carry.through : through,
  };
}

export async function saveFeed(
  db: ClientBase,
  provider: string,
  account: string,
  readings: Feed["readings"],
  through: string,
  keyId: string | null,
  keyRevision: string | null,
  revision: string | null,
) {
  const args = [
    provider,
    account,
    JSON.stringify(readings),
    through,
    keyId,
    keyRevision,
  ];
  const result = revision
    ? await db.query(
        `update integration_setup.dashboard_sources set account=$2,readings=$3,through=$4,key_id=$5,key_revision=$6,updated_at=now(),revision=gen_random_uuid()
 where provider=$1 and owner_id=public.actor() and revision=$7`,
        [...args, revision],
      )
    : await db.query(
        "insert into integration_setup.dashboard_sources(provider,account,readings,through,key_id,key_revision) values($1,$2,$3,$4,$5,$6) on conflict do nothing",
        args,
      );
  return result.rowCount === 1;
}

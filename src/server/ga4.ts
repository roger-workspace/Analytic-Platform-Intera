import type { ClientBase } from "pg";
import { collectMetrics, type Feed } from "./dashboard";
import { googleConnector } from "./connectors/live/google";
import { client, type Transport } from "./connectors/live/http";
import {
  type Point,
  SyncError,
  check,
  failures,
} from "./connectors/live/model";
import { liveKey } from "./connectors/live/vault";
import { encryptSecret, decryptSecret } from "./encrypted-secret";
import { beginConsent, type GoogleApp } from "./connectors/live/consent";

export type Property = {
  property: string;
  domain: string;
  revision: string | null;
  updated: string | null;
  through: string | null;
  issue: keyof typeof failures | "disconnected" | null;
  readings: Point[] | null;
  next: string | null;
};
export function analyticsApp() {
  const {
    LIVE_APP_ORIGIN: origin,
    LIVE_GOOGLE_CLIENT_ID: clientId,
    LIVE_GOOGLE_CLIENT_SECRET: clientSecret,
    LIVE_SYNC_ENABLED,
  } = process.env;
  if (
    !origin ||
    !clientId ||
    !clientSecret ||
    !liveKey() ||
    LIVE_SYNC_ENABLED !== "yes" ||
    URL.parse(origin)?.origin !== origin ||
    !origin.startsWith("https://")
  )
    return null;
  return { clientId, clientSecret, redirectUri: origin + "/api/ga4/callback" };
}
export async function ga4Properties(db: ClientBase) {
  if (
    !(
      await db.query(
        "select to_regclass('integration_setup.ga4_connections') is not null as ok",
      )
    ).rows[0].ok
  )
    return [];
  return (
    await db.query<Property>(`select c.property,c.domain,g.revision,g.readings,g.through::text,g.issue,
 to_char(g.updated_at at time zone 'Europe/Madrid','YYYY-MM-DD') as updated,
 to_char(g.next_at at time zone 'Europe/Madrid','YYYY-MM-DD HH24:MI') as next
 from integration_setup.ga4_catalog c left join integration_setup.ga4_connections g
 on c.property=g.property and g.owner_id=public.actor() order by c.priority,c.domain`)
  ).rows;
}
export function selectProperty(
  feeds: Feed[],
  properties: Property[],
  requested?: string,
) {
  const connected = properties.filter(
    (p) => p.revision && p.issue !== "disconnected",
  );
  const selected =
    requested === undefined
      ? connected[0]
      : connected.find((p) => p.property === requested);
  if (requested !== undefined && !selected) return null;
  if (!selected) return { items: feeds, selected, connected };
  const ga4: Feed = {
    provider: "ga4",
    account: selected.property,
    readings: selected.readings!,
    revision: selected.revision!,
    updated: selected.updated!,
    through: selected.through!,
    key_id: null,
    key_revision: null,
    domain: selected.domain,
    issue: selected.issue === "disconnected" ? null : selected.issue,
  };
  return {
    items: [ga4, ...feeds.filter((f) => f.provider !== "ga4")],
    selected,
    connected,
  };
}
export async function startGA4(
  db: ClientBase,
  sid: string,
  app: GoogleApp,
  ids: string[],
) {
  const available = await ga4Properties(db);
  if (
    !ids.length ||
    ids.length > 10 ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => available.some((p) => p.property === id))
  )
    return null;
  const flow = beginConsent("ga4", app, sid);
  await db.query(
    "delete from integration_setup.ga4_consent where owner_id=public.actor()",
  );
  await db.query(
    "insert into integration_setup.ga4_consent(sid,state,verifier,properties) values($1,$2,$3,$4)",
    [sid, flow.state, flow.verifier, ids],
  );
  return flow.url;
}
export async function consumeGA4(db: ClientBase, sid: string, state: string) {
  const row = (
    await db.query<{ verifier: string; properties: string[] }>(
      "delete from integration_setup.ga4_consent where owner_id=public.actor() and state=$1 and sid=$2 and expires_at>now() returning verifier,properties",
      [state, sid],
    )
  ).rows[0];
  if (!row) return null;
  const properties = (await ga4Properties(db)).filter((p) =>
    row.properties.includes(p.property),
  );
  return properties.length === row.properties.length
    ? { properties, verifier: row.verifier }
    : null;
}
const context = (owner: string, property: string) =>
  Buffer.from(JSON.stringify(["ga4-offline-v1", owner, property]));
const nextDay = `(((now() at time zone 'Europe/Madrid')::date + 1) + time '09:00') at time zone 'Europe/Madrid'`;
export async function fetchGA4(
  app: GoogleApp,
  token: string,
  source: Pick<Property, "property" | "readings" | "through">,
  now = new Date(),
  send: Transport = fetch,
) {
  const api = googleConnector(
    "ga4",
    source.property,
    {
      clientId: app.clientId,
      clientSecret: app.clientSecret,
      refreshToken: token,
    },
    client(send),
  );
  await api.verify();
  const carry =
    source.through && source.readings
      ? {
          account: source.property,
          readings: source.readings,
          through: source.through,
        }
      : undefined;
  return collectMetrics("ga4", source.property, api, carry, now);
}
export async function linkGA4(
  db: ClientBase,
  owner: string,
  token: string,
  p: Property,
  batch: Awaited<ReturnType<typeof fetchGA4>>,
) {
  const key = liveKey();
  check(
    key && token && token.length <= 8192 && p.property === batch.account,
    "config",
  );
  const args = [
    p.property,
    encryptSecret(key, context(owner, p.property), token),
    JSON.stringify(batch.readings),
    batch.through,
  ];
  const result = p.revision
    ? await db.query(
        `update integration_setup.ga4_connections set sealed=$2,readings=$3,through=$4,updated_at=now(),next_at=${nextDay},issue=null,attempts=0,revision=gen_random_uuid()
 where property=$1 and owner_id=public.actor() and revision=$5`,
        [...args, p.revision],
      )
    : await db.query(
        `insert into integration_setup.ga4_connections(property,sealed,readings,through,next_at) values($1,$2,$3,$4,${nextDay}) on conflict do nothing`,
        args,
      );
  return result.rowCount === 1;
}
export async function manageGA4(
  db: ClientBase,
  property: string,
  revision: string,
  action: "disconnect" | "refresh",
) {
  if (action === "disconnect")
    await db.query(
      "delete from integration_setup.ga4_consent where owner_id=public.actor()",
    );
  const change =
    action === "disconnect"
      ? "sealed=null,issue='disconnected',next_at=null"
      : "next_at=now(),attempts=0";
  return (
    (
      await db.query(
        `update integration_setup.ga4_connections set ${change},revision=gen_random_uuid() where owner_id=public.actor() and property=$1 and revision=$2 and issue is distinct from 'disconnected'`,
        [property, revision],
      )
    ).rowCount === 1
  );
}

// Only the scheduler can read the sealed grant. Claim a short lease before network I/O.
// Reauthorization and disconnect change revision, invalidating any in-flight result.
export async function syncGA4(
  db: ClientBase,
  app: GoogleApp,
  send: Transport = fetch,
  now = new Date(),
) {
  const key = liveKey();
  check(key, "config");
  const results: Record<string, string> = {};
  const start = Date.now();
  for (let i = 0; i < 8 && Date.now() - start < 140000; i++) {
    const row = (
      await db.query<
        Pick<Property, "property" | "revision" | "through" | "readings"> & {
          owner_id: string;
          sealed: Buffer;
        }
      >(`
 with pending as (select owner_id,property from integration_setup.ga4_connections where next_at<=now() and sealed is not null order by next_at limit 1 for update skip locked)
 update integration_setup.ga4_connections g set next_at=now()+interval '10 minutes',revision=gen_random_uuid() from pending p
 where p.owner_id=g.owner_id and p.property=g.property returning g.owner_id,g.property,g.sealed,g.revision,g.through::text,g.readings`)
    ).rows[0];
    if (!row) break;
    const args = [row.owner_id, row.property, row.revision];
    const where =
      " where owner_id=$1 and property=$2 and revision=$3 and sealed is not null";
    const label = "personal-ga4-" + i;
    try {
      const token = decryptSecret(
        key,
        context(row.owner_id, row.property),
        row.sealed,
      );
      const batch = await fetchGA4(app, token, row, now, send);
      const saved = await db.query(
        `update integration_setup.ga4_connections set readings=$4,through=$5,updated_at=now(),issue=null,attempts=0,next_at=${nextDay},revision=gen_random_uuid()` +
          where,
        [...args, JSON.stringify(batch.readings), batch.through],
      );
      results[label] = saved.rowCount ? "ok" : "superseded";
    } catch (e) {
      const issue = e instanceof SyncError ? e.code : "storage";
      await db.query(
        `update integration_setup.ga4_connections set issue=$4,revision=gen_random_uuid(),
 next_at=case when $4 in ('auth','permission') then null when attempts>=2 then ${nextDay} else now()+interval '15 minutes' end,
 attempts=case when attempts>=2 then 0 else attempts+1 end` + where,
        [...args, issue],
      );
      results[label] = "error";
    }
  }
  return results;
}

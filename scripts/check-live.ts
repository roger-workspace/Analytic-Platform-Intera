import { testGA4 } from "./check-ga4";
import { saveFeed, feeds } from "../src/server/dashboard";
// Integration check with a disposable PostgreSQL cluster. No external API or credentials.
import {
  insightSettings,
  saveInsights,
  liveDataset,
} from "../src/server/insights";
import { empty, analyze, defaults, funnels } from "../src/insights";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import {
  activate,
  controls,
  consume,
  manage,
} from "../src/server/connectors/live/manage";
import { reveal } from "../src/server/connectors/live/vault";
import { SyncError } from "../src/server/connectors/live/model";
import {
  synchronize,
  type ScheduledSource,
} from "../src/server/connectors/live/worker";
import { readReport } from "../src/server/connectors/live/report";
import { googleConnector } from "../src/server/connectors/live/google";
import { brevoConnector } from "../src/server/connectors/live/brevo";
import { period, range } from "../src/server/periods";

process.env.LIVE_CREDENTIAL_KEY = randomBytes(32).toString("hex");
const port = 55439;
const postgres = new EmbeddedPostgres({
  databaseDir: mkdtempSync(join(tmpdir(), "intera-check-")),
  user: "postgres",
  password: randomBytes(32).toString("hex"),
  port,
  authMethod: "scram-sha-256",
  persistent: false,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-h", "127.0.0.1", "-k", ""],
  onLog: () => {},
  onError: () => {},
});
await postgres.initialise();
await postgres.start();
const db = postgres.getPgClient("postgres", "127.0.0.1");
const admin = randomUUID(),
  sid = randomUUID();
const user = async () => {
  await db.query("set role hub");
  await db.query("select set_config('hub.user_id',$1,false)", [admin]);
};
const worker = async () => {
  await db.query("set role intera_sync");
};
const at = new Date("2026-03-19T10:00:00Z");
const fixture = (s: ScheduledSource) => {
  assert(s.api_id && s.sealed);
  const grant = reveal({ ...s, api_id: s.api_id }, s.sealed);
  assert.equal(grant, "fixture-" + s.provider);
  if (s.provider === "brevo")
    return brevoConnector(
      s.account,
      grant,
      async (url) => {
        if (url.endsWith("/account")) return { user_id: 42 };
        const day = new URL(url).searchParams.get("startDate")!.slice(0, 10);
        return {
          count: 1,
          campaigns: [
            {
              id: Number(day.replaceAll("-", "")),
              status: "sent",
              statistics: { globalStats: { sent: 100, delivered: 95 } },
            },
          ],
        };
      },
      async () => {},
    );
  return googleConnector(
    s.provider,
    s.account,
    { clientId: "test", clientSecret: "test", refreshToken: grant },
    async (url, init) => {
      if (url.includes("oauth2."))
        return { access_token: "test", expires_in: 3600 };
      if (!init?.body)
        return { siteUrl: s.account, permissionLevel: "siteFullUser" };
      const query = JSON.parse(String(init.body));
      const { startDate, endDate } = query.dateRanges?.[0] ?? query;
      const days = range(startDate, endDate),
        offset = Number(query.offset ?? query.startRow);
      return {
        metadata: { timeZone: "Europe/Madrid" },
        rowCount: days.length,
        rows: days.slice(offset, offset + 50).map((day) =>
          s.provider === "ga4"
            ? {
                dimensionValues: [{ value: day.replaceAll("-", "") }],
                metricValues: [{ value: "20" }],
              }
            : { keys: [day], clicks: 2, impressions: 100 },
        ),
      };
    },
  );
};
try {
  await db.connect();
  await db.query(
    "create role hub;create schema auth;create table auth.users(id uuid primary key);create table auth.sessions(id uuid,user_id uuid,not_after timestamptz)",
  );
  for (const migration of [
    "001_hub",
    "002_manual_integrations",
    "003_api_integrations",
    "004_personal_keys",
    "005_insights",
    "006_personal_dashboard",
    "007_ga4",
    "optional/001_live",
    "optional/002_managed",
    "optional/004_ga4_scheduler",
  ])
    await db.query(
      readFileSync("supabase/migrations/" + migration + ".sql", "utf8"),
    );
  await db.query("insert into auth.users values($1)", [admin]);
  await db.query("insert into organizations values('demo','Test')");
  await db.query("insert into memberships values('demo',$1,'admin')", [admin]);
  await db.query(
    "insert into intera_live.sources(provider,account) values('ga4','123'),('search','sc-domain:example.invalid'),('brevo','42')",
  );
  await db.query(`insert into integration_setup.apis(org,id,provider,name,target,auth,header,credential)
 select 'demo',gen_random_uuid(),provider,provider,account,
 case when provider='brevo' then 'key' else 'oauth' end,
 case when provider='brevo' then 'api-key' end,case when provider='brevo' then 'unused'::bytea end from intera_live.sources`);
  await db.query(
    "insert into audit(org,user_id,event,object_id) select 'demo',$1,'api:create',id from integration_setup.apis",
    [admin],
  );
  await user();
  const revision = await saveInsights(db, "demo", empty, null);
  assert(revision);
  assert.equal(await saveInsights(db, "demo", empty, null), null);
  assert.equal((await insightSettings(db, "live")).revision, null);
  const updated = await saveInsights(db, "demo", empty, revision);
  assert(updated && updated !== revision);
  assert.equal(await saveInsights(db, "demo", empty, revision), null);
  const second = randomUUID();
  const addPersonal = () =>
    db.query(
      "insert into integration_setup.personal_keys(id,service,sealed) values(gen_random_uuid(),'brevo',$1) returning id,revision",
      [randomBytes(48)],
    );
  const { id: personalId, revision: keyRevision } = (await addPersonal())
    .rows[0];
  const storeBrevo = () =>
    saveFeed(
      db,
      "brevo",
      "42",
      [{ day: "2026-03-10", metric: "sent", value: 42 }],
      "2026-03-10",
      personalId,
      keyRevision,
      null,
    );
  assert(await storeBrevo());
  assert.equal((await feeds(db))?.length, 1);
  assert(await saveInsights(db, "personal", empty, null));
  await db.query("reset role");
  await db.query("insert into auth.users values($1)", [second]);
  await db.query("insert into memberships values('demo',$1,'admin')", [second]);
  await db.query("set role hub");
  await db.query("select set_config('hub.user_id',$1,false)", [second]);
  assert.equal((await insightSettings(db, "demo")).revision, null);
  assert.equal(await saveInsights(db, "demo", empty, updated), null);
  assert(await saveInsights(db, "demo", empty, null));
  for (const sql of ["select sealed from", "update", "delete from"]) {
    const set = sql === "update" ? " set issue='expired'" : "";
    assert.equal(
      (
        await db.query(
          sql + " integration_setup.personal_keys" + set + " where id=$1",
          [personalId],
        )
      ).rowCount,
      0,
    );
  }
  assert.equal(
    (
      await db.query(
        "select id from integration_setup.apis where integration_setup.owns_api(id)",
      )
    ).rowCount,
    0,
  );
  await addPersonal();
  assert.equal((await feeds(db))?.length, 0);
  assert.equal((await insightSettings(db, "personal")).revision, null);
  await assert.rejects(storeBrevo(), { code: "42501" });
  await user();
  assert.deepEqual(
    (await db.query("select id from integration_setup.personal_keys")).rows,
    [{ id: personalId }],
  );
  assert.equal((await controls(db)).length, 0);
  await db.query("reset role");
  await db.query("insert into intera_live.readers values($1)", [admin]);
  await user();
  const sources = await controls(db);
  assert.equal(sources.length, 3);
  await assert.rejects(db.query("select sealed from intera_live.sources"), {
    code: "42501",
  });
  const google = sources.find((s) => s.provider === "ga4")!;
  await db.query(
    "insert into intera_live.consents(state,user_id,sid,api_id,revision,verifier)values('state',$1,$2,$3,$4,'fake')",
    [admin, sid, google.api_id, google.revision],
  );
  assert.equal(await consume(db, "state", randomUUID()), undefined);
  assert.equal((await consume(db, "state", sid)).provider, "ga4");
  assert.equal(await consume(db, "state", sid), undefined);
  for (const source of sources)
    assert(await activate(db, source, "fixture-" + source.provider));
  await worker();
  assert.deepEqual(await synchronize(db, fixture, at), {
    brevo: "ok",
    ga4: "ok",
    search: "ok",
  });
  assert.equal(
    (await db.query("select count(*)::int as n from intera_live.points"))
      .rows[0].n,
    450,
  );
  await user();
  const rangeToCheck = period("week", "2026-03-09");
  const report = await readReport(db, rangeToCheck);
  assert.deepEqual(
    funnels(analyze(liveDataset(report), defaults)).map((f) => f.current),
    [2, 95],
  );
  assert.deepEqual(
    report.sources.map((s) => s.readings.map((m) => m.current.value)),
    [[700, 665], [140], [14, 700, 2]],
  );
  await worker();
  const done = { ga4: "done", search: "done", brevo: "done" };
  assert.deepEqual(await synchronize(db, fixture, at), done);
  await user();
  const linked = (await controls(db)).find((s) => s.provider === "ga4")!;
  assert(!linked.pending);
  assert(await manage(db, linked, "sync"));
  assert(!(await manage(db, linked, "sync")));
  await worker();
  assert.deepEqual(
    await synchronize(db, fixture, new Date("2026-03-20T05:30:00Z")),
    { ga4: "ok" },
  );
  const next = new Date("2026-03-20T10:00:00Z");
  assert.deepEqual(
    await synchronize(
      db,
      (s) => {
        const connector = fixture(s);
        if (s.provider === "search")
          connector.verify = async () => {
            throw new SyncError("auth");
          };
        return connector;
      },
      next,
    ),
    { ga4: "ok", brevo: "ok", search: "error" },
  );
  await user();
  const failed = (await readReport(db, rangeToCheck)).sources.find(
    (s) => s.provider === "search",
  )!;
  assert.equal(failed.error, "auth");
  assert.equal(failed.readings[0].current.value, 14);
  await worker();
  assert.deepEqual(await synchronize(db, fixture, next), {
    ...done,
    search: "ok",
  });
  assert.deepEqual(await synchronize(db, fixture, next), done);
  await user();
  assert(await manage(db, linked, "disconnect"));
  assert.equal((await readReport(db, rangeToCheck)).sources.length, 2);
  await assert.rejects(
    db.query("delete from integration_setup.apis where provider='brevo'"),
    { code: "23503" },
  );
  const brevo = (await controls(db)).find((s) => s.provider === "brevo")!;
  assert(await manage(db, brevo, "disconnect"));
  await db.query("delete from integration_setup.apis where provider='brevo'");
  assert.equal((await readReport(db, rangeToCheck)).sources.length, 1);
  await testGA4(db, admin, second);
  console.log(
    "Live pipeline passed: 3 providers, 90 days, 450 points, daily totals, permissions, consent, manual sync and disconnect.",
  );
} finally {
  await db.end();
  await postgres.stop();
}

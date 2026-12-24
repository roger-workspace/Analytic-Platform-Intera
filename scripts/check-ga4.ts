import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import {
  consumeGA4,
  fetchGA4,
  ga4Properties,
  linkGA4,
  manageGA4,
  selectProperty,
  startGA4,
  syncGA4,
} from "../src/server/ga4";
import { dashboardReport } from "../src/server/dashboard";
import type { Transport } from "../src/server/connectors/live/http";
import { range } from "../src/server/periods";

export async function testGA4(db: Client, owner: string, second: string) {
  const app = {
    clientId: "test",
    clientSecret: "test",
    redirectUri: "https://example.invalid/api/ga4/callback",
  };
  const sid = randomUUID();
  const at = new Date("2026-03-19T13:00:00Z");
  const next = new Date("2026-03-20T13:00:00Z");
  let refreshes = 0;
  const provider: Transport = async (url, init) => {
    if (url === "https://oauth2.googleapis.com/token") {
      refreshes++;
      assert.equal(
        new URLSearchParams(String(init.body)).get("refresh_token"),
        "fixture",
      );
      return Response.json({
        access_token: "fixture-access",
        expires_in: 3600,
      });
    }
    assert.equal(
      new Headers(init.headers).get("authorization"),
      "Bearer fixture-access",
    );
    const query = JSON.parse(String(init.body));
    const { startDate, endDate } = query.dateRanges[0];
    const days = range(startDate, endDate);
    return Response.json({
      metadata: { timeZone: "Europe/Madrid" },
      rowCount: days.length,
      rows: days
        .slice(+query.offset, +query.offset + 50)
        .map((day) => ({
          dimensionValues: [{ value: day.replaceAll("-", "") }],
          metricValues: [
            { value: url.endsWith("111:runReport") ? "11" : "22" },
          ],
        })),
    });
  };
  await db.query("reset role");
  await db.query(
    "insert into integration_setup.ga4_catalog values ('111','one.invalid',1),('222','two.invalid',2)",
  );
  await db.query("set role hub");
  assert.equal(await startGA4(db, sid, app, ["333"]), null);
  const url = await startGA4(db, sid, app, ["111", "222"]);
  assert(url);
  const params = new URL(url).searchParams;
  assert.equal(params.get("access_type"), "offline");
  const state = params.get("state")!;
  assert.equal(await consumeGA4(db, randomUUID(), state), null);
  const flow = await consumeGA4(db, sid, state);
  assert(flow);
  assert.equal(await consumeGA4(db, sid, state), null);
  assert.equal(flow.properties.length, 2);
  for (const p of flow.properties) {
    const result = await fetchGA4(app, "fixture", p, at, provider);
    assert.equal(result.readings.length, 90);
    assert(await linkGA4(db, owner, "fixture", p, result));
  }
  assert.equal(refreshes, 2);
  await assert.rejects(
    db.query("select sealed from integration_setup.ga4_connections"),
    { code: "42501" },
  );
  const props = await ga4Properties(db);
  assert.equal(selectProperty([], props, "333"), null);
  for (const [i, p] of props.entries()) {
    const scope = selectProperty([], props, p.property)!;
    const report = dashboardReport(scope.items, undefined, at);
    assert.equal(report.ga4Domain, p.domain);
    assert.equal(report.sources.length, 1);
    assert.equal(report.sources[0].readings[0].current.value, (i + 1) * 330);
    assert(await manageGA4(db, p.property, p.revision!, "refresh"));
  }
  await db.query("select set_config('hub.user_id',$1,false)", [second]);
  assert((await ga4Properties(db)).every((p) => !p.revision && !p.readings));
  assert.equal(
    await manageGA4(db, "111", props[0].revision!, "disconnect"),
    false,
  );
  await db.query("select set_config('hub.user_id',$1,false)", [owner]);
  await db.query("set role intera_sync");
  assert.deepEqual(Object.values(await syncGA4(db, app, provider, next)), [
    "ok",
    "ok",
  ]);
  assert.equal(refreshes, 4);
  assert.deepEqual(await syncGA4(db, app, provider, next), {});
  await db.query("set role hub");
  const [one, two] = await ga4Properties(db);
  assert.equal(one.readings?.length, 91);
  assert.equal(two.readings?.length, 91);
  assert(await manageGA4(db, one.property, one.revision!, "disconnect"));
  assert.equal(selectProperty([], await ga4Properties(db), "111"), null);
  assert(await manageGA4(db, two.property, two.revision!, "refresh"));
  await db.query("set role intera_sync");
  assert.equal(
    (await db.query("select property from integration_setup.ga4_connections"))
      .rowCount,
    1,
  );
  assert.deepEqual(
    Object.values(
      await syncGA4(
        db,
        app,
        async () => new Response(null, { status: 401 }),
        next,
      ),
    ),
    ["error"],
  );
  await db.query("set role hub");
  const failed = (await ga4Properties(db))[1];
  assert.equal(failed.issue, "auth");
  assert.equal(failed.next, null);
  assert.deepEqual(failed.readings, two.readings);
  console.log(
    "GA4 offline consent, two separate properties, refresh, account isolation, disconnect and revocation passed.",
  );
}

// The optional schema, test grants and fixture rows only exist inside this rollback.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { settings, host } from "./local";
import { synchronize } from "../src/server/connectors/live/worker";
import {
  SyncError,
  type Account,
  type Window,
} from "../src/server/connectors/live/model";
import { readReport, selection } from "../src/server/connectors/live/report";
import { range } from "../src/server/periods";
const db = new pg.Client({
  connectionString: "postgres://postgres:" + settings().db + "@" + host,
});
await db.connect();
try {
  await db.query("begin");
  await db.query(
    readFileSync("supabase/migrations/optional/001_live.sql", "utf8"),
  );
  const actor = randomUUID();
  await db.query("insert into intera_live.readers values($1)", [actor]);
  await db.query(
    "insert into intera_live.sources values ('ga4','1',true),('search','sc-domain:example.invalid',true),('brevo','2',false)",
  );
  await db.query("set local role intera_sync");
  let calls = 0;
  let fail = true;
  const factory = ({ provider }: Account) => ({
    async verify() {
      calls++;
      if (provider === "search" && fail) throw new SyncError("auth");
    },
    async extract({ start, end }: Window) {
      if (provider === "ga4")
        return range(start, end).map((day) => ({
          day,
          metric: "sessions" as const,
          value: 10,
        }));
      return range(start, end).flatMap((day) => [
        { day, metric: "clicks" as const, value: 1 },
        { day, metric: "impressions" as const, value: 50 },
      ]);
    },
  });
  const now = new Date("2026-03-20T12:00:00Z");
  assert.deepEqual(await synchronize(db, factory, now), {
    ga4: "ok",
    search: "error",
  });
  fail = false;
  assert.deepEqual(await synchronize(db, factory, now), {
    ga4: "done",
    search: "ok",
  });
  assert.deepEqual(await synchronize(db, factory, now), {
    ga4: "done",
    search: "done",
  });
  assert.equal(calls, 3);
  const tomorrow = new Date("2026-03-21T12:00:00Z");
  fail = true;
  assert.deepEqual(await synchronize(db, factory, tomorrow), {
    ga4: "ok",
    search: "error",
  });
  assert.equal(
    (await db.query("select count(*)::int as n from intera_live.points"))
      .rows[0].n,
    271,
  );
  assert.equal(
    (await db.query("select count(*)::int as n from intera_live.runs")).rows[0]
      .n,
    4,
  );
  await db.query("set local role hub");
  const p = selection("2026-03-12", "week", now);
  assert.deepEqual((await readReport(db, p)).sources, []);
  await db.query("select set_config('hub.user_id',$1,true)", [actor]);
  const data = await readReport(db, p);
  assert.equal(data.sources.length, 2);
  assert.equal(data.sources[0].readings[0].current.value, 70);
  assert.equal(data.sources[1].readings[2].current.value, 2);
  assert.equal(data.sources[1].error, "auth");
  assert.equal(data.sources[1].success, "2026-03-20");
  assert.equal(
    (
      await db.query(
        "select has_table_privilege('intera_live.points','INSERT') as write",
      )
    ).rows[0].write,
    false,
  );
  console.log(
    "Comprobación correcta de aislamiento, reintentos, actualización incremental, histórico y permisos.",
  );
} finally {
  await db.query("rollback");
  await db.end();
}

import type { Client } from "pg";
import {
  type Account,
  type Point,
  type Connector,
  SyncError,
  dayIn,
  plan,
  validate,
  providers,
  check,
} from "./model";

type Factory = (source: Account) => Connector;
export function due(now: Date) {
  const hh = Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Madrid",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(now),
  );
  return hh >= 9;
}
export async function synchronize(db: Client, make: Factory, now: Date) {
  const runDay = dayIn(now, "Europe/Madrid");
  const results: Record<string, string> = {};
  const { rows } = await db.query<Account>(
    "select provider,account from intera_live.sources where enabled order by provider",
  );
  for (const source of rows) {
    const { provider, account } = source;
    check(providers.includes(provider), "config");
    const key = [provider, account];
    // One session-level lock per source. Never hold an open transaction during remote I/O.
    const lock = "intera-live:" + provider;
    if (
      !(
        await db.query("select pg_try_advisory_lock(hashtext($1)) as ok", [
          lock,
        ])
      ).rows[0].ok
    ) {
      results[provider] = "busy";
      continue;
    }
    try {
      const history = (
        await db.query(
          `select max(end_day) filter(where status<>'error')::text as last,
 max(status) filter(where run_day=$3) as today,max(attempts) filter(where run_day=$3) as attempts
 from intera_live.runs where provider=$1 and account=$2`,
          [...key, runDay],
        )
      ).rows[0];
      if (history.today && history.today !== "error") {
        results[provider] = "done";
        continue;
      }
      if (history.attempts >= 3) {
        results[provider] = "exhausted";
        continue;
      }
      const window = plan(provider, now, history.last);
      const save = async (
        status: string,
        missing: number | null,
        error: string | null,
        points: Point[] = [],
      ) =>
        db.query(
          `with updated as (insert into intera_live.points(provider,account,day,metric,value)
 select $1,$2,day,metric,value from jsonb_to_recordset($9::jsonb) as p(day date,metric text,value bigint)
 on conflict(provider,account,day,metric) do update set value=excluded.value, fetched_at=clock_timestamp())
 insert into intera_live.runs
 (provider,account,run_day,start_day,end_day,status,missing,error_code) values($1,$2,$3,$4,$5,$6,$7,$8)
 on conflict(provider,account,run_day) do update set status=excluded.status,missing=excluded.missing,error_code=excluded.error_code,
 attempts=intera_live.runs.attempts+1,finished_at=clock_timestamp(),start_day=excluded.start_day,end_day=excluded.end_day`,
          [
            ...key,
            runDay,
            window.start,
            window.end,
            status,
            missing,
            error,
            JSON.stringify(points),
          ],
        );
      let writing = false;
      try {
        const connector = make(source);
        await connector.verify();
        const points = await connector.extract(window);
        const missing = validate(provider, window, points);
        writing = true;
        // A single atomic upsert protects previous readings when a day is omitted.
        const state = missing ? "partial" : "ok";
        await save(state, missing, null, points);
        results[provider] = state;
      } catch (e) {
        const code =
          e instanceof SyncError ? e.code : writing ? "storage" : "offline";
        await save("error", null, code);
        results[provider] = "error";
      }
    } finally {
      await db.query("select pg_advisory_unlock(hashtext($1))", [lock]);
    }
  }
  return results;
}

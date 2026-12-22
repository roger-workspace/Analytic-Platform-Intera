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

export type ScheduledSource = Account & {
  api_id: string | null;
  sealed: Buffer | null;
  revision: string;
  requested: string | null;
};
type Factory = (source: ScheduledSource) => Connector;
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
  const scheduled = due(now);
  const { rows } = await db.query<Pick<Account, "provider">>(
    "select provider from intera_live.sources where enabled and ($1 or requested_at is not null) order by requested_at nulls last,provider",
    [scheduled],
  );
  for (const { provider } of rows) {
    check(providers.includes(provider), "config");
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
      const source = (
        await db.query<ScheduledSource>(
          "select provider,account,api_id,sealed,revision,requested_at::text as requested from intera_live.sources where provider=$1 and enabled and ($2 or requested_at is not null)",
          [provider, scheduled],
        )
      ).rows[0];
      if (!source) continue;
      const key = [provider, source.account];
      const history = (
        await db.query(
          `select max(end_day) filter(where status<>'error')::text as last,
 max(status) filter(where run_day=$3 and scheduled) as today,max(attempts) filter(where run_day=$3) as attempts
 from intera_live.runs where provider=$1 and account=$2`,
          [...key, runDay],
        )
      ).rows[0];
      if (!source.requested && history.today && history.today !== "error") {
        results[provider] = "done";
        continue;
      }
      if (!source.requested && history.attempts >= 3) {
        results[provider] = "exhausted";
        continue;
      }
      const window = plan(provider, now, history.last);
      const save = async (
        status: string,
        missing: number | null,
        error: string | null,
        points: Point[] = [],
      ) => {
        await db.query("begin");
        try {
          // A disconnect or credential replacement during I/O invalidates this result.
          const current = await db.query(
            "select 1 from intera_live.sources where enabled and provider=$1 and account=$2 and revision=$3 for update",
            [...key, source.revision],
          );
          if (!current.rowCount) {
            await db.query("rollback");
            return false;
          }
          await db.query(
            `with updated as (insert into intera_live.points(provider,account,day,metric,value)
 select $1,$2,day,metric,value from jsonb_to_recordset($9::jsonb) as p(day date,metric text,value bigint)
 on conflict(provider,account,day,metric) do update set value=excluded.value, fetched_at=clock_timestamp())
 insert into intera_live.runs
 (provider,account,run_day,start_day,end_day,status,missing,error_code,scheduled) values($1,$2,$3,$4,$5,$6,$7,$8,$10)
 on conflict(provider,account,run_day) do update set status=excluded.status,scheduled=excluded.scheduled,missing=excluded.missing,error_code=excluded.error_code,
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
              scheduled,
            ],
          );
          if (source.requested)
            await db.query(
              "update intera_live.sources set requested_at=null where provider=$1 and requested_at=$2::timestamptz",
              [provider, source.requested],
            );
          await db.query("commit");
          return true;
        } catch (e) {
          await db.query("rollback");
          throw e;
        }
      };
      let writing = false;
      try {
        const connector = make(source);
        await connector.verify();
        const points = await connector.extract(window);
        const missing = validate(provider, window, points);
        writing = true;
        // A single atomic upsert protects previous readings when a day is omitted.
        const state = missing ? "partial" : "ok";
        results[provider] = (await save(state, missing, null, points))
          ? state
          : "cancelled";
      } catch (e) {
        const code =
          e instanceof SyncError ? e.code : writing ? "storage" : "offline";
        results[provider] = (await save("error", null, code))
          ? "error"
          : "cancelled";
      }
    } finally {
      await db.query("select pg_advisory_unlock(hashtext($1))", [lock]);
    }
  }
  return results;
}

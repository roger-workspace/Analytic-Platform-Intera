import type { Client } from "pg";
import { sources, extract, type Source } from "./connectors/demo";
import { first, last } from "./periods";
export async function sync(db: Client, fail?: Source) {
  for (const source of sources) {
    const params = ["demo", source, "sample-" + source];
    await db.query(
      "insert into connections(org,source,account,zone) values($1,$2,$3,'Europe/Madrid') on conflict do nothing",
      params,
    );
    let failed = false;
    await db.query("begin");
    try {
      if (source === fail) throw Error("Simulated outage");
      await db.query(
        `insert into metrics
 select $1,$2,$3,day,metric,dimension,unit,value,provisional,updated
 from jsonb_to_recordset($4::jsonb) as r(day date,metric text,dimension text,unit text,value integer,provisional boolean,updated timestamptz)
 on conflict(org,source,account,day,metric,dimension) do update set
 value=excluded.value,provisional=excluded.provisional,updated_at=excluded.updated_at`,
        [...params, JSON.stringify(extract(source))],
      );
      await db.query("commit");
    } catch (error) {
      if (!fail) console.error(source, (error as { code?: string }).code);
      await db.query("rollback");
      failed = true;
    }
    await db.query(
      `insert into sync_runs values($1,$2,$3,$4,$5,1,$6,now(),$7)
 on conflict(org,source,account,start_date,end_date,version) do update set state=excluded.state,error_code=excluded.error_code,updated_at=now()`,
      [
        ...params,
        first,
        last,
        failed ? "failed" : "ok",
        failed ? "source_failed" : null,
      ],
    );
  }
}
export const metricQuery = `select source,day::text,metric,dimension,unit,value,provisional,updated_at as updated
 from metrics where org='demo' and day between $1 and $2 order by day,dimension`;

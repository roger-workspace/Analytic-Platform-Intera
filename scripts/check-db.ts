import pg from "pg";
import assert from "node:assert/strict";
import { settings, host } from "./local";
import { sync } from "../src/server/sync";
const client = new pg.Client({
  connectionString: "postgres://postgres:" + settings().db + "@" + host,
});
await client.connect();
try {
  for (const name of ["connections", "sync_runs", "metrics"])
    await client.query(
      "create temp table " + name + " (like public." + name + " including all)",
    );
  const count = async (table: string) =>
    Number((await client.query("select count(*) from " + table)).rows[0].count);
  await sync(client, "Brevo");
  assert.equal(await count("sync_runs"), 3);
  assert.deepEqual(
    (
      await client.query("select distinct source from metrics order by source")
    ).rows.map((r) => r.source),
    ["GA4", "Search Console"],
  );
  assert.equal(
    (await client.query("select source from sync_runs where state='failed'"))
      .rows[0].source,
    "Brevo",
  );
  await sync(client);
  const full = await count("metrics");
  await sync(client);
  assert.equal(await count("metrics"), full);
  assert.equal(await count("sync_runs"), 3);
  assert.equal(
    (
      await client.query(
        "select count(*)::int as n from sync_runs where state='ok'",
      )
    ).rows[0].n,
    3,
  );
  await client.query("set role hub");
  assert.equal(await count("public.reports"), 0);
  assert.equal(await count("public.metrics"), 0);
  assert.equal(await count("integration_setup.apis"), 0);
  assert.equal(await count("integration_setup.personal_keys"), 0);
  await assert.rejects(
    client.query("select credential from integration_setup.apis limit 0"),
    { code: "42501" },
  );
  console.log(
    "Proveedor caído, reintento, idempotencia y RLS sin sesión correctos",
  );
} finally {
  await client.end();
}

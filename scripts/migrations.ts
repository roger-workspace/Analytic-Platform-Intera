import { readFileSync, readdirSync } from "node:fs";
import type { Client } from "pg";
export async function migrate(client: Client) {
  await client.query(
    "create table if not exists applied_migrations (filename text primary key)",
  );
  for (const file of readdirSync("supabase/migrations")
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    if (
      (
        await client.query(
          "select 1 from applied_migrations where filename=$1",
          [file],
        )
      ).rowCount
    )
      continue;
    await client.query("begin");
    await client.query(readFileSync("supabase/migrations/" + file, "utf8"));
    await client.query("insert into applied_migrations values ($1)", [file]);
    await client.query("commit");
  }
}

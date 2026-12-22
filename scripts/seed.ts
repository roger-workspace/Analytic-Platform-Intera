import pg from "pg";
import { AuthClient } from "@supabase/auth-js";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { adminToken, settings, secret, authUrl, host } from "./local";
import { sync, metricQuery } from "../src/server/sync";
import { choices, first, last } from "../src/server/periods";
import { summarize } from "../src/server/metrics";

if (process.env.DATA_MODE !== "demo" || process.env.AUTH_URL !== authUrl)
  throw Error("Solo para demo local");
const db = new pg.Client({
  connectionString: "postgres://postgres:" + settings().db + "@" + host,
});
await db.connect();
const { admin } = new AuthClient({
  url: authUrl,
  headers: { Authorization: "Bearer " + adminToken() },
  autoRefreshToken: false,
  persistSession: false,
});
await db.query(
  "insert into organizations values('demo','INTERA') on conflict do nothing",
);
const path = ".local/access.txt";
const roles = ["admin", "reader"];
if (!existsSync(path))
  writeFileSync(
    path,
    roles.map((r) => r + "@intera.test " + secret().slice(0, 20)).join("\n") +
      "\n",
    { flag: "wx", mode: 0o600 },
  );
const { data, error } = await admin.listUsers();
if (error) throw Error("Error de Auth " + error.status + " " + error.code);
for (const role of roles) {
  const email = role + "@intera.test";
  const password = readFileSync(path, "utf8")
    .split("\n")
    .find((line) => line.startsWith(email + " "))
    ?.split(" ")[1];
  if (!password) throw Error("Revisa el fichero local de acceso");
  const existing = data.users.find((u) => u.email === email);
  const result = existing
    ? await admin.updateUserById(existing.id, { password })
    : await admin.createUser({ email, password, email_confirm: true });
  if (result.error) throw Error("Error de alta " + result.error.code);
  await db.query(
    "insert into memberships values('demo',$1,$2) on conflict(org,user_id) do update set role=excluded.role",
    [result.data.user.id, role],
  );
}
await db.query("update connections set enabled=true where org='demo'");
await sync(db);
if ((await db.query("select 1 from sync_runs where state='failed'")).rowCount)
  throw Error("Falló la carga de demo");
const rows = (await db.query(metricQuery, [first, last])).rows;
for (const p of choices) {
  await db.query(
    `insert into reports(org,period,published,snapshot) values('demo',$1,true,$2)
 on conflict(org,period,version) do update set snapshot=excluded.snapshot,published=true,created_at=now()`,
    [p.key, summarize(p, rows)],
  );
}
await db.end();
console.log("Demo preparada. Acceso privado en .local/access.txt");

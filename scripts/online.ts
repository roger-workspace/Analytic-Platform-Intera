import pg from "pg";
import { AuthClient } from "@supabase/auth-js";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { secret, settings } from "./local";
import { migrate } from "./migrations";
import { seed } from "./seed-data";

settings();
const { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY } =
  process.env;
const caPath = ".local/supabase-ca.crt";
const project = SUPABASE_URL?.trim().match(
  /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/,
)?.[1];
if (!project) throw Error("Revisa SUPABASE_URL en .env.online");
if (!SUPABASE_PUBLISHABLE_KEY || !SUPABASE_SECRET_KEY)
  throw Error("Faltan las claves de Supabase en .env.online");
if (!existsSync(caPath)) throw Error("Falta el certificado en " + caPath);
const pooler = process.env.SUPABASE_POOLER_HOST?.trim() ?? "";
if (!/^[a-z0-9.-]+\.pooler\.supabase\.com$/.test(pooler))
  throw Error("Revisa SUPABASE_POOLER_HOST en .env.online");
if (!process.env.SUPABASE_DB_PASSWORD)
  throw Error("Falta SUPABASE_DB_PASSWORD en .env.online");
const ca = readFileSync(caPath, "utf8");
const authUrl = "https://" + project + ".supabase.co/auth/v1";

const store = ".local/online.json";
if (!existsSync(store))
  writeFileSync(store, JSON.stringify({ web: secret(), download: secret() }), {
    flag: "wx",
    mode: 0o600,
  });
const { web, download, applied } = JSON.parse(readFileSync(store, "utf8"));
if (![web, download].every((v) => /^[a-f0-9]{64}$/.test(v)))
  throw Error("Configuración en línea no válida");

// 28P01: wrong password, or the pooler still caches the previous one.
const connect = (client: pg.Client, hint: string) =>
  client.connect().catch((e: { code?: string }) => {
    console.error(e.code === "28P01" ? hint : e);
    process.exit(1);
  });
const db = new pg.Client({
  host: pooler,
  port: 5432,
  database: "postgres",
  user: "postgres." + project,
  password: process.env.SUPABASE_DB_PASSWORD,
  ssl: { ca },
});
await connect(
  db,
  "Contraseña principal rechazada. Revisa SUPABASE_DB_PASSWORD.",
);
try {
  const exists = (await db.query("select 1 from pg_roles where rolname='hub'"))
    .rowCount;
  // Resetting an unchanged password would invalidate the pooler cache again.
  if (!exists || applied !== web) {
    await db.query(
      (exists ? "alter" : "create") + " role hub login password '" + web + "'",
    );
    writeFileSync(store, JSON.stringify({ web, download, applied: web }));
  }
  await db.query("grant usage on schema public to hub");
  await migrate(db);
  // Supabase exposes "public" through its Data API. The app never uses it.
  await db.query(`
    alter table applied_migrations enable row level security;
    grant execute on function actor(), permission(text), active_session(uuid) to hub;
    revoke all on all tables in schema public from anon, authenticated;
    revoke execute on function active_session(uuid) from anon, authenticated;
  `);
  const { admin } = new AuthClient({
    url: authUrl,
    headers: {
      apikey: SUPABASE_SECRET_KEY,
      Authorization: "Bearer " + SUPABASE_SECRET_KEY,
    },
    autoRefreshToken: false,
    persistSession: false,
  });
  await seed(db, admin, ".local/online-access.txt");
} finally {
  await db.end();
}
const databaseUrl =
  "postgres://hub." + project + ":" + web + "@" + pooler + ":6543/postgres";
const check = new pg.Client({ connectionString: databaseUrl, ssl: { ca } });
await connect(
  check,
  "Datos cargados. Supabase aún no reconoce la contraseña nueva de la web. Espera dos minutos y repite el comando.",
);
const visible = (await check.query("select count(*)::int as n from metrics"))
  .rows[0].n;
await check.end();
if (visible !== 0) throw Error("RLS no protege los datos sin sesión");
writeFileSync(
  ".local/vercel.env",
  [
    "DATA_MODE=demo",
    "AUTH_URL=" + authUrl,
    "AUTH_KEY=" + SUPABASE_PUBLISHABLE_KEY,
    "DATABASE_URL=" + databaseUrl,
    "DATABASE_CA=" + Buffer.from(ca).toString("base64"),
    "DOWNLOAD_SECRET=" + download,
  ].join("\n") + "\n",
  { mode: 0o600 },
);
console.log("Supabase preparado.");
console.log("Variables para Vercel: .local/vercel.env");
console.log("Accesos en línea: .local/online-access.txt");

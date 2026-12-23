import { migrate } from "./migrations";
import { createServer } from "node:http";
import EmbeddedPostgres from "embedded-postgres";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { SMTPServer } from "smtp-server";
import { authUrl, host, settings, install, secret } from "./local";

const config = settings();
const env =
  "DATA_MODE=demo\nAUTH_URL=" +
  authUrl +
  "\nDATABASE_URL=postgres://hub:" +
  config.web +
  "@" +
  host +
  "\nDOWNLOAD_SECRET=" +
  config.download +
  "\n";
if (!existsSync(".env.local")) writeFileSync(".env.local", env, { flag: "wx" });
if (readFileSync(".env.local", "utf8") !== env)
  throw Error(
    "La configuración existente no coincide con esta demo. Se ha conservado.",
  );
if (!existsSync(".local/auth")) install();
const db = new EmbeddedPostgres({
  databaseDir: ".local/data",
  user: "postgres",
  port: 55432,
  password: config.db,
  authMethod: "scram-sha-256",
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-h", "127.0.0.1", "-k", ""],
  onLog: () => {},
  onError: () => {},
});
if (!existsSync(".local/data/PG_VERSION")) await db.initialise();
await db.start();
const client = db.getPgClient("postgres", "127.0.0.1");
await client.connect();
for (const [name, key] of [
  ["hub", "web"],
  ["identity", "auth"],
]) {
  if (
    !(await client.query("select 1 from pg_roles where rolname=$1", [name]))
      .rowCount
  )
    await client.query(
      "create role " + name + " login password '" + config[key] + "'",
    );
}
await client.query(
  "create schema if not exists auth authorization identity; alter role identity set search_path to auth,public; create extension if not exists pgcrypto;",
);
const smtp = new SMTPServer({
  disabledCommands: ["AUTH", "STARTTLS"],
  authOptional: true,
  onData(stream, session, done) {
    let raw = "";
    stream
      .on("data", (d) => (raw += d.toString()))
      .on("end", () => {
        const code = raw.replace(/=\r?\n/g, "").match(/INTERA-([0-9]{6,10})/);
        if (code)
          writeFileSync(".local/recovery.txt", code[1], { mode: 0o600 });
        done();
      });
  },
});
smtp.listen(55433, "127.0.0.1");
createServer((req, res) => {
  res.setHeader("Content-Type", "text/html");
  res.end("<p>INTERA-{{ .Token }}</p>");
}).listen(55434, "127.0.0.1");
const options = {
  cwd: ".local",
  env: {
    NODE_ENV: "development" as const,
    PATH: process.env.PATH,
    API_EXTERNAL_URL: authUrl,
    GOTRUE_API_HOST: "127.0.0.1",
    GOTRUE_API_PORT: "55431",
    GOTRUE_SITE_URL: "http://127.0.0.1:3000",
    GOTRUE_DB_DRIVER: "postgres",
    GOTRUE_DB_DATABASE_URL:
      "postgres://identity:" + config.auth + "@" + host + "?sslmode=disable",
    GOTRUE_DB_NAMESPACE: "auth",
    GOTRUE_JWT_SECRET: config.jwt,
    GOTRUE_JWT_AUD: "authenticated",
    GOTRUE_JWT_EXP: "3600",
    GOTRUE_DISABLE_SIGNUP: "true",
    GOTRUE_EXTERNAL_EMAIL_ENABLED: "true",
    GOTRUE_SMTP_HOST: "127.0.0.1",
    GOTRUE_SMTP_PORT: "55433",
    GOTRUE_SMTP_ADMIN_EMAIL: "demo@intera.test",
    GOTRUE_MAILER_TEMPLATES_RECOVERY: "http://127.0.0.1:55434/recovery",
    GOTRUE_SMTP_MAX_FREQUENCY: "1s",
    GOTRUE_LOG_LEVEL: "error",
  },
};
const migration = spawnSync("./auth", ["migrate"], options);
if (migration.status !== 0) throw Error("Error al migrar Supabase Auth");
const auth = spawn("./auth", ["serve"], options);
auth.stdout.resume();
auth.stderr.resume();
let closing = false;
async function close(code: number) {
  if (closing) return;
  closing = true;
  auth.kill();
  await db.stop();
  process.exit(code);
}
process.once("SIGINT", () => close(0));
process.once("SIGTERM", () => close(0));
process.on("exit", () => auth.kill());
auth.on("exit", () => {
  if (!closing) {
    console.error("Auth detenido");
    void close(1);
  }
});
for (let i = 0; i < 100; i++) {
  if (
    await fetch(authUrl + "/health")
      .then((r) => r.ok)
      .catch(() => false)
  )
    break;
  if (i === 99) throw Error("Auth no responde");
  await delay(200);
}
console.log("PostgreSQL y Supabase Auth listos");
await migrate(client);
// Do not replace a lost key when encrypted credentials already exist.
if (
  !existsSync(".local/api.key") &&
  !(
    await client.query(
      `select 1 from integration_setup.apis where credential is not null
       union all select 1 from integration_setup.personal_keys limit 1`,
    )
  ).rowCount
) {
  writeFileSync(".local/api.key", secret(), { flag: "wx", mode: 0o600 });
}
await client.end();
console.log("Migraciones aplicadas");

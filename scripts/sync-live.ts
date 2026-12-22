import pg from "pg";
import { googleConnector } from "../src/server/connectors/live/google";
import { brevoConnector } from "../src/server/connectors/live/brevo";
import { client, sleep } from "../src/server/connectors/live/http";
import { check } from "../src/server/connectors/live/model";
import {
  synchronize,
  type ScheduledSource,
} from "../src/server/connectors/live/worker";

// Installed only on the private scheduler. Never load .env.local or .env.online here.
import { reveal } from "../src/server/connectors/live/vault";
const env = process.env;
function connector(source: ScheduledSource) {
  const { provider, account, api_id, sealed } = source;
  const token = api_id ? reveal({ provider, account, api_id }, sealed!) : null;
  const request = client(fetch);
  if (provider === "brevo")
    return brevoConnector(account, token ?? env.LIVE_BREVO_KEY ?? "", request);
  return googleConnector(
    provider,
    account,
    {
      clientId: env.LIVE_GOOGLE_CLIENT_ID ?? "",
      clientSecret: env.LIVE_GOOGLE_CLIENT_SECRET ?? "",
      refreshToken:
        token ??
        (provider === "ga4"
          ? env.LIVE_GA4_REFRESH_TOKEN
          : env.LIVE_SEARCH_REFRESH_TOKEN) ??
        "",
    },
    request,
  );
}

async function run() {
  const now = new Date();
  check(
    env.LIVE_SYNC_ENABLED === "yes" &&
      env.LIVE_SYNC_DATABASE_URL &&
      env.LIVE_SYNC_DATABASE_CA,
    "config",
  );
  const target = new URL(env.LIVE_SYNC_DATABASE_URL);
  check(
    target.protocol === "postgres:" &&
      !target.search &&
      !target.hash &&
      target.port !== "6543" &&
      /^intera_worker(?:\.[a-z0-9]+)?$/.test(target.username),
    "config",
  );
  const db = new pg.Client({
    connectionString: target.href,
    connectionTimeoutMillis: 10000,
    ssl: {
      rejectUnauthorized: true,
      ca: Buffer.from(env.LIVE_SYNC_DATABASE_CA, "base64").toString("utf8"),
    },
  });
  try {
    await db.connect();
    await db.query("set role intera_sync");
    const result = await synchronize(db, connector, now);
    console.log(result);
    if (
      Object.values(result).some((state) =>
        ["error", "exhausted", "partial"].includes(state),
      )
    )
      process.exitCode = 1;
  } finally {
    await db.end();
  }
}
async function tick() {
  process.exitCode = 0;
  try {
    await run();
  } catch {
    console.error("Sync disabled or configuration unavailable.");
    process.exitCode = 1;
  }
}

// An optional private process. No scheduler is installed by the web app.
await tick();
if (process.argv.includes("--schedule") && env.LIVE_SYNC_ENABLED === "yes") {
  while (true) {
    const interval = 15 * 60 * 1000;
    await sleep(interval - (Date.now() % interval));
    await tick();
  }
}

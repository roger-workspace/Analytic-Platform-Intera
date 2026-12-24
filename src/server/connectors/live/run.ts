import { analyticsApp, syncGA4 } from "../../ga4";
import pg from "pg";
import { googleConnector } from "./google";
import { brevoConnector } from "./brevo";
import { client } from "./http";
import { check } from "./model";
import { synchronize, type ScheduledSource } from "./worker";

import { reveal } from "./vault";
const env = process.env;
function connector(source: ScheduledSource, managed: boolean) {
  const { provider, account, api_id, sealed } = source;
  if (managed) check(api_id && sealed, "config");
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

// An authenticated cloud dispatch must also claim the short-lived database ticket.
export async function runSync(ticket?: string) {
  const ca =
    env.LIVE_SYNC_DATABASE_CA ?? (ticket ? env.DATABASE_CA : undefined);
  const now = new Date();
  check(
    env.LIVE_SYNC_ENABLED === "yes" && env.LIVE_SYNC_DATABASE_URL && ca,
    "config",
  );
  const target = new URL(env.LIVE_SYNC_DATABASE_URL);
  check(
    target.protocol === "postgres:" &&
      !target.search &&
      !target.hash &&
      (ticket
        ? target.port === "5432" &&
          target.hostname.endsWith(".pooler.supabase.com")
        : target.port !== "6543") &&
      /^intera_worker(?:\.[a-z0-9]+)?$/.test(target.username),
    "config",
  );
  const db = new pg.Client({
    connectionString: target.href,
    connectionTimeoutMillis: 10000,
    ssl: {
      rejectUnauthorized: true,
      ca: Buffer.from(ca, "base64").toString("utf8"),
    },
  });
  try {
    await db.connect();
    await db.query("set role intera_sync");
    if (ticket) {
      const claim = await db.query<{ probe: boolean }>(
        "delete from intera_live.tickets where id=$1 and expires_at>now() returning probe",
        [ticket],
      );
      if (!claim.rowCount) return null;
      if (claim.rows[0].probe) {
        // Exercise the same RLS path without calling a provider, even after activation.
        await db.query(
          "select provider from intera_live.sources where enabled limit 1",
        );
        return { probe: "ok" } as Record<string, string>;
      }
    }
    const app = analyticsApp();
    const ga4 =
      app &&
      (
        await db.query(
          "select to_regclass('integration_setup.ga4_connections') is not null as enabled",
        )
      ).rows[0].enabled
        ? await syncGA4(db, app)
        : {};
    return {
      ...ga4,
      ...(await synchronize(db, (source) => connector(source, !!ticket), now)),
    };
  } finally {
    await db.end();
  }
}

export function needsAttention(result: Record<string, string>) {
  return Object.values(result).some((state) =>
    ["error", "exhausted", "partial"].includes(state),
  );
}

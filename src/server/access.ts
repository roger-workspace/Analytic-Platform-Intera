import { t } from "../messages";
import { AuthClient } from "@supabase/auth-js";
import { cookies } from "next/headers";
import { Pool, type PoolClient } from "pg";
import { createHmac } from "node:crypto";
import { metricQuery } from "./sync";
import { summarizeWithDaily, type Period } from "./metrics";
import { authGuard, hosted } from "./config";
export const cookie = "intera-demo";
export function auth() {
  authGuard();
  return new AuthClient({
    url: process.env.AUTH_URL!,
    headers: hosted() ? { apikey: process.env.AUTH_KEY! } : {},
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  });
}
export const roles = {
  reader: t("reader"),
  director: t("director"),
  marketing: "Marketing",
  admin: t("admin"),
};
export type Actor = { id: string; role: keyof typeof roles; sid: string };
const shared = globalThis as typeof globalThis & { interaPool?: Pool };
export async function authorized<T>(
  run: (c: PoolClient, user: Actor) => Promise<T>,
): Promise<T | null> {
  const token = (await cookies()).get(cookie)?.value;
  if (!token) return null;
  const {
    data: { user },
  } = await auth().getUser(token);
  if (!user) return null;
  const sid = JSON.parse(
    Buffer.from(token.split(".")[1], "base64url").toString(),
  ).session_id;
  if (!sid) return null;
  const pool = (shared.interaPool ??= new Pool({
    connectionString: process.env.DATABASE_URL,
    max: hosted() ? 2 : 6,
    ssl: hosted()
      ? { ca: Buffer.from(process.env.DATABASE_CA!, "base64").toString() }
      : undefined,
  }));
  const c = await pool.connect();
  try {
    await c.query("begin isolation level repeatable read");
    await c.query("select set_config('hub.user_id',$1,true)", [user.id]);
    const role = (
      await c.query(
        "select role from memberships where org='demo' and user_id=$1 and active_session($2)",
        [user.id, sid],
      )
    ).rows[0]?.role;
    const result =
      role && Object.hasOwn(roles, role)
        ? await run(c, { id: user.id, role, sid })
        : null;
    await c.query("commit");
    return result;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
export async function querySummary(c: PoolClient, p: Period) {
  const rows = (await c.query(metricQuery, [p.prior[0] ?? p.start, p.end]))
    .rows;
  const connections = (
    await c.query(
      "select source,enabled from connections where org='demo' order by source",
    )
  ).rows as { source: import("./connectors/demo").Source; enabled: boolean }[];
  const disabled = connections.filter((r) => !r.enabled).map((r) => r.source);
  return { ...summarizeWithDaily(p, rows, disabled), connections };
}
export async function audit(
  c: PoolClient,
  user: Actor,
  event: string,
  id?: string,
) {
  await c.query(
    "insert into audit(org,user_id,event,object_id) values('demo',$1,$2,$3)",
    [user.id, event, id ?? null],
  );
}
export function signature(
  user: Actor,
  id: string,
  format: string,
  expires: number,
  revision: string,
) {
  return createHmac("sha256", process.env.DOWNLOAD_SECRET!)
    .update(JSON.stringify([user.id, user.sid, id, format, expires, revision]))
    .digest("hex");
}
export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (hosted()) return origin === "https://" + req.headers.get("host");
  return (
    origin === "http://" + req.headers.get("host") &&
    /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)
  );
}

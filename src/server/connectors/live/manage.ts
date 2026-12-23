import type { ClientBase } from "pg";
import { installed } from "../../personal-keys";
import { liveKey, protect, type Binding } from "./vault";
import { type Provider } from "./model";

export type Control = Binding & {
  name: string;
  linked: boolean;
  pending: boolean;
  revision: string;
};
export function managementOrigin() {
  const origin = process.env.LIVE_APP_ORIGIN;
  if (
    process.env.LIVE_REPORTS_ENABLED !== "yes" ||
    process.env.LIVE_MANAGEMENT_ENABLED !== "yes" ||
    !origin ||
    !liveKey()
  )
    return null;
  const parsed = URL.parse(origin);
  return parsed?.protocol === "https:" && parsed.origin === origin
    ? origin
    : null;
}

export function googleApp(origin: string) {
  const clientId = process.env.LIVE_GOOGLE_CLIENT_ID,
    clientSecret = process.env.LIVE_GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  return { clientId, clientSecret, redirectUri: origin + "/api/live/callback" };
}

export async function controls(db: ClientBase) {
  if (!(await installed(db))) return [];
  const { rows } = await db.query<Control>(`
 select a.id as api_id,a.provider,a.target as account,a.name,s.revision,
   s.enabled as linked,s.requested_at is not null as pending
 from integration_setup.apis a join intera_live.sources s
 on a.provider=s.provider and a.target=s.account
 where a.org='demo' and integration_setup.owns_api(a.id) and (not s.enabled or s.api_id=a.id)
 and a.auth=case when a.provider='brevo' then 'key' else 'oauth' end
 order by a.provider,a.name`);
  return rows;
}
export async function controlFor(db: ClientBase, id: string) {
  return (await controls(db)).find((row) => row.api_id === id);
}

export async function activate(db: ClientBase, row: Control, token: string) {
  const result = await db.query(
    "update intera_live.sources set enabled=true,api_id=$1,sealed=$2,requested_at=clock_timestamp() where provider=$3 and account=$4 and revision=$5 and not enabled",
    [row.api_id, protect(row, token), row.provider, row.account, row.revision],
  );
  return result.rowCount === 1;
}

export async function manage(
  db: ClientBase,
  row: Control,
  action: "sync" | "disconnect",
) {
  const sql =
    action === "sync"
      ? "update intera_live.sources set requested_at=clock_timestamp() where api_id=$1 and revision=$2 and enabled and requested_at is null"
      : "update intera_live.sources set api_id=null,enabled=false,sealed=null,requested_at=null where api_id=$1 and revision=$2 and enabled";
  return (await db.query(sql, [row.api_id, row.revision])).rowCount === 1;
}

export type Consent = {
  api_id: string;
  revision: string;
  verifier: string;
  provider: Exclude<Provider, "brevo">;
};
export async function consume(db: ClientBase, state: string, sid: string) {
  return (
    await db.query<Consent>(
      `delete from intera_live.consents c using integration_setup.apis a
 where c.state=$1 and c.sid=$2 and c.user_id=public.actor() and c.expires_at>now()
 and a.id=c.api_id and a.provider in ('ga4','search')
 returning c.api_id,c.revision,c.verifier,a.provider`,
      [state, sid],
    )
  ).rows[0];
}

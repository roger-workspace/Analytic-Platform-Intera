import { insightSettings } from "@/server/insights";
import type { ClientBase } from "pg";
import { authorized } from "@/server/access";
import { hosted } from "@/server/config";
import { dayIn } from "@/server/connectors/live/model";
import {
  readReport,
  selection,
  insightRange,
} from "@/server/connectors/live/report";
import {
  controls,
  googleApp,
  managementOrigin,
} from "@/server/connectors/live/manage";

export function previewEnabled() {
  if (hosted()) return process.env.LIVE_REPORTS_ENABLED === "yes";
  return (
    process.env.NODE_ENV === "development" &&
    process.env.AUTH_URL === "http://127.0.0.1:55431" &&
    process.env.DATA_MODE === "demo"
  );
}
export async function liveAccess(db: ClientBase, role: string) {
  if (role !== "admin" || !previewEnabled()) return false;
  if (!hosted()) return true;
  const { rows } = await db.query(
    "select to_regclass('intera_live.readers') is not null as enabled",
  );
  return (
    !!rows[0].enabled &&
    !!(
      await db.query(
        "select 1 from intera_live.readers where user_id=public.actor()",
      )
    ).rowCount
  );
}
export async function management(db: ClientBase) {
  const origin = managementOrigin();
  if (!origin || !hosted()) return null;
  const { rows } = await db.query(
    "select to_regclass('intera_live.consents') is not null as installed",
  );
  if (!rows[0].installed) return null;
  return { items: await controls(db), google: !!googleApp(origin) };
}
export function load(
  date?: string,
  kind?: string,
  insights?: { from?: string; to?: string },
) {
  return authorized(async (db, user) => {
    if (!(await liveAccess(db, user.role))) return null;
    const base = selection(date, kind);
    const today = dayIn(new Date(), "Europe/Madrid");
    const selected =
      insights &&
      (insightRange(insights.from, insights.to) ??
        (base.end > today ? insightRange(base.start, today) : undefined));
    const report = await readReport(db, selected || base);
    return {
      ...report,
      saved: insights ? await insightSettings(db, "live") : null,
      management: insights ? null : await management(db),
    };
  });
}

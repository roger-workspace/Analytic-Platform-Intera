import { authorized } from "@/server/access";
import { hosted } from "@/server/config";
import { readReport, selection } from "@/server/connectors/live/report";

// Disabled in the hosted demo. An explicit deployment opt-in also requires RLS authorization.
export function previewEnabled() {
  if (hosted()) return process.env.LIVE_REPORTS_ENABLED === "yes";
  return (
    process.env.NODE_ENV === "development" &&
    process.env.AUTH_URL === "http://127.0.0.1:55431" &&
    process.env.DATA_MODE === "demo"
  );
}
export function load(date?: string, kind?: string) {
  return authorized(async (db, user) => {
    if (user.role !== "admin") return null;
    if (hosted()) {
      const ready = (
        await db.query(
          "select to_regclass('intera_live.readers') is not null as enabled",
        )
      ).rows[0].enabled;
      if (
        !ready ||
        !(
          await db.query(
            "select 1 from intera_live.readers where user_id=public.actor()",
          )
        ).rowCount
      )
        return null;
    }
    return readReport(db, selection(date, kind));
  });
}

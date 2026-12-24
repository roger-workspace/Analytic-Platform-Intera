import { ga4Properties, selectProperty } from "@/server/ga4";
import type { Report } from "@/server/connectors/live/report";
import { load, previewEnabled } from "../access";
import { dashboardReport, feeds } from "@/server/dashboard";
import { authorized, sameOrigin } from "@/server/access";
import { documentPDF, workbook } from "@/server/connectors/live/export";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const params = new URL(req.url).searchParams;
  const format = params.get("format");
  if (format !== "pdf" && format !== "xlsx")
    return new Response(null, { status: 400 });
  const personal = params.get("scope") === "personal";
  if (!personal && !previewEnabled())
    return new Response(null, { status: 404 });
  const report: Report | null = personal
    ? await authorized(async (db, user) => {
        if (user.role === "reader") return null;
        const items = await feeds(db);
        if (!items) return null;
        const scope = selectProperty(
          items,
          await ga4Properties(db),
          params.get("property") ?? undefined,
        );
        if (!scope || (scope.selected && !params.has("property"))) return null;
        const report = dashboardReport(scope.items, params.get("period") ?? "");
        return report.period.key === params.get("period") ? report : null;
      })
    : await load(
        params.get("date") ?? undefined,
        params.get("kind") ?? undefined,
      );
  if (!report) return new Response(null, { status: 403 });
  if (
    !report.imports?.length &&
    !report.sources.some((s) => s.readings.some((m) => m.current.coverage > 0))
  )
    return new Response(null, { status: 404 });
  const bytes =
    format === "pdf" ? await documentPDF(report) : await workbook(report);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type":
        format === "pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="INTERA-live-' +
        (report.ga4Domain ? report.ga4Domain + "-" : "") +
        report.period.key +
        "." +
        format +
        '"',
      "Cache-Control": "private, no-store",
    },
  });
}

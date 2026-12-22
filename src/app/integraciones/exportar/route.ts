import { load, previewEnabled } from "../access";
import { sameOrigin } from "@/server/access";
import { documentPDF, workbook } from "@/server/connectors/live/export";

export async function POST(req: Request) {
  if (!previewEnabled()) return new Response(null, { status: 404 });
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const params = new URL(req.url).searchParams;
  const format = params.get("format");
  if (format !== "pdf" && format !== "xlsx")
    return new Response(null, { status: 400 });
  const report = await load(
    params.get("date") ?? undefined,
    params.get("kind") ?? undefined,
  );
  if (!report) return new Response(null, { status: 403 });
  if (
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
        'attachment; filename="INTERA-integraciones-' +
        report.period.key +
        "." +
        format +
        '"',
      "Cache-Control": "private, no-store",
    },
  });
}

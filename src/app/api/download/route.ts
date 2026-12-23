import { fixtures } from "@/server/config";
import { timingSafeEqual } from "node:crypto";
import { authorized, signature, audit } from "@/server/access";
import { pdf, xlsx } from "@/server/reports";
export async function GET(req: Request) {
  if (!fixtures()) return new Response(null, { status: 404 });
  const query = new URL(req.url).searchParams;
  const revision = query.get("revision") ?? "";
  const id = query.get("id") ?? "",
    format = query.get("format") ?? "",
    expires = Number(query.get("expires")),
    sig = query.get("sig") ?? "";
  return (
    (await authorized(async (c, user) => {
      if (
        !["pdf", "xlsx"].includes(format) ||
        !Number.isSafeInteger(expires) ||
        expires <= Date.now() ||
        !/^[a-f0-9]{64}$/.test(sig) ||
        !timingSafeEqual(
          Buffer.from(sig),
          Buffer.from(signature(user, id, format, expires, revision)),
        )
      )
        return new Response(null, { status: 403 });
      const report = (
        await c.query(
          "select period,snapshot from reports where org='demo' and id=$1 and created_at::text=$2",
          [id, revision],
        )
      ).rows[0];
      if (!report) return new Response(null, { status: 404 });
      const bytes =
        format === "pdf"
          ? await pdf(report.snapshot)
          : await xlsx(report.snapshot);
      await audit(c, user, "download:" + format, id);
      return new Response(new Uint8Array(bytes), {
        headers: {
          "Content-Type":
            format === "pdf"
              ? "application/pdf"
              : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition":
            'attachment; filename="INTERA-demo-' +
            report.period +
            "." +
            format +
            '"',
          "Cache-Control": "private, no-store",
        },
      });
    })) ?? new Response(null, { status: 401 })
  );
}

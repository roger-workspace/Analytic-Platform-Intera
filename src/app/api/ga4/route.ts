import { authorized, sameOrigin } from "@/server/access";
import { hosted } from "@/server/config";
import { analyticsApp, manageGA4, startGA4 } from "@/server/ga4";
import { validId } from "@/server/insights";
export async function POST(req: Request) {
  if (
    !hosted() ||
    !sameOrigin(req) ||
    new URL(req.url).origin !== process.env.LIVE_APP_ORIGIN
  )
    return new Response(null, { status: 403 });
  const back = (code: string) =>
    Response.redirect(
      new URL("/?view=integrations&google=" + code, req.url),
      303,
    );
  if (
    !req.headers
      .get("content-type")
      ?.startsWith("application/x-www-form-urlencoded") ||
    Number(req.headers.get("content-length")) > 2048
  )
    return back("invalid");
  try {
    const form = await req.formData();
    const action = form.get("action");
    const app = analyticsApp();
    if (action === "authorize" && app) {
      const ids = form.getAll("property").map(String);
      const url = await authorized((db, user) =>
        startGA4(db, user.sid, app, ids),
      );
      return url
        ? new Response(null, {
            status: 303,
            headers: {
              Location: url,
              "Cache-Control": "no-store",
              "Referrer-Policy": "no-referrer",
            },
          })
        : back("invalid");
    }
    const property = String(form.get("property"));
    const revision = String(form.get("revision"));
    if (
      (action === "disconnect" || (action === "refresh" && app)) &&
      validId(revision)
    ) {
      const ok = await authorized((db) =>
        manageGA4(db, property, revision, action),
      );
      return back(
        !ok ? "invalid" : action === "disconnect" ? "disconnected" : "queued",
      );
    }
  } catch {
    return back("invalid");
  }
  return back("invalid");
}

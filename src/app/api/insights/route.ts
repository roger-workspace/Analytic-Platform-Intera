import { fixtures } from "@/server/config";
import { readInput } from "@/server/request-json";
import { authorized, sameOrigin } from "@/server/access";
import { saveInsights, validId, validSettings } from "@/server/insights";
import { liveAccess } from "../../integraciones/access";

export async function POST(request: Request) {
  const fail = (status: number) => new Response(null, { status });
  if (!sameOrigin(request)) return fail(403);
  if (request.headers.get("content-type") !== "application/json")
    return fail(415);
  if (Number(request.headers.get("content-length")) > 64000) return fail(413);
  try {
    const data = await readInput(request, 64000).catch(() => null);
    if (!data || typeof data !== "object" || Object.keys(data).length !== 3)
      return fail(400);
    const { mode, revision, settings } = data;
    if (
      (mode !== "demo" && mode !== "live" && mode !== "personal") ||
      (revision !== null && !validId(revision)) ||
      !validSettings(settings, mode)
    )
      return fail(400);
    return (
      (await authorized(async (db, user) => {
        if ((mode === "demo" && !fixtures()) || user.role === "reader")
          return fail(403);
        if (mode === "live" && !(await liveAccess(db, user.role)))
          return fail(403);
        if (user.role === "director" && settings.templates.length)
          return fail(403);
        const next = await saveInsights(db, mode, settings, revision);
        return next
          ? Response.json(
              { revision: next },
              { headers: { "Cache-Control": "no-store" } },
            )
          : fail(409);
      })) ?? fail(401)
    );
  } catch (e) {
    return fail((e as { code?: string })?.code === "40001" ? 409 : 503);
  }
}

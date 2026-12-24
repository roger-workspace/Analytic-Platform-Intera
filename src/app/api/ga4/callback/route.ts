import { authorized } from "@/server/access";
import { hosted } from "@/server/config";
import { analyticsApp, consumeGA4, fetchGA4, linkGA4 } from "@/server/ga4";
import { exchangeCode } from "@/server/connectors/live/consent";
import { client } from "@/server/connectors/live/http";
import { SyncError } from "@/server/connectors/live/model";

export const maxDuration = 300;
export async function GET(req: Request) {
  const url = new URL(req.url);
  const app = analyticsApp();
  if (!hosted() || !app || url.origin !== process.env.LIVE_APP_ORIGIN)
    return new Response(null, { status: 403 });
  const back = (code: string) =>
    new Response(null, {
      status: 303,
      headers: {
        Location: url.origin + "/?view=integrations&google=" + code,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  const state = url.searchParams.get("state");
  if (!state || !/^[-\w]{43}$/.test(state)) return back("invalid");
  try {
    const session = await authorized(async (db, user) => ({
      user,
      flow: await consumeGA4(db, user.sid, state),
    }));
    if (!session?.flow) return back("invalid");
    if (url.searchParams.has("error")) return back("denied");
    const { user, flow } = session;
    const token = await exchangeCode(
      "ga4",
      app,
      client(fetch),
      flow.verifier,
      url.searchParams,
    );
    // Only persist properties that actually returned a validated report.
    const batches = await Promise.allSettled(
      flow.properties.map((p) => fetchGA4(app, token, p)),
    );
    const count = await authorized(async (db, current) => {
      if (user.sid !== current.sid || user.id !== current.id) return 0;
      let linked = 0;
      for (const [index, batch] of batches.entries()) {
        if (
          batch.status === "fulfilled" &&
          (await linkGA4(
            db,
            current.id,
            token,
            flow.properties[index],
            batch.value,
          ))
        )
          linked++;
      }
      return linked;
    });
    if (count) return back(count === batches.length ? "connected" : "partial");
    const failure = batches.find((b) => b.status === "rejected");
    return back(
      failure?.reason instanceof SyncError ? failure.reason.code : "invalid",
    );
  } catch (e) {
    return back(e instanceof SyncError ? e.code : "invalid");
  }
}

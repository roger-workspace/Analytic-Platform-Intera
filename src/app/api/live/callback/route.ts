import { hosted } from "@/server/config";
import { authorized, audit } from "@/server/access";
import {
  managementOrigin,
  controlFor,
  consume,
  googleApp,
  activate,
} from "@/server/connectors/live/manage";
import { exchangeCode } from "@/server/connectors/live/consent";
import { client } from "@/server/connectors/live/http";

export async function GET(req: Request) {
  const origin = managementOrigin();
  const url = new URL(req.url);
  if (!hosted() || !origin || url.origin !== origin)
    return new Response(null, { status: 403 });
  const app = googleApp(origin);
  const back = (status: string) =>
    new Response(null, {
      status: 303,
      headers: {
        Location: origin + "/integraciones?sync=" + status,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  const state = url.searchParams.get("state");
  if (!app || !state || !/^[\w-]{43}$/.test(state)) return back("invalid");
  try {
    // Commit consumption before the exchange, including when consent was denied.
    const flow = await authorized(async (db, user) =>
      user.role === "admin" ? await consume(db, state, user.sid) : null,
    );
    if (!flow) return back("invalid");
    const token = await exchangeCode(
      flow.provider,
      app,
      client(fetch),
      flow.verifier,
      url.searchParams,
    );
    const linked = await authorized(async (db, user) => {
      if (user.role !== "admin") return false;
      const source = await controlFor(db, flow.api_id);
      if (
        !source ||
        source.provider !== flow.provider ||
        source.revision !== flow.revision ||
        source.linked
      )
        return false;
      if (!(await activate(db, source, token))) return false;
      await audit(db, user, "live:link", source.api_id);
      return true;
    });
    return back(linked ? "queued" : "invalid");
  } catch {
    return back("invalid");
  }
}

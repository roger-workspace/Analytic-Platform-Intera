import { hosted } from "@/server/config";
import { authorized, sameOrigin, audit } from "@/server/access";
import {
  managementOrigin,
  controlFor,
  manage,
  googleApp,
  activate,
} from "@/server/connectors/live/manage";
import { beginConsent } from "@/server/connectors/live/consent";

export async function POST(req: Request) {
  const origin = managementOrigin();
  if (
    !hosted() ||
    !origin ||
    !sameOrigin(req) ||
    req.headers.get("origin") !== origin
  )
    return new Response(null, { status: 403 });
  const back = (message: string) =>
    Response.redirect(origin + "/integraciones?sync=" + message, 303);
  if (Number(req.headers.get("content-length")) > 12000)
    return new Response(null, { status: 413 });
  try {
    const data = await req.formData();
    const id = data.get("id"),
      action = data.get("action");
    if (typeof id !== "string") return back("invalid");
    return (
      (await authorized(async (db, user) => {
        if (user.role !== "admin") return null;
        const source = await controlFor(db, id);
        if (!source || data.get("revision") !== source.revision)
          return back("invalid");
        if (action === "sync" || action === "disconnect") {
          if (!source.linked || !(await manage(db, source, action)))
            return back("invalid");
          await audit(db, user, "live:" + action, id);
          return back(action === "disconnect" ? "disconnected" : "queued");
        }
        if (action !== "authorize" || source.linked) return back("invalid");
        if (source.provider === "brevo") {
          const key = data.get("key");
          if (
            typeof key !== "string" ||
            !/^[!-~]{1,4096}$/.test(key) ||
            !(await activate(db, source, key))
          )
            return back("invalid");
          await audit(db, user, "live:link", id);
          return back("queued");
        }
        const app = googleApp(origin);
        if (!app) return back("invalid");
        const flow = beginConsent(source.provider, app, user.sid);
        await db.query(
          "delete from intera_live.consents where expires_at<=now() or api_id=$1",
          [id],
        );
        await db.query(
          "insert into intera_live.consents(state,user_id,sid,api_id,revision,verifier) values($1,$2,$3,$4,$5,$6)",
          [flow.state, user.id, user.sid, id, source.revision, flow.verifier],
        );
        await audit(db, user, "live:consent", id);
        return Response.redirect(flow.url, 303);
      })) ?? new Response(null, { status: 403 })
    );
  } catch {
    return back("invalid");
  }
}

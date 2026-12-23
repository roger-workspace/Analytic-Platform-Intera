import { callService } from "@/server/key-services";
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
    if (action === "authorize" && data.has("key")) {
      const key = data.get("key");
      if (typeof key !== "string") return back("invalid");
      const owner = await authorized(async (db, user) => {
        if (user.role !== "admin") return null;
        const row = await controlFor(db, id);
        return row?.provider === "brevo" &&
          !row.linked &&
          row.revision === data.get("revision")
          ? { row, id: user.id, sid: user.sid }
          : null;
      });
      if (!owner) return back("invalid");
      const tested = await callService(
        "brevo",
        key,
        "check",
        owner.row.account,
      );
      if (!tested.ok) return back("key-" + tested.issue);
      return (
        (await authorized(async (db, user) => {
          if (
            user.id !== owner.id ||
            user.sid !== owner.sid ||
            user.role !== "admin"
          )
            return null;
          const source = await controlFor(db, id);
          if (
            !source ||
            source.revision !== owner.row.revision ||
            !(await activate(db, source, key))
          )
            return back("invalid");
          await audit(db, user, "live:link", id);
          return back("queued");
        })) ?? new Response(null, { status: 403 })
      );
    }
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
        if (source.provider === "brevo") return back("invalid");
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

import { fixtures } from "@/server/config";
import { authorized, sameOrigin, audit } from "@/server/access";
import { sources } from "@/server/connectors/demo";
export async function POST(req: Request) {
  if (!fixtures()) return new Response(null, { status: 404 });
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const data = await req.formData();
  return (
    (await authorized(async (c, user) => {
      if (user.role !== "admin") return new Response(null, { status: 403 });
      const source = sources.find((s) => s === data.get("source"));
      if (!source || !["true", "false"].includes(String(data.get("enabled"))))
        return new Response(null, { status: 400 });
      await c.query(
        "update connections set enabled=$1 where org='demo' and source=$2",
        [data.get("enabled") === "true", source],
      );
      await audit(c, user, "connection:" + source + ":" + data.get("enabled"));
      return Response.redirect(
        new URL("/?view=integrations", req.headers.get("origin")!),
        303,
      );
    })) ?? new Response(null, { status: 401 })
  );
}

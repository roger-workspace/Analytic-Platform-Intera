import { fixtures } from "@/server/config";
import { authorized, sameOrigin, querySummary, audit } from "@/server/access";
import { selectedPeriod } from "@/server/periods";
export async function POST(req: Request) {
  if (!fixtures()) return new Response(null, { status: 404 });
  if (!sameOrigin(req)) return new Response(null, { status: 403 });
  const data = await req.formData();
  return (
    (await authorized(async (c, user) => {
      if (user.role === "reader") return new Response(null, { status: 403 });
      const p = selectedPeriod(data.get("period"));
      if (!p) return new Response(null, { status: 400 });
      const { summary } = await querySummary(c, p);
      const { rows } = await c.query(
        `insert into reports(org,period,published,snapshot) values('demo',$1,true,$2)
 on conflict(org,period,version) do update set snapshot=excluded.snapshot,created_at=now() returning id`,
        [p.key, summary],
      );
      await audit(c, user, "generate", rows[0].id);
      return Response.redirect(
        new URL(
          "/?view=reports&period=" + p.key + "&done=1",
          req.headers.get("origin")!,
        ),
        303,
      );
    })) ?? new Response(null, { status: 401 })
  );
}

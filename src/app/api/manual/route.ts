import { fixtures } from "@/server/config";
import { authorized, sameOrigin, audit } from "@/server/access";
import { maxBytes, parseCSV, providers } from "@/manual";
const invalid = (error: string, status = 400) =>
  Response.json({ error }, { status });
export async function POST(req: Request) {
  if (!fixtures()) return new Response(null, { status: 404 });
  if (!sameOrigin(req)) return invalid("Invalid origin.", 403);
  return (
    (await authorized(async (c, user) => {
      if (user.role !== "admin")
        return invalid("Only administrators can manage integrations.", 403);
      if (Number(req.headers.get("content-length")) > maxBytes + 4096)
        return invalid("The file exceeds the 64 KB limit.", 413);
      const data = await req.formData();
      const action = data.get("action");
      const id = String(data.get("id") ?? "");
      if (
        action !== "create" &&
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)
      )
        return invalid("Invalid ID.");
      if (action === "delete") {
        const deleted = await c.query(
          "delete from manual_integrations where org='demo' and id=$1",
          [id],
        );
        if (!deleted.rowCount)
          return invalid("This integration no longer exists.", 404);
        await audit(c, user, "manual:delete", id);
        return Response.json({ ok: true });
      }
      const csv = data.get("csv");
      if (typeof csv !== "string" || Buffer.byteLength(csv) > maxBytes)
        return invalid("Use a CSV file up to 64 KB.");
      let readings;
      try {
        readings = csv ? parseCSV(csv) : [];
      } catch (e) {
        return invalid((e as Error).message);
      }
      if (action === "import" && readings.length) {
        const updated = await c.query(
          "update manual_integrations set readings=$1,updated_at=now() where id=$2 and org='demo'",
          [JSON.stringify(readings), id],
        );
        if (!updated.rowCount)
          return invalid("This integration no longer exists.", 404);
        await audit(c, user, "manual:import", id);
        return Response.json({ ok: true });
      }
      const provider = String(data.get("provider"));
      const name = String(data.get("name") ?? "")
        .trim()
        .normalize("NFC")
        .replace(/ +/g, " ");
      if (
        action !== "create" ||
        !providers.includes(provider) ||
        !/^\p{L}[\p{L}\p{N} ._()&-]{1,69}$/u.test(name)
      )
        return invalid(
          "Choose a source and a name of 2 to 70 characters starting with a letter. Avoid links and special characters.",
        );
      const result = await c.query(
        "insert into manual_integrations(org,provider,name,readings) values('demo',$1,$2,$3) on conflict do nothing returning id",
        [provider, name, JSON.stringify(readings)],
      );
      if (!result.rowCount)
        return invalid(
          "An integration with this name and source already exists.",
          409,
        );
      await audit(c, user, "manual:create", result.rows[0].id);
      return Response.json({ ok: true });
    })) ?? invalid("Sign in again.", 401)
  );
}

import { fixtures } from "@/server/config";
import { randomUUID } from "node:crypto";
import type { ApiIntegration } from "@/api-integrations";
import { authorized, sameOrigin, audit } from "@/server/access";
import {
  apiInstalled,
  encryptionKey,
  parseApi,
  seal,
} from "@/server/api-integrations";

const invalid = (error: string, status = 400) =>
  Response.json({ error }, { status });

export async function POST(req: Request) {
  if (!fixtures()) return new Response(null, { status: 404 });
  if (!sameOrigin(req)) return invalid("Invalid origin.", 403);
  return (
    (await authorized(async (c, user) => {
      if (user.role !== "admin")
        return invalid("Administrator access required.", 403);
      if (Number(req.headers.get("content-length")) > 16384)
        return invalid("The configuration exceeds the size limit.", 413);
      const data = await req.formData().catch(() => null);
      if (!data) return invalid("Invalid form.");
      const action = data.get("action");
      if (action !== "create" && action !== "replace" && action !== "delete")
        return invalid("Invalid action.");
      const id = action === "create" ? randomUUID() : String(data.get("id"));
      if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))
        return invalid("Invalid ID.");
      if (!(await apiInstalled(c)))
        return invalid("Apply the API migration first.", 503);
      if (action === "delete") {
        const result = await c.query(
          "delete from integration_setup.apis where org='demo' and id=$1 and integration_setup.owns_api(id)",
          [id],
        );
        if (!result.rowCount)
          return invalid("This configuration no longer exists.", 404);
      } else {
        const api =
          action === "create"
            ? parseApi(data, id)
            : (
                await c.query<ApiIntegration>(
                  "select id,provider,name,target,auth,header from integration_setup.apis where org='demo' and id=$1 and integration_setup.owns_api(id) for update",
                  [id],
                )
              ).rows[0];
        if (!api) return invalid("This configuration no longer exists.", 404);
        if (typeof api === "string") return invalid(api);
        const value = data.get("credential");
        let credential = null;
        if (api.auth === "oauth") {
          if (value !== null || action === "replace")
            return invalid("OAuth does not accept a manual key.");
        } else {
          const key = encryptionKey();
          if (!key) return invalid("Credential storage is unavailable.", 503);
          if (typeof value !== "string" || !/^[!-~]{1,4096}$/.test(value))
            return invalid(
              "Enter a key or token of up to 4096 characters without spaces or prefixes.",
            );
          credential = seal(key, api, value);
        }
        if (action === "create") {
          const result = await c.query(
            "insert into integration_setup.apis(org,id,provider,name,target,auth,header,credential) values('demo',$1,$2,$3,$4,$5,$6,$7) on conflict do nothing",
            [
              id,
              api.provider,
              api.name,
              api.target,
              api.auth,
              api.header,
              credential,
            ],
          );
          if (!result.rowCount)
            return invalid(
              "An API with this name and platform already exists.",
              409,
            );
        } else {
          await c.query(
            "update integration_setup.apis set credential=$1 where org='demo' and id=$2 and integration_setup.owns_api(id)",
            [credential, id],
          );
        }
      }
      await audit(c, user, "api:" + action, id);
      return Response.json({ ok: true });
    }).catch((error: unknown) => {
      if ((error as { code?: string })?.code === "23503")
        return invalid(
          "Disconnect the live source before deleting its configuration.",
          409,
        );
      throw error;
    })) ?? invalid("Sign in again.", 401)
  );
}

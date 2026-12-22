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
  if (!sameOrigin(req)) return invalid("Origen no válido.", 403);
  return (
    (await authorized(async (c, user) => {
      if (user.role !== "admin")
        return invalid("Se requiere Administración.", 403);
      if (Number(req.headers.get("content-length")) > 16384)
        return invalid("La configuración supera el tamaño permitido.", 413);
      const data = await req.formData().catch(() => null);
      if (!data) return invalid("Formulario no válido.");
      const action = data.get("action");
      if (action !== "create" && action !== "replace" && action !== "delete")
        return invalid("Acción no válida.");
      const id = action === "create" ? randomUUID() : String(data.get("id"));
      if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))
        return invalid("Identificador no válido.");
      if (!(await apiInstalled(c)))
        return invalid("Falta aplicar la migración de API.", 503);
      if (action === "delete") {
        const result = await c.query(
          "delete from integration_setup.apis where org='demo' and id=$1",
          [id],
        );
        if (!result.rowCount)
          return invalid("La configuración ya no existe.", 404);
      } else {
        const api =
          action === "create"
            ? parseApi(data, id)
            : (
                await c.query<ApiIntegration>(
                  "select id,provider,name,target,auth,header from integration_setup.apis where org='demo' and id=$1 for update",
                  [id],
                )
              ).rows[0];
        if (!api) return invalid("La configuración ya no existe.", 404);
        if (typeof api === "string") return invalid(api);
        const value = data.get("credential");
        let credential = null;
        if (api.auth === "oauth") {
          if (value !== null || action === "replace")
            return invalid("OAuth no admite claves manuales.");
        } else {
          const key = encryptionKey();
          if (!key)
            return invalid(
              "El servidor aún no admite guardar credenciales.",
              503,
            );
          if (typeof value !== "string" || !/^[!-~]{1,4096}$/.test(value))
            return invalid(
              "Introduce la clave o el token sin espacios ni prefijos, hasta 4096 caracteres.",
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
              "Ya existe una API con ese nombre y plataforma.",
              409,
            );
        } else {
          await c.query(
            "update integration_setup.apis set credential=$1 where org='demo' and id=$2",
            [credential, id],
          );
        }
      }
      await audit(c, user, "api:" + action, id);
      return Response.json({ ok: true });
    })) ?? invalid("Inicia sesión de nuevo.", 401)
  );
}

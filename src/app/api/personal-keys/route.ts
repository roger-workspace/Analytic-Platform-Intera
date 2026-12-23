import { randomUUID } from "node:crypto";
import { authorized, sameOrigin, audit } from "@/server/access";
import { encryptionKey } from "@/server/api-integrations";
import { decryptSecret, encryptSecret } from "@/server/encrypted-secret";
import { installed, keyContext } from "@/server/personal-keys";
import { callService, personalServices } from "@/server/key-services";
import { keyIssues } from "@/personal-keys";

const reply = (status: number, message: string) =>
  Response.json(
    { message },
    { status, headers: { "Cache-Control": "private, no-store" } },
  );
const expired = () => reply(401, "Sign in again.");
const stale = () => reply(409, "This key has changed. Refresh and try again.");
const unavailable = () => reply(503, "Credential storage is unavailable.");
const malformed = () => reply(400, "Invalid request.");
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;

async function readInput(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    size += next.value.byteLength;
    if (size > 10000) {
      await reader.cancel();
      return null;
    }
    chunks.push(next.value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return reply(403, "Invalid origin.");
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  )
    return malformed();
  const size = Number(request.headers.get("content-length"));
  if (!Number.isSafeInteger(size) || size < 0 || size > 10000)
    return malformed();
  try {
    const data = await readInput(request).catch(() => null);
    if (
      !data ||
      typeof data !== "object" ||
      Object.keys(data).some(
        (k) =>
          !["action", "id", "revision", "service", "credential"].includes(k),
      )
    )
      return malformed();
    const { action, id, revision, service, credential } = data;
    if (!["create", "replace", "test", "use", "delete"].includes(action))
      return malformed();
    const creating = action === "create",
      saving = creating || action === "replace";
    if (
      creating
        ? !personalServices.some((s) => s.id === service) ||
          id !== undefined ||
          revision !== undefined
        : typeof id !== "string" ||
          !uuid.test(id) ||
          typeof revision !== "string" ||
          !uuid.test(revision) ||
          service !== undefined
    )
      return malformed();
    if (
      saving
        ? typeof credential !== "string" || !/^[!-~]{1,4096}$/.test(credential)
        : credential !== undefined
    )
      return reply(400, "Enter the key or token without spaces or a prefix.");

    const context = await authorized(async (db, user) => {
      if (!(await installed(db))) return unavailable();
      const session = { owner: user.id, sid: user.sid };
      if (creating)
        return {
          ...session,
          id: randomUUID(),
          service: service as string,
          sealed: null,
        };
      const args = [id, revision, user.id];
      const filter = "where id=$1 and revision=$2 and owner_id=$3";
      if (action === "delete") {
        const result = await db.query(
          "delete from integration_setup.personal_keys " + filter,
          args,
        );
        if (!result.rowCount) return reply(404, "Key not found.");
        await audit(db, user, "personal:delete", id);
        return reply(200, "Key removed.");
      }
      const row = (
        await db.query<{ service: string; sealed: Buffer }>(
          "select service,sealed from integration_setup.personal_keys " +
            filter,
          args,
        )
      ).rows[0];
      if (!row) return reply(404, "Key not found.");
      return { ...session, id: id as string, ...row };
    });
    if (!context) return expired();
    if (context instanceof Response) return context;
    const key = encryptionKey();
    if (!key) return unavailable();
    const binding = keyContext(context.owner, context.service, context.id);
    // No transaction or database connection stays open during remote I/O.
    const check = async () => {
      let value: string;
      try {
        value = saving
          ? credential
          : decryptSecret(key, binding, context.sealed!);
      } catch {
        return { ok: false, issue: "storage" } as const;
      }
      return callService(
        context.service,
        value,
        action === "use" ? "usage" : "check",
      );
    };
    const result = await check();
    if (saving && !result.ok) return reply(422, keyIssues[result.issue]);
    return (
      (await authorized(async (db, user) => {
        if (user.id !== context.owner || user.sid !== context.sid)
          return expired();
        if (saving) {
          const sealed = encryptSecret(key, binding, credential);
          const change = creating
            ? await db.query(
                "insert into integration_setup.personal_keys(id,service,sealed) values($1,$2,$3) on conflict do nothing",
                [context.id, context.service, sealed],
              )
            : await db.query(
                "update integration_setup.personal_keys set sealed=$1,issue=null,checked_at=now(),revision=gen_random_uuid() where id=$2 and revision=$3 and owner_id=$4",
                [sealed, id, revision, user.id],
              );
          if (!change.rowCount)
            return creating
              ? reply(409, "Already connected. Use Replace key instead.")
              : stale();
        } else {
          const changed = await db.query(
            "update integration_setup.personal_keys set checked_at=now(),issue=$1 where id=$2 and revision=$3 and owner_id=$4",
            [result.ok ? null : result.issue, id, revision, user.id],
          );
          if (!changed.rowCount) return stale();
        }
        await audit(db, user, "personal:" + action, context.id);
        if (!result.ok) return reply(422, keyIssues[result.issue]);
        return reply(
          200,
          (creating ? "Connected. " : saving ? "Key replaced. " : "") +
            result.summary,
        );
      })) ?? expired()
    );
  } catch (error) {
    if ((error as { code?: string })?.code === "40001") return stale();
    return unavailable();
  }
}

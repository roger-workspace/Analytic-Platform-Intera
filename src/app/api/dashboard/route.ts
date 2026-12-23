import { authorized, sameOrigin } from "@/server/access";
import {
  feeds,
  pullMetrics,
  saveFeed,
  isConnector,
  type Feed,
} from "@/server/dashboard";
import { encryptionKey } from "@/server/api-integrations";
import { keyContext } from "@/server/personal-keys";
import { decryptSecret } from "@/server/encrypted-secret";
import { readInput } from "@/server/request-json";
import { SyncError, dayIn, failures } from "@/server/connectors/live/model";
import { parseCSV, maxBytes } from "@/manual";
import { validId } from "@/server/insights";
export const maxDuration = 300;
const reply = (status: number, message: string) =>
  Response.json(
    { message },
    { status, headers: { "Cache-Control": "no-store" } },
  );
const expired = () => reply(401, "Sign in again.");
const bad = () => reply(400, "Check the source and account details.");
const stale = () =>
  reply(409, "This connection changed. Reload and try again.");
const done = () => reply(200, "Dashboard updated.");
export async function POST(req: Request) {
  if (!sameOrigin(req)) return reply(403, "Invalid origin.");
  if (req.headers.get("content-type") !== "application/json") return bad();
  try {
    const body = await readInput(req, 135000).catch(() => null);
    if (
      !body ||
      Object.keys(body).some(
        (k) =>
          ![
            "action",
            "provider",
            "revision",
            "keyRevision",
            "account",
            "csv",
          ].includes(k),
      )
    )
      return bad();
    const { provider, revision, action, keyRevision, account, csv } = body;
    if (
      typeof provider !== "string" ||
      !(
        isConnector(provider) ||
        provider === "linkedin" ||
        provider === "youtube"
      ) ||
      !(revision === null || validId(revision))
    )
      return bad();
    const context = await authorized(async (db, user) => {
      const all = await feeds(db);
      if (!all) return reply(503, "Dashboard storage is unavailable.");
      const old = all.find((f) => f.provider === provider);
      if ((old?.revision ?? null) !== revision) return stale();
      if (action === "remove" && old) {
        const deleted = await db.query(
          "delete from integration_setup.dashboard_sources where owner_id=$1 and provider=$2 and revision=$3",
          [user.id, provider, revision],
        );
        return deleted.rowCount ? reply(200, "Source removed.") : stale();
      }
      if (!isConnector(provider)) {
        if (
          action !== "upload" ||
          typeof csv !== "string" ||
          Buffer.byteLength(csv) > maxBytes
        )
          return bad();
        let rows;
        try {
          rows = parseCSV(csv);
        } catch (e) {
          return reply(400, (e as Error).message);
        }
        const through = rows
          .map((r) => r.date)
          .sort()
          .at(-1)!;
        if (
          through > dayIn(new Date(), "Europe/Madrid") ||
          through < "2001-01-01" ||
          rows.some((r) => r.date < "2001-01-01")
        )
          return reply(400, "Choose dates from 2001 through today.");
        return (await saveFeed(
          db,
          provider,
          provider,
          rows,
          through,
          null,
          null,
          revision,
        ))
          ? done()
          : stale();
      }
      if (
        !validId(keyRevision) ||
        !(action === "connect" || (action === "refresh" && old))
      )
        return bad();
      const target = action === "refresh" ? old!.account : account;
      if (
        typeof target !== "string" ||
        target.length > 512 ||
        (provider === "ga4" && !/^\d{1,24}$/.test(target)) ||
        (provider === "search" &&
          !/^(?:sc-domain:[a-z0-9.-]+|https:\/\/[a-z0-9.-]+(?:\/[^?#@\s]*)?)$/i.test(
            target,
          ))
      )
        return bad();
      const key = (
        await db.query(
          "select id,sealed from integration_setup.personal_keys where owner_id=$1 and service=$2 and revision=$3",
          [user.id, provider, keyRevision],
        )
      ).rows[0];
      if (!key) return stale();
      // A rotated key must be explicitly reconnected before replacing its previous series.
      const previous =
        old ??
        (
          await db.query<
            Pick<Feed, "revision" | "account" | "through" | "readings">
          >(
            "select revision,account,through::text,readings from integration_setup.dashboard_sources where provider=$1 and key_id=$2 and owner_id=$3",
            [provider, key.id, user.id],
          )
        ).rows[0];
      return {
        owner: user.id,
        sid: user.sid,
        key,
        provider,
        target,
        previous,
        expected: previous?.revision ?? null,
      };
    });
    if (!context) return expired();
    if (context instanceof Response) return context;
    const secret = encryptionKey();
    if (!secret) return reply(503, "Key storage unavailable.");
    const token = decryptSecret(
      secret,
      keyContext(context.owner, context.provider, context.key.id),
      context.key.sealed,
    );
    const batch = await pullMetrics(
      context.provider,
      context.target,
      token,
      context.previous,
      new Date(),
    );
    return (
      (await authorized(async (db, user) => {
        if (user.id !== context.owner || user.sid !== context.sid)
          return expired();
        if (
          !(
            await db.query(
              "select 1 from integration_setup.personal_keys where owner_id=$1 and id=$2 and revision=$3 for share",
              [user.id, context.key.id, keyRevision],
            )
          ).rowCount
        )
          return stale();
        return (await saveFeed(
          db,
          context.provider,
          batch.account,
          batch.readings,
          batch.through,
          context.key.id,
          keyRevision,
          context.expected,
        ))
          ? done()
          : stale();
      })) ?? expired()
    );
  } catch (e) {
    if (e instanceof SyncError)
      return reply(
        422,
        failures[e.code] + ". Previous readings were preserved.",
      );
    return reply(503, "Could not update your dashboard. Please try again.");
  }
}

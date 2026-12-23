import type { ClientBase } from "pg";
import { encryptionKey } from "./api-integrations";
import { personalServices } from "./key-services";
import type { PersonalKey, PersonalList } from "../personal-keys";

export async function installed(db: ClientBase) {
  return (
    await db.query(
      "select to_regclass('integration_setup.personal_keys') is not null as ready",
    )
  ).rows[0].ready as boolean;
}
export async function personalList(db: ClientBase): Promise<PersonalList> {
  const ready = await installed(db);
  const items = ready
    ? (
        await db.query<PersonalKey>(`select id,service,revision,issue,to_char(checked_at at time zone 'UTC', 'YYYY-MM-DD') as checked
 from integration_setup.personal_keys where owner_id=public.actor() order by service`)
      ).rows
    : [];
  return {
    available: ready && !!encryptionKey(),
    services: personalServices,
    items,
  };
}
export function keyContext(owner: string, service: string, id: string) {
  return Buffer.from(JSON.stringify(["personal-key-v1", owner, service, id]));
}

import { createHmac, timingSafeEqual } from "node:crypto";

// pg_net only carries a short-lived ticket and its signature, never a reusable key.
export function signedTicket(
  header: string | null,
  secret: string | undefined,
) {
  if (!secret || !/^[a-f0-9]{64}$/.test(secret) || !header) return null;
  const match =
    /^([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})\.([a-f0-9]{64})$/.exec(
      header,
    );
  if (!match) return null;
  const [, id, signature] = match;
  const expected = createHmac("sha256", secret)
    .update("intera-live:" + id)
    .digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex")) ? id : null;
}

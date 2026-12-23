import { encryptSecret, decryptSecret } from "../../encrypted-secret";
import { check, type Account } from "./model";

export type Binding = Account & { api_id: string };
export function liveKey() {
  const hex = process.env.LIVE_CREDENTIAL_KEY;
  return hex &&
    /^[a-f0-9]{64}$/i.test(hex) &&
    hex.toLowerCase() !== process.env.API_INTEGRATIONS_KEY?.toLowerCase()
    ? Buffer.from(hex, "hex")
    : null;
}
function context(source: Binding) {
  return Buffer.from(
    JSON.stringify([
      "intera_live",
      source.api_id,
      source.provider,
      source.account,
    ]),
  );
}
export function protect(source: Binding, token: string, key = liveKey()) {
  check(key && token && token.length <= 8192, "config");
  return encryptSecret(key, context(source), token);
}
export function reveal(source: Binding, bytes: Buffer, key = liveKey()) {
  check(key && bytes?.length > 28, "config");
  try {
    return decryptSecret(key, context(source), bytes);
  } catch {
    check(false, "config");
  }
}

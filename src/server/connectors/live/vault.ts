import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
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
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(context(source));
  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
}
export function reveal(source: Binding, bytes: Buffer, key = liveKey()) {
  check(key && bytes?.length > 28, "config");
  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      key,
      bytes.subarray(0, 12),
    );
    decipher.setAuthTag(bytes.subarray(12, 28));
    decipher.setAAD(context(source));
    return Buffer.concat([
      decipher.update(bytes.subarray(28)),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    check(false, "config");
  }
}

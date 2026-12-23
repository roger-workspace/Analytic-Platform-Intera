import { createCipheriv, randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import type { PoolClient } from "pg";
import {
  apiProviders,
  authNames,
  type ApiIntegration,
  type ApiProvider,
  type ApiAvailability,
} from "../api-integrations";
import { hosted } from "./config";

export function encryptionKey() {
  let hex = process.env.API_INTEGRATIONS_KEY;
  if (!hex && !hosted() && process.env.AUTH_URL === "http://127.0.0.1:55431") {
    try {
      hex = readFileSync(/* turbopackIgnore: true */ ".local/api.key", "utf8");
    } catch {
      return null;
    }
  }
  return hex && /^[a-f0-9]{64}$/i.test(hex) ? Buffer.from(hex, "hex") : null;
}

// v1 | 12-byte nonce | 16-byte authentication tag | ciphertext.
// Bind the secret to its immutable destination, even if rows are moved.
export function seal(key: Buffer, api: ApiIntegration, credential: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(
    Buffer.from(
      JSON.stringify([
        "demo",
        api.id,
        api.provider,
        api.target,
        api.auth,
        api.header,
      ]),
    ),
  );
  const encrypted = Buffer.concat([
    cipher.update(credential, "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([
    Buffer.from([1]),
    nonce,
    cipher.getAuthTag(),
    encrypted,
  ]);
}

export async function apiInstalled(c: PoolClient) {
  return (
    await c.query(
      "select to_regclass('integration_setup.apis') is not null and to_regclass('integration_setup.personal_keys') is not null as installed",
    )
  ).rows[0].installed as boolean;
}

export async function listApis(
  c: PoolClient,
): Promise<{ availability: ApiAvailability; items: ApiIntegration[] }> {
  if (!(await apiInstalled(c))) return { availability: "missing", items: [] };
  const items = (
    await c.query<ApiIntegration>(
      "select id,provider,name,target,auth,header from integration_setup.apis where org='demo' and integration_setup.owns_api(id) order by created_at desc",
    )
  ).rows;
  return { availability: encryptionKey() ? "ready" : "oauth-only", items };
}

function publicDomain(host: string) {
  return (
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(host) &&
    !/\.(local|internal|localhost|lan|home|localdomain)$/i.test(host)
  );
}

// These are configuration values only. Never fetch a submitted URL.
function validEndpoint(raw: string) {
  if (!/^https:\/\/[^/?#@\s\\]+(?:\/[^?#\s\\]*)?$/i.test(raw)) return false;
  const url = URL.parse(raw);
  return !!url && !url.port && publicDomain(url.hostname);
}

export function parseApi(data: FormData, id: string): ApiIntegration | string {
  const field = (name: string) => String(data.get(name) ?? "").trim();
  const provider = field("provider") as ApiProvider;
  const name = field("name").normalize("NFC").replace(/ +/g, " ");
  const target = field("target");
  if (!Object.hasOwn(apiProviders, provider)) return "Select a platform.";
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._()&-]{1,69}$/u.test(name))
    return "Enter a name of 2 to 70 characters without links or special characters.";
  if (target.length > 512) return "Shorten the URL to 512 characters.";
  if (provider === "custom" && !validEndpoint(target))
    return "Use a public HTTPS API URL without credentials, parameters or fragments.";
  if (
    provider === "search" &&
    !validEndpoint(target) &&
    !(target.startsWith("sc-domain:") && publicDomain(target.slice(10)))
  )
    return "Enter a property such as sc-domain:example.com or https://example.com/.";
  if (
    (provider === "brevo" || provider === "ga4") &&
    !/^\d{1,24}$/.test(target)
  )
    return "Enter the numeric account or property ID.";
  const auth =
    provider === "custom"
      ? (field("auth") as ApiIntegration["auth"])
      : provider === "brevo"
        ? "key"
        : "oauth";
  if (!Object.hasOwn(authNames, auth))
    return "Choose an authentication method.";
  const header =
    auth === "key"
      ? provider === "brevo"
        ? "api-key"
        : field("header")
      : null;
  if (
    header !== null &&
    (!/^[a-z][a-z0-9-]{0,62}$/i.test(header) ||
      /^(host|cookie|set-cookie|content-length|connection|transfer-encoding|proxy-.*|sec-.*)$/i.test(
        header,
      ))
  )
    return "Use a header name such as X-API-Key.";
  return { id, provider, name, target, auth, header };
}

import { createDecipheriv, randomBytes } from "node:crypto";
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  encryptionKey,
  listApis,
  parseApi,
  seal,
} from "../src/server/api-integrations";

const settings = {
  name: "Datos de ejemplo",
  provider: "custom",
  target: "https://api.example.com/v1",
  auth: "key",
  header: "X-API-Key",
};
function parse(fields: Record<string, string>) {
  const data = new FormData();
  for (const [k, v] of Object.entries({ ...settings, ...fields }))
    data.set(k, v);
  return parseApi(data, "test");
}

describe("Configuración de APIs", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("limita cada plataforma a su método y destino", () => {
    expect(parse({ provider: "ga4", target: "12345" })).toMatchObject({
      auth: "oauth",
      header: null,
    });
    expect(
      parse({ provider: "search", target: "sc-domain:example.com" }),
    ).toMatchObject({ auth: "oauth" });
    expect(
      parse({ provider: "brevo", target: "123", auth: "bearer" }),
    ).toMatchObject({ auth: "key", header: "api-key" });
    expect(parse({ auth: "bearer" })).toMatchObject({
      auth: "bearer",
      header: null,
    });
    const invalid: Record<string, string>[] = [
      { provider: "__proto__" },
      { provider: "ga4", target: "G-XYZ" },
      { provider: "brevo", target: "example.com" },
      { provider: "search", target: "sc-domain:invalid" },
      { auth: "basic" },
      { header: "Host" },
      { header: "X-Test\r\nAuthorization" },
    ];
    for (const fields of invalid) expect(parse(fields)).toBeTypeOf("string");
  });
  it.each([
    "http://example.com",
    "https://user:pass@example.com",
    "https://localhost",
    "https://127.0.0.1",
    "https://[::1]",
    "https://example.com?token=abc",
    "https://example.com/#test",
    "https://api.internal",
    "not-a-url",
  ])("rechaza %s", (target) => {
    expect(parse({ target })).toBeTypeOf("string");
  });
  it("cifra con un nonce distinto y vincula la credencial al destino", () => {
    const api = parse({});
    if (typeof api === "string") throw Error(api);
    const value = "ficticia-de-prueba";
    const key = randomBytes(32);
    const bytes = seal(key, api, value);
    expect(bytes.includes(value)).toBe(false);
    expect(bytes).not.toEqual(seal(key, api, value));
    const read = (target: string) => {
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        bytes.subarray(1, 13),
      );
      decipher.setAuthTag(bytes.subarray(13, 29));
      decipher.setAAD(
        Buffer.from(
          JSON.stringify([
            "demo",
            api.id,
            api.provider,
            target,
            api.auth,
            api.header,
          ]),
        ),
      );
      return Buffer.concat([
        decipher.update(bytes.subarray(29)),
        decipher.final(),
      ]).toString();
    };
    expect(read(api.target)).toBe(value);
    expect(() => read("https://other.example.com")).toThrow();
  });
  it("mantiene disponible la vista antigua si falta la migración", async () => {
    const query = vi
      .fn()
      .mockResolvedValueOnce({ rows: [{ installed: false }] });
    expect(
      await listApis({ query } as unknown as Parameters<typeof listApis>[0]),
    ).toEqual({ availability: "missing", items: [] });
    expect(query).toHaveBeenCalledTimes(1);
  });
  it("requiere una clave de cifrado independiente en línea", () => {
    vi.stubEnv("AUTH_URL", "https://example.supabase.co/auth/v1");
    vi.stubEnv("API_INTEGRATIONS_KEY", undefined);
    expect(encryptionKey()).toBeNull();
    vi.stubEnv("API_INTEGRATIONS_KEY", "invalid");
    expect(encryptionKey()).toBeNull();
    vi.stubEnv("API_INTEGRATIONS_KEY", randomBytes(32).toString("hex"));
    expect(encryptionKey()).toHaveLength(32);
  });
});

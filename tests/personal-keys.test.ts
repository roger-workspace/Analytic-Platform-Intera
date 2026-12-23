import { randomBytes, randomUUID } from "node:crypto";
import { describe, it, expect, vi, afterEach } from "vitest";
import { callService, personalServices } from "../src/server/key-services";
import { keyContext } from "../src/server/personal-keys";
import { encryptSecret, decryptSecret } from "../src/server/encrypted-secret";

const marker = randomUUID();
afterEach(() => vi.unstubAllGlobals());
describe("Personal key services", () => {
  it.each([
    ["brevo", { user_id: 42 }],
    ["webflow", { sites: [] }],
    ["search", { siteEntry: [{}] }],
    ["ga4", { accountSummaries: [{}] }],
    ["youtube", { kind: "youtube#channelListResponse", items: [] }],
    ["linkedin", { sub: marker }],
  ] as const)(
    "checks %s server-side and returns only a summary",
    async (id, data) => {
      const http = vi.fn(async (url: string, options: RequestInit) =>
        Response.json({ ...data, echo: marker, url, options }),
      );
      vi.stubGlobal("fetch", http);
      const result = await callService(id, marker, "check");
      expect(result.ok).toBe(true);
      expect(JSON.stringify(result).includes(marker)).toBe(false);
      const [url, options] = http.mock.calls[0];
      expect(url.startsWith("https://") && !url.includes(marker)).toBe(true);
      expect(options.cache).toBe("no-store");
      expect(options.redirect).toBe("error");
      const header = new Headers(options.headers);
      expect(
        id === "brevo"
          ? header.get("api-key") === marker
          : header.get("authorization") === "Bearer " + marker,
      ).toBe(true);
    },
  );
  it.each([
    [401, { message: "Key not found" }, "invalid"],
    [401, { error_description: "token expired" }, "expired"],
    [402, {}, "balance"],
    [400, { code: "not_enough_credits" }, "balance"],
    [429, {}, "limited"],
    [403, { error: { errors: [{ reason: "rateLimitExceeded" }] } }, "limited"],
    [403, {}, "permission"],
    [503, {}, "unavailable"],
    [200, { error: "invalid_token" }, "invalid"],
    [200, {}, "unavailable"],
  ] as const)("handles %i %j", async (status, body, issue) => {
    vi.stubGlobal("fetch", async () =>
      Response.json({ ...body, echo: marker }, { status }),
    );
    expect(await callService("brevo", marker, "check")).toEqual({
      ok: false,
      issue,
    });
  });
  it("refuses other destinations, bad credentials and mismatched accounts", async () => {
    const http = vi.fn(async () => Response.json({ user_id: 5 }));
    vi.stubGlobal("fetch", http);
    for (const id of ["http://localhost", "__proto__", "custom"])
      expect((await callService(id, marker, "check")).ok).toBe(false);
    expect((await callService("brevo", "a\nb", "usage")).ok).toBe(false);
    expect(http).not.toHaveBeenCalled();
    expect(await callService("brevo", marker, "check", "4")).toEqual({
      ok: false,
      issue: "permission",
    });
    expect(
      personalServices.every((s) => !("url" in s) && !("check" in s)),
    ).toBe(true);
  });
  it("never propagates provider errors or malformed responses", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockRejectedValueOnce(new Error(marker))
        .mockResolvedValueOnce(new Response(marker)),
    );
    for (let i = 0; i < 2; i++)
      expect(await callService("brevo", marker, "check")).toEqual({
        ok: false,
        issue: "unavailable",
      });
  });
});
it("binds ciphertext to owner, service and credential id", () => {
  const key = randomBytes(32);
  const ctx = keyContext("alice", "brevo", "id");
  const sealed = encryptSecret(key, ctx, marker);
  expect(sealed.includes(marker)).toBe(false);
  expect(decryptSecret(key, ctx, sealed) === marker).toBe(true);
  expect(sealed.equals(encryptSecret(key, ctx, marker))).toBe(false);
  for (const other of [
    keyContext("bob", "brevo", "id"),
    keyContext("alice", "ga4", "id"),
    keyContext("alice", "brevo", "other"),
  ])
    expect(() => decryptSecret(key, other, sealed)).toThrow();
  sealed[sealed.length - 1] ^= 1;
  expect(() => decryptSecret(key, ctx, sealed)).toThrow();
});

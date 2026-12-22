import { describe, it, expect, vi } from "vitest";
import { randomBytes } from "node:crypto";
import { protect, reveal } from "../src/server/connectors/live/vault";
import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import { googleConnector } from "../src/server/connectors/live/google";
import { brevoConnector } from "../src/server/connectors/live/brevo";
import { client } from "../src/server/connectors/live/http";
import {
  plan,
  validate,
  SyncError,
  type Point,
} from "../src/server/connectors/live/model";
import { due } from "../src/server/connectors/live/worker";
import { summarizeLive, selection } from "../src/server/connectors/live/report";
import { workbook, documentPDF } from "../src/server/connectors/live/export";
import { range } from "../src/server/periods";
const grant = {
  clientId: "test",
  clientSecret: "test",
  refreshToken: "fixture",
};
const token = { access_token: "test", expires_in: 3600 };
const start = "2026-03-04";
const one = { start, end: start };
const now = new Date("2026-03-12T10:00:00Z");
describe("adaptadores sin red", () => {
  it("renueva el acceso, pagina GA4 y distingue cero de ausencia", async () => {
    const days = range("2026-01-01", "2026-03-01");
    let renewals = 0,
      attempt = 0;
    const c = googleConnector("ga4", "123", grant, async (url, init) => {
      if (url.includes("oauth2.")) {
        renewals++;
        return token;
      }
      if (!attempt++) throw new SyncError("auth");
      const { offset, limit } = JSON.parse(String(init?.body));
      return {
        metadata: { timeZone: "Europe/Madrid" },
        rowCount: days.length,
        rows: days
          .slice(Number(offset), Number(offset) + Number(limit))
          .map((day) => ({
            dimensionValues: [{ value: day.replaceAll("-", "") }],
            metricValues: [{ value: "0" }],
          })),
      };
    });
    await c.verify();
    const window = { start: days[0], end: "2026-03-02" };
    const points = await c.extract(window);
    expect(renewals).toBe(2);
    expect(points).toHaveLength(60);
    expect(points[0].value).toBe(0);
    expect(validate("ga4", window, points)).toBe(1);
  });
  it("rechaza datos de una zona diferente", async () => {
    const c = googleConnector("ga4", "123", grant, async (url) =>
      url.includes("oauth2.") ? token : { metadata: { timeZone: "UTC" } },
    );
    await c.verify();
    await expect(c.extract(one)).rejects.toMatchObject({ code: "identity" });
  });
  it("verifica la propiedad y solo acepta datos finales de Search Console", async () => {
    const site = "sc-domain:example.invalid";
    const c = googleConnector("search", site, grant, async (url, init) => {
      if (url.includes("oauth2.")) return token;
      if (!init?.body)
        return { siteUrl: site, permissionLevel: "siteFullUser" };
      expect(url).toContain(encodeURIComponent(site));
      expect(JSON.parse(String(init.body))).toMatchObject({
        dataState: "final",
        dimensions: ["date"],
      });
      return { rows: [{ keys: [start], clicks: 0, impressions: 4 }] };
    });
    await c.verify();
    const points = await c.extract(one);
    expect(validate("search", one, points)).toBe(0);
    expect(() => validate("search", one, points.slice(1))).toThrow();
    expect(() => validate("search", one, [...points, ...points])).toThrow();
    expect(() => validate("ga4", one, points)).toThrow();
  });
  it("Brevo comprueba cuenta y solo conserva recuentos de campañas", async () => {
    const c = brevoConnector(
      "123",
      "fake",
      async (url) =>
        url.endsWith("/account")
          ? { user_id: 123 }
          : {
              count: 1,
              campaigns: [
                {
                  id: 44,
                  status: "sent",
                  subject: "never persist",
                  statistics: { globalStats: { sent: 21, delivered: 19 } },
                },
              ],
            },
      async () => {},
    );
    await c.verify();
    expect(await c.extract(one)).toEqual([
      { day: start, metric: "sent", value: 21 },
      { day: start, metric: "delivered", value: 19 },
    ]);
    await expect(
      brevoConnector("456", "fake", async () => ({ user_id: 123 })).verify(),
    ).rejects.toMatchObject({ code: "identity" });
  });
  it("acota reintentos, respeta cuotas y descarta errores privados", async () => {
    const send = vi.fn(
      async () =>
        new Response("private", {
          status: 429,
          headers: { "retry-after": "1" },
        }),
    );
    const wait = vi.fn(async () => {});
    await expect(
      client(send, wait)("https://example.invalid"),
    ).rejects.toMatchObject({ code: "quota" });
    expect(send).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenCalledWith(1000);
    const deny = vi.fn(async () => new Response("private", { status: 403 }));
    await expect(
      client(deny, wait)("https://example.invalid"),
    ).rejects.toMatchObject({ code: "permission" });
    expect(deny).toHaveBeenCalledTimes(1);
  });
  it("programa a las nueve de Madrid con horario de verano e invierno y recupera revisiones", () => {
    expect(due(new Date("2026-01-03T07:59:00Z"))).toBe(false);
    expect(due(new Date("2026-01-03T08:00:00Z"))).toBe(true);
    expect(due(new Date("2026-08-03T07:00:00Z"))).toBe(true);
    expect(plan("ga4", now, "2026-03-10")).toEqual({
      start,
      end: "2026-03-11",
    });
    expect(plan("search", now).end).toBe("2026-03-09");
  });
});
describe("cuadros e informes sin sustitución por la demo", () => {
  const p = selection(start, "week", now);
  const status = {
    provider: "search" as const,
    success: start,
    status: "error" as const,
    error: "auth" as const,
    through: start,
    latest: "2026-03-05",
    missing: null,
  };
  const data: Point[] = [
    { day: p.days[0], metric: "clicks", value: 10 },
    { day: p.days[0], metric: "impressions", value: 100 },
    { day: p.days[1], metric: "clicks", value: 9 },
    { day: p.days[1], metric: "impressions", value: 900 },
  ];
  const source = summarizeLive(p, status, data, "2026-03-06");
  it("sin cobertura no publica un cambio porcentual ni alerta", () => {
    expect(source.readings[2].current.value).toBeCloseTo(1.9);
    expect(source.readings[0].current.daily[2]).toBeNull();
    expect(source.readings[0].delta).toBe("N/A");
    expect(source.readings[0].alert).toBe(false);
    expect(source.stale).toBe(true);
    expect(
      summarizeLive(p, status, [], start).readings.every(
        (m) => m.current.value === null,
      ),
    ).toBe(true);
  });
  it("avisa de una caída solo entre intervalos completos", () => {
    const values = [...p.prior, ...p.days].map((day) => ({
      day,
      metric: "sessions" as const,
      value: day < p.start ? 100 : 80,
    }));
    const good = {
      ...status,
      provider: "ga4" as const,
      status: "ok" as const,
      error: null,
    };
    expect(summarizeLive(p, good, values, start).readings[0].alert).toBe(true);
  });
  it("genera ambos formatos a partir de las mismas cifras", async () => {
    const r = {
      period: p,
      dates: "marzo",
      before: "febrero",
      sources: [source],
    };
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await workbook(r));
    expect(book.worksheets[0].getCell("B5").value).toBe(19);
    expect(book.worksheets[0].getCell("B7").value).toBeCloseTo(1.9);
    const pdf = await PDFDocument.load(await documentPDF(r));
    expect(pdf.getPageCount()).toBe(1);
  });
});

it("el consentimiento OAuth es de un solo uso, vinculado a la sesión y sin secretos en la URL", async () => {
  const { prepareGoogleConsent } =
    await import("../src/server/connectors/live/consent");
  const store = vi.fn(async () => {});
  const app = {
    clientId: "test",
    clientSecret: "private-sample",
    redirectUri: "https://example.invalid/callback",
  };
  const flow = prepareGoogleConsent(
    "ga4",
    app,
    "session-id",
    async () => ({
      scope: "https://www.googleapis.com/auth/analytics.readonly",
      refresh_token: "fixture",
    }),
    store,
  );
  expect(flow.url).not.toContain(app.clientSecret);
  expect(flow.url).not.toContain("session-id");
  const params = new URL(flow.url).searchParams;
  expect(params.get("code_challenge_method")).toBe("S256");
  const response = new URLSearchParams({
    code: "x",
    state: params.get("state")!,
  });
  await expect(flow.complete("other", response)).rejects.toMatchObject({
    code: "auth",
  });
  await expect(
    flow.complete("session-id", new URLSearchParams("state=invalid")),
  ).rejects.toMatchObject({ code: "auth" });
  expect(store).not.toHaveBeenCalled();
  await flow.complete("session-id", response);
  await expect(flow.complete("session-id", response)).rejects.toMatchObject({
    code: "auth",
  });
  expect(store).toHaveBeenCalledTimes(1);
});

it("binds grants to their API, account and provider", () => {
  const source = { api_id: "test", provider: "ga4", account: "123" } as const;
  const key = randomBytes(32);
  const saved = protect(source, "sample", key);
  expect(reveal(source, saved, key)).toBe("sample");
  expect(() => reveal({ ...source, account: "456" }, saved, key)).toThrow();
  expect(() => reveal({ ...source, provider: "brevo" }, saved, key)).toThrow();
  expect(() => reveal({ ...source, api_id: "other" }, saved, key)).toThrow();
  saved[saved.length - 1] ^= 1;
  expect(() => reveal(source, saved, key)).toThrow();
});

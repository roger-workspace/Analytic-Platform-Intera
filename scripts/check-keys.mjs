import { checkProperties } from "./check-ga4-ui.mjs";
// Run after a local build with the local demo running. No production hooks or provider credentials.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { chromium, expect } from "@playwright/test";
import next from "next";

const [first, second, other, invalid, expired, empty, limited] = Array.from(
  { length: 7 },
  () => randomUUID(),
);
const secrets = [first, second, other, invalid, expired, empty, limited];
const good = new Map([
  [first, 7],
  [second, 15],
  [other, 22],
]);
const failures = new Map([
  [expired, [401, "expired"]],
  [empty, [402, "billing"]],
  [limited, [429, "limit"]],
]);
const host = "127.0.0.1";
const listen = async (server) => {
  server.listen(0, host);
  await once(server, "listening");
  return "http://" + host + ":" + server.address().port;
};
let requests = 0;
const siteUrl = "sc-domain:example.invalid";
const provider = createServer(async (req, res) => {
  requests++;
  const key = req.headers["api-key"];
  res.setHeader("Content-Type", "application/json");
  if (req.url.startsWith("/webmasters/v3/sites")) {
    if (req.headers.authorization !== "Bearer " + other)
      return res.writeHead(401).end();
    const site = { siteUrl, permissionLevel: "siteOwner" };
    if (req.url.endsWith("/sites"))
      return res.end(JSON.stringify({ siteEntry: [site] }));
    if (req.url.endsWith(encodeURIComponent(siteUrl)))
      return res.end(JSON.stringify(site));
    if (req.url.endsWith("/searchAnalytics/query")) {
      let body = "";
      for await (const chunk of req) body += chunk;
      const { startDate, endDate, startRow, rowLimit } = JSON.parse(body);
      const rows = [];
      for (
        let day = Date.parse(startDate);
        day <= Date.parse(endDate);
        day += 86400000
      )
        rows.push({
          keys: [new Date(day).toISOString().slice(0, 10)],
          clicks: 20,
          impressions: 1000,
        });
      return res.end(
        JSON.stringify({ rows: rows.slice(startRow, startRow + rowLimit) }),
      );
    }
    return res.writeHead(404).end();
  }
  if (!good.has(key) || failures.has(key)) {
    const [status, message] = failures.get(key) ?? [401, "invalid key"];
    res.writeHead(status).end(JSON.stringify({ message, echo: key }));
  } else if (req.url === "/v3/account") {
    res.end(JSON.stringify({ user_id: good.get(key), echo: key }));
  } else if (req.url === "/v3/emailCampaigns?status=sent&limit=1") {
    res.end(JSON.stringify({ count: good.get(key), campaigns: [], echo: key }));
  } else res.writeHead(404).end();
});
const local = await listen(provider);
const nativeFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input.url ?? input);
  if (
    url.origin === "https://api.brevo.com" ||
    url.origin === "https://www.googleapis.com"
  )
    return nativeFetch(local + url.pathname + url.search, init);
  if (url.hostname !== host) throw Error("Non-local request blocked");
  return nativeFetch(input, init);
};
const server = createServer();
const baseURL = await listen(server);
const app = next({ dev: false, hostname: host, port: server.address().port });
let browser;
const checks = [];
const api = "/api/personal-keys";
const button = (page, name) =>
  page.locator(".personalKeys").getByRole("button", { name, exact: true });
const row = (p) =>
  p.locator(".personalKeys .keyRow").filter({ hasText: "Brevo" });
const assertSafe = (body) =>
  assert(!secrets.some((s) => body.includes(s)), "Credential exposed");
try {
  await app.prepare();
  assert.equal(
    process.env.AUTH_URL === "http://127.0.0.1:55431" &&
      process.env.DATABASE_URL?.endsWith("@127.0.0.1:55432/postgres"),
    true,
  );
  server.on("request", app.getRequestHandler());
  browser = await chromium.launch({ channel: "chrome" });
  async function login(role, width) {
    const page = await browser.newPage({
      baseURL,
      viewport: { width, height: 900 },
    });
    page.setDefaultTimeout(7500);
    page.on("response", (response) => {
      if (
        response.url().endsWith(api) ||
        response.url().endsWith("/api/dashboard") ||
        response.url().includes("view=integrations")
      )
        checks.push(response.text().catch(() => ""));
    });
    page.on("request", (request) =>
      assert.equal(new URL(request.url()).origin, baseURL),
    );
    await page.goto("/");
    const [user, pass] = readFileSync(".local/access.txt", "utf8")
      .split("\n")
      .find((line) => line.startsWith(role + "@"))
      .split(" ");
    await page.locator("#email").fill(user);
    await page.locator("#password").fill(pass);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator("h1")).toHaveText("Overview", { timeout: 12000 });
    await page.goto("/?view=integrations");
    await expect(page.locator(".personalKeys")).toBeVisible();
    await expect(row(page)).toHaveCount(0);
    return page;
  }
  async function submit(page, credential, label = "Test and connect") {
    await page.locator("#personal-key").fill(credential);
    await button(page, label).click();
  }
  async function add(page, credential, negative = false) {
    await button(page, "Add API key").click();
    await page.selectOption("#personal-service", "brevo");
    if (negative) {
      for (const [key, text] of [
        [invalid, "Invalid key"],
        [expired, "expired"],
        [empty, "insufficient credit"],
        [limited, "Request limit"],
      ]) {
        await submit(page, key);
        await expect(page.locator("dialog[open] [role=alert]")).toContainText(
          text,
        );
        await expect(page.locator("#personal-key")).toHaveValue("");
        await expect(row(page)).toHaveCount(0);
      }
    }
    await submit(page, credential);
    await expect(row(page)).toContainText("Connected");
    await expect(button(page, "Test connection")).toBeEnabled();
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.reload();
    await expect(row(page)).toContainText("Connected");
    assertSafe(await page.content());
  }
  async function fetchSummary(page, number) {
    await button(page, "Fetch summary").click();
    await expect(page.locator("#key-result")).toHaveText(
      "Sent campaigns: " + number,
    );
  }
  async function post(p, payload, status, origin = baseURL) {
    const res = await p.request.post(api, {
      headers: { origin },
      data: payload,
    });
    assertSafe(await res.text());
    assert.equal(res.status(), status);
  }
  const reader = await login("reader", 390);
  await button(reader, "Add API key").click();
  await reader.selectOption("#personal-service", "webflow");
  await reader.locator("#personal-key").fill(invalid);
  await reader.selectOption("#personal-service", "brevo");
  await expect(reader.locator("#personal-key")).toHaveValue("");
  await button(reader, "Cancel").click();
  await add(reader, first, true);
  const test = reader.waitForRequest(
    (r) => r.url().endsWith(api) && r.postDataJSON().action === "test",
  );
  await button(reader, "Test connection").click();
  const saved = (await test).postDataJSON();
  assertSafe(JSON.stringify(saved));
  await expect(reader.locator("#key-result")).toHaveText("Account verified.");
  await fetchSummary(reader, 7);
  const admin = await login("admin", 1280);
  await add(admin, other);
  await fetchSummary(admin, 22);
  const anonymous = await browser.newPage({ baseURL });
  const before = requests;
  await post(anonymous, saved, 401);
  await post(
    anonymous,
    { action: "create", service: "brevo", credential: invalid },
    401,
  );
  await post(
    reader,
    { action: "create", service: "custom", credential: invalid },
    400,
  );
  await post(reader, { ...saved, credential: first }, 400);
  await post(reader, saved, 403, "https://other.invalid");
  await post(reader, { ...saved, owner_id: randomUUID() }, 400);
  for (const action of ["test", "use", "replace", "delete"]) {
    await post(
      admin,
      {
        ...saved,
        action,
        ...(action === "replace" ? { credential: other } : {}),
      },
      404,
    );
  }
  assert.equal(requests, before);
  await button(reader, "Replace key").click();
  await submit(reader, invalid, "Test and replace");
  await expect(reader.locator("dialog[open] [role=alert]")).toContainText(
    "Invalid key",
  );
  await button(reader, "Cancel").click();
  await fetchSummary(reader, 7);
  failures.set(first, [401, "expired"]);
  await button(reader, "Test connection").click();
  await expect(row(reader)).toContainText("expired");
  await button(reader, "Replace key").click();
  await submit(reader, second, "Test and replace");
  await expect(row(reader)).toContainText("Connected");
  await fetchSummary(reader, 15);
  await post(reader, saved, 404);
  for (const p of [reader, admin]) {
    await fetchSummary(p, p === reader ? 15 : 22);
    await button(p, "Remove key").click();
    await button(p, "Confirm removal").click();
    await expect(row(p)).toHaveCount(0);
    await p.reload();
    await expect(row(p)).toHaveCount(0);
  }
  async function verifyExports() {
    for (const [extension, prefix] of [
      ["pdf", "%PDF"],
      ["xlsx", "PK"],
    ]) {
      const url = await admin
        .locator('form[action$="' + extension + '"]')
        .getAttribute("action");
      const response = await admin.request.post(url, {
        headers: { origin: baseURL },
      });
      assert.equal(response.status(), 200);
      assert.equal(
        (await response.body()).subarray(0, prefix.length).toString(),
        prefix,
      );
      assert.equal(
        (
          await reader.request.post(url, { headers: { origin: baseURL } })
        ).status(),
        403,
      );
    }
  }
  const card = (name) => admin.locator(".feedCard").filter({ hasText: name });
  const search = card("Search Console");
  const social = card("YouTube");
  const savedSearch = admin
    .locator(".personalKeys .keyRow")
    .filter({ hasText: "Search Console" });
  await expect(savedSearch).toHaveCount(0);
  await expect(social.getByText("Import CSV")).toBeVisible();
  await button(admin, "Add API key").click();
  await admin.selectOption("#personal-service", "search");
  await submit(admin, other);
  await expect(savedSearch).toContainText("Connected");
  try {
    await search.locator("input[name=account]").fill(siteUrl);
    const connected = admin.waitForRequest((r) =>
      r.url().endsWith("/api/dashboard"),
    );
    await search.getByText("Connect to dashboard").click();
    const request = (await connected).postDataJSON();
    assertSafe(JSON.stringify(request));
    await expect(search).toContainText("Data through");
    for (const [client, status] of [
      [anonymous, 401],
      [reader, 409],
      [admin, 409],
    ]) {
      const response = await client.request.post("/api/dashboard", {
        headers: { origin: baseURL },
        data: request,
      });
      assert.equal(response.status(), status);
    }
    await search.getByText("Refresh now").click();
    await expect(search.getByText("Refresh now")).toBeEnabled();
    await admin.goto("/");
    await expect(admin.locator(".overviewBrief")).toContainText(
      "little change",
    );
    await expect(admin.locator(".kpi").first()).toContainText("600");
    await expect(admin.locator("body")).not.toContainText(/demo/i);
    await expect(admin.locator("a[title=YouTube]")).toHaveCount(0);
    await admin.locator(".overviewBrief a[href*='section=goals']").click();
    const target = String(1100 + Math.floor(Math.random() * 100));
    const savedGoal = admin.locator(".insItem").filter({ hasText: target });
    await expect(savedGoal).toHaveCount(0);
    await admin
      .getByRole("combobox", { name: "Metric", exact: true })
      .selectOption("clicks");
    await admin.getByLabel("Target", { exact: true }).fill(target);
    await admin.getByRole("button", { name: "Add goal" }).click();
    await expect(savedGoal).toBeVisible();
    try {
      await admin.goto("/");
      await expect(admin.locator(".kpiGoal")).toContainText(
        Math.floor(60000 / Number(target)) + "% of goal",
      );
      await admin.screenshot({
        path: "test-results/overview-personal.png",
        fullPage: true,
      });
      await admin.locator(".overviewBrief a[href*='section=alerts']").click();
      await expect(
        admin.getByRole("heading", { name: "Automatic alerts" }),
      ).toBeVisible();
    } finally {
      await admin.goto("/?view=insights&section=goals");
      await savedGoal.getByText("Remove").click();
      await expect(savedGoal).toHaveCount(0);
    }
    await reader.goto("/");
    await expect(reader.locator(".connectEmpty")).toContainText(
      "Connect your first source",
    );
    await reader.screenshot({
      path: "test-results/overview-empty.png",
      fullPage: true,
    });
    await admin.goto("/?view=reports");
    await verifyExports();
    const tomorrow = new Date(Date.now() + 86400000);
    tomorrow.setUTCHours(13, 0, 0, 0);
    await admin.clock.setFixedTime(tomorrow);
    const auto = admin.waitForResponse(
      (r) =>
        r.url().endsWith("/api/dashboard") &&
        r.request().postDataJSON().action === "refresh",
    );
    await admin.goto("/");
    assert.equal((await auto).status(), 200);
  } finally {
    await admin.goto("/?view=integrations");
    await savedSearch.getByText("Remove key").click();
    await button(admin, "Confirm removal").click();
    await expect(savedSearch).toHaveCount(0);
  }
  await expect(search).toContainText("Not linked");
  await admin.screenshot({
    path: "test-results/personal-sources.png",
    fullPage: true,
  });
  await social.locator("input").setInputFiles({
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("date,metric,value\n2026-03-01,views,123"),
  });
  await social.getByText("Import CSV").click();
  await expect(social).toContainText("Data through");
  try {
    await admin.goto("/");
    await expect(admin.locator("a[title=YouTube]")).toBeVisible();
    await expect(admin.locator(".detailCount")).toContainText("123");
    await admin.goto("/?view=reports");
    await verifyExports();
    await reader.reload();
    await expect(reader.locator("a[title=YouTube]")).toHaveCount(0);
  } finally {
    await admin.goto("/?view=integrations");
    await social.getByText("Remove source").click();
    await social.getByText("Confirm removal").click();
    await expect(social.getByText("Import CSV")).toBeVisible();
  }
  console.log(
    "Dashboard connection, refresh, isolation, exports and CSV passed.",
  );
  await checkProperties(admin, reader, baseURL);
  for (const body of await Promise.all(checks)) assertSafe(body);
  console.log(
    "Personal key lifecycle, isolation, redaction and provider errors passed.",
  );
} catch (error) {
  process.exitCode = 1;
  const message = String(error.stack);
  assertSafe(message);
  console.error(message.slice(0, 1000));
} finally {
  await browser?.close();
  server.close();
  provider.close();
  await globalThis.interaPool?.end();
  await app.close();
}

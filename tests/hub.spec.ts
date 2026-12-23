import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
async function login(page: Page, role: string) {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Sign in");
  await expect(page.locator(".loginGlow")).toBeVisible();
  await page.locator(".loginBox").evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished));
  });
  await page.screenshot({ path: "test-results/" + role + "-login.png" });
  const line = readFileSync(".local/access.txt", "utf8")
    .split("\n")
    .find((x) => x.startsWith(role + "@"))!;
  const [email, password] = line.split(" ");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator("h1")).toHaveText("Overview", { timeout: 15000 });
  await page.locator(".tables").evaluate(async (el) => {
    await Promise.all(el.getAnimations().map((a) => a.finished));
  });
  await page.screenshot({
    path: "test-results/" + role + ".png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
test("panel", async ({ page }) => {
  await login(page, "admin");
  const scan = await new AxeBuilder({ page }).analyze();
  expect(scan.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
});
test("lectura móvil", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "reader");
  for (const path of ["connections", "generate", "integrations"]) {
    const res = await page.request.post("/api/" + path, {
      form: { source: "GA4", enabled: "false", period: "month-2026-11-01" },
      headers: { Origin: "http://127.0.0.1:3000" },
    });
    expect(res.status()).toBe(403);
  }
});

import ExcelJS from "exceljs";
test("comparación, PDF, Excel y revocación de sesión", async ({
  page,
  context,
}) => {
  await login(page, "reader");
  await page.getByRole("button", { name: /1 Nov to/ }).click();
  await page.getByRole("button", { name: "Week" }).click();
  await page.locator("#period").selectOption("week-2026-11-09");
  await page.getByText("Apply").click();
  await expect(page.getByText(/Compared with 2 Nov/)).toBeVisible();
  await page.getByRole("button", { name: "Show daily table" }).click();
  await expect(page.locator(".trend tbody tr")).toHaveCount(7);
  const values = await page.locator(".kpi strong").allTextContents();
  expect(values).toHaveLength(4);
  await page.getByRole("button", { name: "Export" }).click();
  const link = page.getByText("Download PDF");
  await expect(link).toBeVisible();
  const url = (await link.getAttribute("href"))!;
  for (const name of ["PDF", "Excel"]) {
    const pending = page.waitForEvent("download");
    await page.getByText("Download " + name).click();
    const download = await pending;
    const file = await download.path();
    if (name === "Excel") {
      const book = new ExcelJS.Workbook();
      await book.xlsx.readFile(file);
      const tab = book.worksheets[0];
      expect(tab.getCell("B1").value).toBe("Demo data");
      expect(tab.views[0].showGridLines).toBe(true);
      values.forEach((v, i) =>
        expect(Number(tab.getCell("D" + (3 + i)).value)).toBeCloseTo(
          Number(v.replaceAll(",", "").replace(" %", "")),
          2,
        ),
      );
    } else {
      const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
      const doc = await getDocument({
        data: new Uint8Array(readFileSync(file)),
        useSystemFonts: true,
      }).promise;
      const content = await (await doc.getPage(1)).getTextContent();
      const txt = content.items.map((i) => ("str" in i ? i.str : "")).join(" ");
      expect(txt).toContain("Demo data");
      values.forEach((v) => expect(txt).toContain(v));
    }
  }
  expect(
    (await page.request.get(url.replace("format=pdf", "format=xlsx"))).status(),
  ).toBe(403);
  await page.keyboard.press("Escape");
  const saved = await context.cookies();
  await page.getByLabel("Sign out").click();
  await expect(page.locator("h1")).toHaveText("Sign in");
  expect((await page.request.get(url)).status()).toBe(401);
  await context.addCookies(saved);
  expect((await page.request.get(url)).status()).toBe(401);
});
test("generación y periodo parcial", async ({ page }) => {
  await login(page, "admin");
  await page.getByRole("link", { name: "Reports" }).click();
  await page.getByRole("button", { name: /1 Nov to/ }).click();
  await page.getByRole("button", { name: "Month", exact: true }).click();
  await page.locator("#period").selectOption("range-2026-12-01-2026-12-20");
  await page.getByText("Apply").click();
  await expect(page.locator(".dataNote")).toContainText("provisional");
  await expect(page.locator(".warning")).toHaveCount(0);
  await expect(page.locator(".dateTrigger")).toHaveText("1 Dec to 20 Dec 2026");
  await page.getByText("Generate report").click();
  await expect(page.getByText("Report generated.")).toBeVisible();
});
import { AuthClient } from "@supabase/auth-js";
import { adminToken, authUrl, secret } from "../scripts/local";
import { statSync } from "node:fs";
test("recuperación en el buzón local con usuario temporal", async ({
  page,
}) => {
  const { admin } = new AuthClient({
    url: authUrl,
    headers: { Authorization: "Bearer " + adminToken() },
    autoRefreshToken: false,
    persistSession: false,
  });
  const email = "reset-" + secret().slice(0, 8) + "@intera.test";
  const {
    data: { user },
  } = await admin.createUser({
    email,
    password: secret(),
    email_confirm: true,
  });
  if (!user) throw Error("Falta el usuario temporal");
  try {
    await page.goto("/acceso?mode=recover");
    await page.locator("#email").fill(email);
    const start = Date.now();
    await page.getByText("Request code").click();
    await expect(page.locator("h1")).toHaveText("New password");
    const path = ".local/recovery.txt";
    await expect
      .poll(() => statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0, {
        timeout: 8000,
      })
      .toBeGreaterThan(start);
    await page.locator("#code").fill(readFileSync(path, "utf8").trim());
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(secret());
    await page.getByText("Save password").click();
    await expect(page.getByText("Password updated.")).toBeVisible();
  } finally {
    await admin.deleteUser(user.id);
  }
});
test("tema, logotipo y permisos de lectura", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/acceso");
  const bg = () =>
    page.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor);
  const dark = await bg();
  expect(dark).toBe("rgb(11, 16, 32)");
  await expect(
    page.getByRole("img", { name: "INTERA", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "Light mode" }).click();
  await page.reload();
  expect(await bg()).toBe("rgb(245, 247, 251)");
  await login(page, "reader");
  expect(await bg()).toBe("rgb(245, 247, 251)");
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "Dark mode" }).click();
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  expect(await bg()).toBe(dark);
  await page.screenshot({
    path: "test-results/dark.png",
    fullPage: true,
    animations: "disabled",
  });
  const scan = await new AxeBuilder({ page }).analyze();
  expect(scan.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
  await page.getByText("Integrations", { exact: true }).click();
  await expect(page.getByText("Add integration", { exact: true })).toHaveCount(
    0,
  );
  for (const action of ["create", "import", "delete"]) {
    const response = await page.request.post("/api/manual", {
      headers: { Origin: "http://127.0.0.1:3000" },
      form: { action, provider: "LinkedIn", name: "Demo", csv: "" },
    });
    expect(response.status()).toBe(403);
  }
  await page.getByRole("button", { name: "Appearance" }).click();
  await page.getByRole("button", { name: "Use system theme" }).click();
  expect(await bg()).toBe("rgb(245, 247, 251)");
});
test("alta manual, CSV y eliminación en móvil", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await login(page, "admin");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("link", { name: "Integrations" }).click();
  const name = "Prueba " + secret().slice(0, 6);
  const modal = page.locator("dialog[open]");
  await page.getByRole("button", { name: "Add integration" }).click();
  await expect(modal.getByText("Before you start")).toBeVisible();
  await page.screenshot({ path: "test-results/guide.png" });
  await modal.getByText("Continue").click();
  await modal.getByLabel("Platform").selectOption("LinkedIn");
  await modal.getByLabel("Integration name").fill(name);
  await modal.getByText("Save integration").click();
  const item = page.locator(".manualItem").filter({ hasText: name });
  await expect(item.getByText("Awaiting data", { exact: false })).toBeVisible();
  const duplicate = await page.request.post("/api/manual", {
    headers: { Origin: "http://127.0.0.1:3000" },
    form: { action: "create", provider: "LinkedIn", name, csv: "" },
  });
  expect(duplicate.status()).toBe(409);
  await item.getByRole("button", { name: /Import CSV/ }).click();
  const upload = (value: string) =>
    modal.locator("input[type=file]").setInputFiles({
      name: "datos.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("fecha,metrica,valor\n2026-12-01,clics," + value),
    });
  await upload("-1");
  await expect(modal.getByRole("alert")).toContainText("Row 2");
  await upload("123");
  await expect(modal.getByText("123")).toBeVisible();
  await modal.getByText("Save data").click();
  await expect(item.getByText(/1 row/)).toBeVisible();
  await expect(page.getByText("Data updated.", { exact: true })).toBeVisible();
  await page.reload();
  await item.getByText("View data").click();
  await expect(item.getByText("123")).toBeVisible();
  await page.screenshot({
    path: "test-results/integrations.png",
    animations: "disabled",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.locator('.navLinks a[title="LinkedIn"]')).toHaveCount(1);
  await page.goto("/?view=linkedin&period=month-2026-12-01");
  await expect(
    page.locator(".csvPanel").filter({ hasText: name }),
  ).toContainText("123");
  await page.getByText("Manage integrations").click();
  await item.getByText("Delete", { exact: true }).click();
  await modal.getByText("Confirm deletion").click();
  await expect(item).toHaveCount(0);
  await expect(page.getByText("Integration deleted.")).toBeVisible();
});
test("navegación adaptable, movimiento reducido y logotipos", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 2390, height: 1250 });
  await login(page, "admin");
  const navigation = page.getByRole("navigation", { name: "Main" });
  for (const name of [
    "Overview",
    "Channels",
    "Reports",
    "Google Analytics",
    "Search Console",
    "Brevo",
    "Integrations",
    "Administration",
  ]) {
    await expect(
      navigation.getByRole("link", { name, exact: true }),
    ).toBeVisible();
  }
  await expect(page.locator(".kpi").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  await page.getByRole("link", { name: "Integrations" }).click();
  await expect(page.locator(".sourceCard img")).toHaveCount(3);
  await page.waitForFunction(() =>
    Array.from(
      document.querySelectorAll<HTMLImageElement>(".sourceCard img"),
    ).every((img) => img.naturalWidth > 0),
  );
  await page.screenshot({ path: "test-results/sources.png" });
  await page.setViewportSize({ width: 360, height: 740 });
  const menu = page.getByRole("button", { name: "Menu" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Overview" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 820 });
  await expect(menu).toBeHidden();
  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByLabel("Trend metric").selectOption("2");
  await page.locator(".plot").hover();
  await expect(page.locator(".tooltip")).toContainText("%");
  await page.screenshot({ path: "test-results/trend.png" });
});

test("pie legal, barra lateral, resumen y detalle por canal", async ({
  page,
}) => {
  const checkFooter = async () => {
    const links = page.getByRole("contentinfo").getByRole("link");
    await expect(links).toHaveCount(3);
    for (const [i, slug] of [
      "legal-notice",
      "privacy-policy",
      "cookies-policy",
    ].entries()) {
      await expect(links.nth(i)).toHaveAttribute(
        "href",
        "https://www.intera-group.com/legal/" + slug,
      );
      await expect(links.nth(i)).toHaveAttribute("target", "_blank");
    }
  };
  await page.goto("/acceso?mode=recover");
  await checkFooter();
  await login(page, "admin");
  await checkFooter();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Collapse sidebar").click();
  await expect(page.locator(".navLinks")).toHaveCSS("width", "62px");
  await expect(page.getByRole("link", { name: "Channels" })).toBeVisible();
  await button("Expand sidebar").click();
  await expect(page.locator(".sourceHealth")).toBeVisible();

  await expect(page.locator(".overview .kpi")).toHaveCount(4);
  await expect(page.locator(".overviewBrief")).toContainText(
    "Sessions grew 9.6%, but email deliveries fell 10.7%",
  );
  await expect(
    page.locator(".kpi").filter({ hasText: "Organic CTR" }).locator(".neutral"),
  ).toBeVisible();
  await expect(page.locator(".plot rect")).toHaveCount(0);
  await expect(page.locator(".channelRing .ring")).toBeVisible();
  await expect(page.locator(".tables .breakdown")).toHaveCount(2);
  await expect(page.locator(".tabStrip")).toHaveCount(0);
  for (const width of [959, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    await page.screenshot({
      path: "test-results/overview-" + width + ".png",
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.setViewportSize({ width: 1440, height: 950 });
  await page.getByRole("link", { name: "Channels" }).click();
  await expect(page.locator("h1")).toHaveText("Channels");
  await expect(page.locator(".plot rect")).toHaveCount(30);
  await expect(page.locator(".detailCard")).toHaveCount(5);
  await expect(page.locator(".detailCard").first()).toContainText(
    "Organic search",
  );
  await page.screenshot({
    path: "test-results/channels.png",
    fullPage: true,
    animations: "disabled",
  });
  await button("Show detailed table").click();
  await expect(page.locator(".breakdown tbody tr")).toHaveCount(5);
  await button("Show detailed charts").click();
  await button("Show lines").click();
  await expect(page.locator(".plot rect")).toHaveCount(0);
  await button("Show bars").click();
  await expect(page.locator(".plot rect")).toHaveCount(30);
  await page.getByLabel("Trend metric").selectOption("2");
  await expect(page.locator(".metricTitle")).toContainText("Organic CTR");
  await expect(page.locator(".indicators")).toContainText("Sessions");
  await button("Email campaigns").click();
  await expect(page.locator(".detailCard")).toHaveCount(3);
  await page.locator(".detailData summary").first().click();
  await expect(page.locator(".detailData[open] tbody tr")).toHaveCount(30);
  await button("Show detailed table").click();
  await expect(page.locator(".breakdown tbody tr")).toHaveCount(3);
  await button("Landing pages").click();
  await expect(page.locator(".breakdown tbody tr")).toHaveCount(5);
  await button("Show detailed charts").click();
  for (const width of [959, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 820 });
    await page.screenshot({
      path: "test-results/view-" + width + ".png",
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("fondo de acceso animado, pausa y movimiento reducido", async ({
  page,
}) => {
  await page.emulateMedia({
    reducedMotion: "no-preference",
    colorScheme: "light",
  });
  await page.setViewportSize({ width: 1540, height: 960 });
  await page.goto("/acceso");
  const glow = page.locator(".loginGlow");
  const position = () =>
    glow.evaluate((el) => getComputedStyle(el, "::after").transform);
  const initial = await position();
  await expect.poll(position).not.toBe(initial);
  await page.getByRole("button", { name: "Pause animation" }).click();
  const playback = () =>
    glow.evaluate((el) =>
      el.getAnimations({ subtree: true }).map((a) => a.playState),
    );
  await expect.poll(playback).toEqual(["paused", "paused"]);
  await page.screenshot({
    path: "test-results/login-light.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Resume animation" }).click();
  await expect.poll(playback).toEqual(["running", "running"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(playback).toEqual([]);
  await expect(
    page.getByRole("button", { name: "Pause animation" }),
  ).toBeHidden();
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.locator("#password")).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide password" }).click();
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: width === 1440 ? 950 : 844 });
    await page.emulateMedia({
      reducedMotion: "reduce",
      colorScheme: width === 390 ? "light" : "dark",
    });
    await page.screenshot({
      path: "test-results/login-" + width + ".png",
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const scan = await new AxeBuilder({ page }).analyze();
    expect(scan.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
  }
});

test("alta de API, sustitución y borrado sin sincronizar", async ({ page }) => {
  await login(page, "admin");
  await page.getByRole("link", { name: "Integrations" }).click();
  const name = "API de prueba " + secret().slice(0, 8);
  const target = "https://api.example.com/v1";
  const credential = "test-" + secret();
  const modal = page.getByRole("dialog");
  const item = page.locator(".apiItem").filter({ hasText: name });
  const demo = page.locator(".sourceList");
  const previous = await demo.innerText();
  const external: string[] = [];
  await page.route("https://api.example.com/**", (route) => {
    external.push(route.request().url());
    return route.abort();
  });
  await page.getByRole("button", { name: "Add integration" }).click();
  await modal.getByText("API", { exact: true }).click();
  await modal.getByText("Continue").click();
  const provider = modal.getByLabel("Platform");
  await provider.selectOption("brevo");
  await expect(modal.getByLabel("Brevo account ID")).toBeVisible();
  const key = modal.getByLabel("API key", { exact: true });
  await key.fill("ficticia");
  await provider.selectOption("ga4");
  await expect(key).toHaveCount(0);
  await expect(modal.getByText(/OAuth 2.0 requires/)).toBeVisible();
  await provider.selectOption("custom");
  await modal.getByLabel("Authentication").selectOption("bearer");
  await expect(modal.getByLabel("Bearer token", { exact: true })).toHaveValue(
    "",
  );
  await expect(modal.getByLabel("API key header")).toHaveCount(0);
  await modal.getByLabel("Authentication").selectOption("key");
  await expect(key).toHaveValue("");
  await expect(key).toHaveAttribute("type", "password");
  await modal.getByLabel("Integration name").fill(name);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(modal).toBeVisible();
  expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await page.screenshot({
    path: "test-results/api-form.png",
    animations: "disabled",
  });
  const url = modal.getByLabel("API URL");
  await url.fill(target + "?key=example");
  await key.fill(credential);
  await modal.getByText("Save API").click();
  await expect(modal.getByRole("alert")).toContainText("HTTPS");
  await url.fill(target);
  await modal.getByText("Save API").click();
  await expect(item).toContainText("Unverified");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.locator("h1")).toHaveText(name);
  await expect(page.locator(".platformEmpty")).toContainText(
    "API configuration saved",
  );
  await page.getByText("Manage integrations").click();
  await page.reload();
  await expect(item).toContainText(target);
  expect((await page.content()).includes(credential)).toBe(false);
  await item.getByRole("button", { name: /Replace credential/ }).click();
  await expect(key).toHaveValue("");
  await key.fill("ficticia-nueva");
  await modal.getByText("Save credential").click();
  await expect(page.getByText("Credential updated.")).toBeVisible();
  await item.getByText("Delete", { exact: true }).click();
  await modal.getByText("Confirm deletion").click();
  await expect(item).toHaveCount(0);
  await expect(page.locator("nav a").filter({ hasText: name })).toHaveCount(0);
  await page.getByRole("button", { name: "Add integration" }).click();
  await modal.getByText("API", { exact: true }).click();
  await modal.getByText("Continue").click();
  await provider.selectOption("ga4");
  await modal.getByLabel("Integration name").fill(name);
  await modal.getByLabel("GA4 property ID").fill("123456");
  await modal.getByText("Save API").click();
  await expect(item).toContainText("Pending authorization");
  await expect(
    item.getByRole("button", { name: /Replace credential/ }),
  ).toHaveCount(0);
  await item.getByText("Delete", { exact: true }).click();
  await modal.getByText("Confirm deletion").click();
  await expect(item).toHaveCount(0);
  expect(await demo.innerText()).toBe(previous);
  expect(external).toEqual([]);
});

test("calendar ranges, source navigation and demo boundaries", async ({
  page,
}) => {
  await login(page, "admin");
  const calendar = page.locator("#datePicker");
  const trigger = page.locator(".dateTrigger");
  await trigger.click();
  await expect(calendar).toBeVisible();
  await page.screenshot({ path: "test-results/date-picker.png" });
  const scan = await new AxeBuilder({ page }).include("#datePicker").analyze();
  expect(scan.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
  await calendar.getByText("15 days", { exact: true }).click();
  await expect(
    calendar.locator('[data-day="2026-12-21"] button'),
  ).toBeDisabled();
  await calendar.getByText("Apply").click();
  await expect(trigger).toHaveText("6 Dec to 20 Dec 2026");
  await expect(page.locator(".warning")).toHaveCount(0);
  await page.getByRole("link", { name: "Google Analytics" }).click();
  await expect(page.locator("h1")).toHaveText("Google Analytics");
  await expect(trigger).toHaveText("6 Dec to 20 Dec 2026");
  await expect(page.locator(".trend h2")).toHaveText("Sessions");
  await expect(page.locator(".dataNote")).toHaveCount(0);
  await page.getByRole("link", { name: "Search Console" }).click();
  await expect(page.locator(".dataNote")).toContainText("provisional");
  await expect(page.locator(".kpi")).toHaveCount(2);
  await expect(page.locator(".navLinks [aria-current=page]")).toHaveText(
    "Search Console",
  );
  await expect(page.locator(".navLinks")).toBeVisible();
  await page.screenshot({ path: "test-results/search-platform.png" });
  await page.getByRole("link", { name: "Brevo" }).click();
  await expect(page.locator(".trend h2")).toHaveText("Delivered emails");
  await expect(page.locator(".breakdown")).toContainText("Email campaigns");
  await expect(page.getByRole("link", { name: "YouTube" })).toHaveCount(0);
  await page.getByRole("link", { name: "Overview" }).click();
  await page.setViewportSize({ width: 320, height: 740 });
  await trigger.click();
  await page.screenshot({ path: "test-results/date-mobile.png" });
  expect(
    await calendar.evaluate((el) => el.scrollWidth <= el.clientWidth),
  ).toBe(true);
  await calendar.locator('[data-day="2026-12-02"] button').click();
  await expect(calendar.getByText("Apply")).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await calendar.getByText("Apply").click();
  await expect(trigger).toHaveText("2 Dec to 3 Dec 2026");
  await trigger.click();
  await calendar.getByText("365 days", { exact: true }).click();
  await calendar.getByText("Apply").click();
  await expect(trigger).toContainText("21 Dec 2025 to 20 Dec 2026");
  await expect(page.locator(".warning")).toContainText("2026-09-10");
  await expect(page.locator(".warning")).not.toContainText("2025");
  await expect(page.locator(".heading")).toContainText(
    "Previous period outside demo history",
  );
});

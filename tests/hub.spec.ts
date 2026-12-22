import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
async function login(page: Page, role: string) {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("Iniciar sesión");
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
  await page.getByRole("button", { name: "Iniciar sesión" }).click();
  await expect(page.locator("h1")).toHaveText("Resumen", { timeout: 15000 });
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
  await page.getByRole("button", { name: /1 nov al/ }).click();
  await page.getByRole("button", { name: "Semana" }).click();
  await page.locator("#period").selectOption("week-2026-11-09");
  await page.getByText("Aplicar").click();
  await expect(page.getByText(/Comparado con el 2 nov/)).toBeVisible();
  await page.getByRole("button", { name: "Ver tabla diaria" }).click();
  await expect(page.locator(".trend tbody tr")).toHaveCount(7);
  const values = await page.locator(".kpi strong").allTextContents();
  expect(values).toHaveLength(4);
  await page.getByRole("button", { name: "Exportar" }).click();
  const link = page.getByText("Descargar PDF");
  await expect(link).toBeVisible();
  const url = (await link.getAttribute("href"))!;
  for (const name of ["PDF", "Excel"]) {
    const pending = page.waitForEvent("download");
    await page.getByText("Descargar " + name).click();
    const download = await pending;
    const file = await download.path();
    if (name === "Excel") {
      const book = new ExcelJS.Workbook();
      await book.xlsx.readFile(file);
      const tab = book.worksheets[0];
      expect(tab.getCell("B1").value).toBe("Datos de demostración");
      expect(tab.views[0].showGridLines).toBe(true);
      values.forEach((v, i) =>
        expect(Number(tab.getCell("D" + (3 + i)).value)).toBeCloseTo(
          Number(v.replaceAll(".", "").replace(",", ".").replace(" %", "")),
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
      expect(txt).toContain("Datos de demostración");
      values.forEach((v) => expect(txt).toContain(v));
    }
  }
  expect(
    (await page.request.get(url.replace("format=pdf", "format=xlsx"))).status(),
  ).toBe(403);
  await page.keyboard.press("Escape");
  const saved = await context.cookies();
  await page.getByLabel("Cerrar sesión").click();
  await expect(page.locator("h1")).toHaveText("Iniciar sesión");
  expect((await page.request.get(url)).status()).toBe(401);
  await context.addCookies(saved);
  expect((await page.request.get(url)).status()).toBe(401);
});
test("generación y periodo parcial", async ({ page }) => {
  await login(page, "admin");
  await page.getByRole("link", { name: "Informes" }).click();
  await page.getByRole("button", { name: /1 nov al/ }).click();
  await page.getByRole("button", { name: "Mes", exact: true }).click();
  await page.locator("#period").selectOption("month-2026-12-01");
  await page.getByText("Aplicar").click();
  await expect(page.locator(".warning")).toContainText("provisional");
  await page.getByText("Generar informe").click();
  await expect(page.getByText("Informe generado.")).toBeVisible();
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
    await page.getByText("Solicitar código").click();
    await expect(page.locator("h1")).toHaveText("Nueva contraseña");
    const path = ".local/recovery.txt";
    await expect
      .poll(() => statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0, {
        timeout: 8000,
      })
      .toBeGreaterThan(start);
    await page.locator("#code").fill(readFileSync(path, "utf8").trim());
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(secret());
    await page.getByText("Guardar contraseña").click();
    await expect(page.getByText("Contraseña actualizada.")).toBeVisible();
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
  await page.getByRole("button", { name: "Apariencia" }).click();
  await page.getByRole("button", { name: "Modo claro" }).click();
  await page.reload();
  expect(await bg()).toBe("rgb(245, 247, 251)");
  await login(page, "reader");
  expect(await bg()).toBe("rgb(245, 247, 251)");
  await page.getByRole("button", { name: "Apariencia" }).click();
  await page.getByRole("button", { name: "Modo oscuro" }).click();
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
  await page.getByText("Integraciones", { exact: true }).click();
  await expect(
    page.getByText("Añadir integración", { exact: true }),
  ).toHaveCount(0);
  for (const action of ["create", "import", "delete"]) {
    const response = await page.request.post("/api/manual", {
      headers: { Origin: "http://127.0.0.1:3000" },
      form: { action, provider: "LinkedIn", name: "Demo", csv: "" },
    });
    expect(response.status()).toBe(403);
  }
  await page.getByRole("button", { name: "Apariencia" }).click();
  await page.getByRole("button", { name: "Usar tema del sistema" }).click();
  expect(await bg()).toBe("rgb(245, 247, 251)");
});
test("alta manual, CSV y eliminación en móvil", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "dark" });
  await login(page, "admin");
  await page.getByRole("button", { name: "Menú" }).click();
  await page.getByRole("link", { name: "Integraciones" }).click();
  const name = "Prueba " + secret().slice(0, 6);
  const modal = page.locator("dialog[open]");
  await page.getByRole("button", { name: "Añadir integración" }).click();
  await expect(modal.getByText("Antes de empezar")).toBeVisible();
  await page.screenshot({ path: "test-results/guide.png" });
  await modal.getByText("Continuar").click();
  await modal.getByLabel("Plataforma").selectOption("LinkedIn");
  await modal.getByLabel("Nombre de la integración").fill(name);
  await modal.getByText("Guardar integración").click();
  const item = page.locator(".manualItem").filter({ hasText: name });
  await expect(
    item.getByText("Pendiente de datos", { exact: false }),
  ).toBeVisible();
  const duplicate = await page.request.post("/api/manual", {
    headers: { Origin: "http://127.0.0.1:3000" },
    form: { action: "create", provider: "LinkedIn", name, csv: "" },
  });
  expect(duplicate.status()).toBe(409);
  await item.getByRole("button", { name: /Importar CSV/ }).click();
  const upload = (value: string) =>
    modal.locator("input[type=file]").setInputFiles({
      name: "datos.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("fecha,metrica,valor\n2026-12-01,clics," + value),
    });
  await upload("-1");
  await expect(modal.getByRole("alert")).toContainText("Fila 2");
  await upload("123");
  await expect(modal.getByText("123")).toBeVisible();
  await modal.getByText("Guardar datos").click();
  await expect(item.getByText(/1 fila/)).toBeVisible();
  await expect(
    page.getByText("Datos actualizados.", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await item.getByText("Ver datos").click();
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
  await item.getByText("Eliminar", { exact: true }).click();
  await modal.getByText("Confirmar eliminación").click();
  await expect(item).toHaveCount(0);
  await expect(page.getByText("Integración eliminada.")).toBeVisible();
});
test("navegación adaptable, movimiento reducido y logotipos", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 2390, height: 1250 });
  await login(page, "admin");
  await expect(page.getByRole("navigation").getByRole("link")).toHaveCount(5);
  await expect(page.locator(".kpi").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  await page.getByRole("link", { name: "Integraciones" }).click();
  await expect(page.locator(".sourceCard img")).toHaveCount(3);
  await page.waitForFunction(() =>
    Array.from(
      document.querySelectorAll<HTMLImageElement>(".sourceCard img"),
    ).every((img) => img.naturalWidth > 0),
  );
  await page.screenshot({ path: "test-results/sources.png" });
  await page.setViewportSize({ width: 360, height: 740 });
  const menu = page.getByRole("button", { name: "Menú" });
  await menu.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "Resumen" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 820 });
  await expect(menu).toBeHidden();
  await page.getByRole("link", { name: "Resumen" }).click();
  await page.getByLabel("Indicador de tendencia").selectOption("2");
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
  await button("Contraer barra lateral").click();
  await expect(page.locator(".navLinks")).toHaveCSS("width", "62px");
  await expect(page.getByRole("link", { name: "Canales" })).toBeVisible();
  await button("Expandir barra lateral").click();
  await expect(page.locator(".sourceHealth")).toBeVisible();

  await expect(page.locator(".overview .kpi")).toHaveCount(4);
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
  await page.getByRole("link", { name: "Canales" }).click();
  await expect(page.locator("h1")).toHaveText("Canales");
  await expect(page.locator(".plot rect")).toHaveCount(30);
  await expect(page.locator(".detailCard")).toHaveCount(5);
  await expect(page.locator(".detailCard").first()).toContainText(
    "Búsqueda orgánica",
  );
  await page.screenshot({
    path: "test-results/channels.png",
    fullPage: true,
    animations: "disabled",
  });
  await button("Ver tabla de detalle").click();
  await expect(page.locator(".breakdown tbody tr")).toHaveCount(5);
  await button("Ver gráficos de detalle").click();
  await button("Ver líneas").click();
  await expect(page.locator(".plot rect")).toHaveCount(0);
  await button("Ver barras").click();
  await expect(page.locator(".plot rect")).toHaveCount(30);
  await page.getByLabel("Indicador de tendencia").selectOption("2");
  await expect(page.locator(".metricTitle")).toContainText("CTR orgánico");
  await expect(page.locator(".indicators")).toContainText("Sesiones");
  await button("Campañas de email").click();
  await expect(page.locator(".detailCard")).toHaveCount(3);
  await page.locator(".detailData summary").first().click();
  await expect(page.locator(".detailData[open] tbody tr")).toHaveCount(30);
  await button("Ver tabla de detalle").click();
  await expect(page.locator(".breakdown tbody tr")).toHaveCount(3);
  await button("Páginas de entrada").click();
  await expect(page.locator(".breakdown tbody tr")).toHaveCount(5);
  await button("Ver gráficos de detalle").click();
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
  await page.getByRole("button", { name: "Pausar animación" }).click();
  const playback = () =>
    glow.evaluate((el) =>
      el.getAnimations({ subtree: true }).map((a) => a.playState),
    );
  await expect.poll(playback).toEqual(["paused", "paused"]);
  await page.screenshot({
    path: "test-results/login-light.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Reanudar animación" }).click();
  await expect.poll(playback).toEqual(["running", "running"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(playback).toEqual([]);
  await expect(
    page.getByRole("button", { name: "Pausar animación" }),
  ).toBeHidden();
  await page.getByRole("button", { name: "Mostrar contraseña" }).click();
  await expect(page.locator("#password")).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Ocultar contraseña" }).click();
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
  await page.getByRole("link", { name: "Integraciones" }).click();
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
  await page.getByRole("button", { name: "Añadir integración" }).click();
  await modal.getByText("API", { exact: true }).click();
  await modal.getByText("Continuar").click();
  const provider = modal.getByLabel("Plataforma");
  await provider.selectOption("brevo");
  await expect(modal.getByLabel("ID de cuenta de Brevo")).toBeVisible();
  const key = modal.getByLabel("Clave API", { exact: true });
  await key.fill("ficticia");
  await provider.selectOption("ga4");
  await expect(key).toHaveCount(0);
  await expect(modal.getByText(/OAuth 2.0 requiere/)).toBeVisible();
  await provider.selectOption("custom");
  await modal.getByLabel("Autenticación").selectOption("bearer");
  await expect(modal.getByLabel("Token Bearer", { exact: true })).toHaveValue(
    "",
  );
  await expect(modal.getByLabel("Cabecera de la clave")).toHaveCount(0);
  await modal.getByLabel("Autenticación").selectOption("key");
  await expect(key).toHaveValue("");
  await expect(key).toHaveAttribute("type", "password");
  await modal.getByLabel("Nombre de la integración").fill(name);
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
  const url = modal.getByLabel("URL de la API");
  await url.fill(target + "?key=example");
  await key.fill(credential);
  await modal.getByText("Guardar API").click();
  await expect(modal.getByRole("alert")).toContainText("HTTPS");
  await url.fill(target);
  await modal.getByText("Guardar API").click();
  await expect(item).toContainText("Sin verificar");
  await page.reload();
  await expect(item).toContainText(target);
  expect((await page.content()).includes(credential)).toBe(false);
  await item.getByRole("button", { name: /Cambiar credencial/ }).click();
  await expect(key).toHaveValue("");
  await key.fill("ficticia-nueva");
  await modal.getByText("Guardar credencial").click();
  await expect(page.getByText("Credencial actualizada.")).toBeVisible();
  await item.getByText("Eliminar", { exact: true }).click();
  await modal.getByText("Confirmar eliminación").click();
  await expect(item).toHaveCount(0);
  await page.getByRole("button", { name: "Añadir integración" }).click();
  await modal.getByText("API", { exact: true }).click();
  await modal.getByText("Continuar").click();
  await provider.selectOption("ga4");
  await modal.getByLabel("Nombre de la integración").fill(name);
  await modal.getByLabel("ID de propiedad de GA4").fill("123456");
  await modal.getByText("Guardar API").click();
  await expect(item).toContainText("Autorización pendiente");
  await expect(
    item.getByRole("button", { name: /Cambiar credencial/ }),
  ).toHaveCount(0);
  await item.getByText("Eliminar", { exact: true }).click();
  await modal.getByText("Confirmar eliminación").click();
  await expect(item).toHaveCount(0);
  expect(await demo.innerText()).toBe(previous);
  expect(external).toEqual([]);
});

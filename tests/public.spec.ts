import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("public links leave the dashboard behind sign-in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/acceso/);
  await expect(
    page.getByRole("contentinfo").getByRole("link", { name: /Privacy policy/ }),
  ).toHaveAttribute("href", "/privacy");
  await page.getByRole("link", { name: "About INTERA Marketing Hub" }).click();
  await expect(page).toHaveURL(/\/about$/);
  await page.getByRole("link", { name: "How we use Google data" }).click();
  await expect(page).toHaveURL(/\/privacy#google$/);
  await expect(page.locator("#google")).toBeInViewport();
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("public pages work without JavaScript or a session", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  for (const path of ["/about", "/privacy"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    expect(response?.headers()["set-cookie"]).toBeUndefined();
    await expect(page).toHaveURL(new URL(path, baseURL!).href);
    await expect(page.locator("main h1")).toHaveCount(1);
    await expect(page.locator("footer a[href='/privacy']")).toBeVisible();
    await expect(
      page.locator("main a[href='/privacy'],main a[href='/about']"),
    ).toBeVisible();
    await expect(page.locator("form, .workspace")).toHaveCount(0);
  }
  await expect(page.locator("#deletion a[href^='mailto:']")).toBeVisible();
  await expect(
    page.locator("a[href='https://myaccount.google.com/connections']"),
  ).toBeVisible();
  await page.close();
});

for (const colorScheme of ["light", "dark"] as const) {
  test("public pages are accessible in " + colorScheme, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    for (const path of ["/about", "/privacy"]) {
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);
      for (const width of [1440, 320]) {
        await page.setViewportSize({ width, height: 900 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBeLessThanOrEqual(width);
        const scan = await new AxeBuilder({ page }).analyze();
        expect(scan.violations.map((v) => [v.id, v.nodes[0].target])).toEqual(
          [],
        );
      }
    }
  });
}

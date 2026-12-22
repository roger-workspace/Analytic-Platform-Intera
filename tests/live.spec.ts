import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";

for (const role of ["reader", "admin"]) {
  test("acceso aislado a integraciones · " + role, async ({ page }) => {
    const external: string[] = [];
    await page.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === "127.0.0.1") return route.continue();
      external.push(url.hostname);
      return route.abort();
    });
    await page.goto("/integraciones");
    await expect(page.locator("h1")).toHaveText("Sign in");
    const [email, password] = readFileSync(".local/access.txt", "utf8")
      .split("\n")
      .find((x) => x.startsWith(role + "@"))!
      .split(" ");
    await page.locator("#email").fill(email);
    await page.locator("#password").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.locator("h1")).toHaveText("Overview");
    await page.goto("/integraciones");
    expect(
      (
        await page.request.post("/api/live", {
          headers: { Origin: "http://127.0.0.1:3000" },
        })
      ).status(),
    ).toBe(403);
    expect((await page.request.get("/api/live/callback")).status()).toBe(403);
    const exported = await page.request.post(
      "/integraciones/exportar?format=pdf",
      { headers: { Origin: "http://127.0.0.1:3000" } },
    );
    if (role === "reader") {
      await expect(page.locator("h1")).toHaveText("Overview");
      expect(exported.status()).toBe(403);
    } else {
      await expect(page.getByText("No live data yet")).toBeVisible();
      await expect(page.getByText("No authorized connection")).toHaveCount(3);
      await expect(page.locator(".liveBars")).toHaveCount(0);
      expect(exported.status()).toBe(404);
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 900 });
        await page.screenshot({
          path: "test-results/live-" + width + ".png",
          fullPage: true,
        });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true);
        const scan = await new AxeBuilder({ page }).analyze();
        expect(scan.violations.map((v) => [v.id, v.nodes[0].target])).toEqual(
          [],
        );
      }
      await page.getByRole("link", { name: "Back to demo" }).click();
      await expect(page.getByText("Demo sources")).toBeVisible();
    }
    expect(external).toEqual([]);
  });
}

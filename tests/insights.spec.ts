import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
async function open(page: Page, role = "admin") {
  await page.goto("/");
  const [email, pass] = readFileSync(".local/access.txt", "utf8")
    .split("\n")
    .find((x) => x.startsWith(role + "@"))!
    .split(" ");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(pass);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: "Insights", exact: true }).click();
  await expect(page.locator("h1")).toHaveText("Insights");
}
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
test("filters, coverage, dates and conversion stages", async ({ page }) => {
  await open(page);
  await page.screenshot({ path: "test-results/insights.png", fullPage: true });
  const source = page.getByRole("combobox", { name: "Source", exact: true });
  const segment = page.getByRole("combobox", { name: "Segment", exact: true });
  await source.selectOption("GA4");
  await segment.selectOption("Channel · Organic search");
  await page
    .getByRole("combobox", { name: "Day type", exact: true })
    .selectOption("Weekdays");
  await expect(page.locator(".insTiles button")).toHaveCount(1);
  await expect(page.locator(".insFields small")).toHaveText("21 of 30 days");
  await button(page, "Funnels").click();
  await expect(page.getByText("No matching funnel")).toBeVisible();
  await button(page, "Reset filters").click();
  await expect(page.locator(".insStage")).toHaveCount(2);
  await expect(page.locator(".insBig")).toHaveText(/%/);
  await page.locator(".dateTrigger").click();
  await button(page, "7 days").click();
  await button(page, "Apply").click();
  await expect(page.locator(".insFields small")).toHaveText("7 of 7 days");
  await expect(page.locator(".insStage")).toHaveCount(2);
  await page.setViewportSize({ width: 375, height: 840 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.screenshot({
    path: "test-results/funnel-mobile.png",
    fullPage: true,
  });
  for (const name of [
    "Funnels",
    "Performance",
    "Goals",
    "Alerts",
    "Report builder",
  ]) {
    await page.locator(".insTabs button").filter({ hasText: name }).click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const scan = await new AxeBuilder({ page }).include(".insights").analyze();
    expect(scan.violations.map((v) => [v.id, v.nodes[0].target])).toEqual([]);
  }
});
test("goals, triggers, saved custom report and isolated live view", async ({
  page,
}) => {
  await open(page);
  const goal = String(Math.floor(10000000 + Math.random() * 1e6));
  const title = "Insights " + randomUUID().slice(0, 8);
  await button(page, "Goals").click();
  await page.getByLabel("Target", { exact: true }).fill(goal);
  await button(page, "Add goal").click();
  const saved = page.locator(".insItem").filter({ hasText: goal });
  await expect(saved).toBeVisible();
  await saved.getByText("Edit").click();
  await page.getByLabel("Target", { exact: true }).fill(goal + "1");
  await button(page, "Update goal").click();
  await page
    .locator(".insItem")
    .filter({ hasText: goal + "1" })
    .waitFor();
  await page.reload();
  await button(page, "Goals").click();
  await expect(saved).toContainText(goal + "1");
  await saved.getByText("Remove").click();
  await expect(saved).toHaveCount(0);
  await page.locator(".insTabs button").filter({ hasText: "Alerts" }).click();
  await page
    .getByRole("combobox", { name: "Trigger", exact: true })
    .selectOption("Below");
  await page.getByLabel("Threshold", { exact: true }).fill(goal);
  await button(page, "Add alert").click();
  await expect(saved).toContainText("Triggered");
  await saved.getByText("Remove").click();
  await expect(saved).toHaveCount(0);
  await button(page, "Report builder").click();
  await page
    .getByRole("combobox", { name: "Source", exact: true })
    .selectOption("Search Console");
  await page.getByLabel("Report title").fill(title);
  await page.getByLabel("Impressions", { exact: true }).uncheck();
  await page.getByLabel("Daily breakdown", { exact: true }).first().check();
  await button(page, "Save template").click();
  await expect(button(page, "Update template")).toBeVisible();
  await page.screenshot({ path: "test-results/builder.png", fullPage: true });
  await page.reload();
  await button(page, "Report builder").click();
  await page
    .getByRole("combobox", { name: "Saved templates", exact: true })
    .selectOption({ label: title });
  await expect(page.locator(".insDaily tbody tr")).toHaveCount(30);
  await expect(page.locator(".insPreview")).not.toContainText("Impressions");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".insEditor")).toBeHidden();
  await expect(page.locator(".insPreview")).toBeVisible();
  await expect(page.locator(".insDaily")).toHaveCSS("max-height", "none");
  await page.emulateMedia({ media: "screen" });
  const download = page.waitForEvent("download");
  await button(page, "Export CSV").click();
  const csv = readFileSync(await (await download).path(), "utf8");
  expect(csv).toContain(title);
  expect(csv).toContain("2026-11-30");
  expect(csv).not.toContain("Impressions");
  await button(page, "Remove template").click();
  await expect(button(page, "Remove template")).toHaveCount(0);
  await page.goto("/integraciones?view=insights");
  await expect(page.locator("h1")).toHaveText("Live insights");
  await expect(page.getByText("No matching data")).toBeVisible();
  await page.getByLabel("From", { exact: true }).fill("2025-01-03");
  await page.getByLabel("To", { exact: true }).fill("2025-01-16");
  await button(page, "Apply").click();
  await expect(page.locator(".insFields small")).toHaveText("14 of 14 days");
  await button(page, "Report builder").click();
  await expect(page.locator(".insPreview")).not.toContainText(title);
  await expect(button(page, "Export CSV")).toBeDisabled();
});
test("reader permissions and invalid requests", async ({ page }) => {
  await open(page, "reader");
  await expect(button(page, "Report builder")).toHaveCount(0);
  const body = {
    mode: "demo",
    settings: { templates: [], rules: [] },
    revision: null,
  };
  for (const origin of ["http://127.0.0.1:3000", "https://example.invalid"]) {
    expect(
      (
        await page.request.post("/api/insights", {
          headers: { origin },
          data: body,
        })
      ).status(),
    ).toBe(403);
  }
  await page.goto("/integraciones?view=insights");
  await expect(page.locator("h1")).toHaveText("Overview");
});

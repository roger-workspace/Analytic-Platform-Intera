import { randomInt, randomBytes } from "node:crypto";
import { expect } from "@playwright/test";
import pg from "pg";
import ExcelJS from "exceljs";
import { settings, host } from "./local.ts";

// Run only from check-keys against the loopback database. No provider traffic.
export async function checkProperties(admin, reader, baseURL) {
  const db = new pg.Client({
    connectionString: "postgres://postgres:" + settings().db + "@" + host,
  });
  const ids = [
    String(randomInt(1000000000, 1900000000)),
    String(randomInt(2000000000, 2900000000)),
  ];
  const labels = ["one.invalid", "two.invalid"];
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  const days = Array.from({ length: 90 }, (_, i) =>
    new Date(date.valueOf() - (90 - i) * 86400000).toISOString().slice(0, 10),
  );
  await db.connect();
  const created = [];
  try {
    for (const [i, id] of ids.entries()) {
      await db.query(
        "insert into integration_setup.ga4_catalog(property,domain,priority) values ($1,$2,$3)",
        [id, labels[i], i],
      );
      created.push(id);
      const readings = days.map((day) => ({
        day,
        metric: "sessions",
        value: (i + 1) * 10,
      }));
      await db.query(
        "insert into integration_setup.ga4_connections(owner_id,property,readings,through,sealed,next_at) select id,$1,$2,$3,$4,now()+interval '1 day' from auth.users where email=$5",
        [
          id,
          JSON.stringify(readings),
          days.at(-1),
          randomBytes(42),
          "admin@intera.test",
        ],
      );
    }
    await admin.goto("/");
    await expect(admin.locator(".kpi")).toContainText("300");
    await admin.locator(".gaPicker").getByText(labels[1]).click();
    await expect(admin.locator(".kpi")).toContainText("600");
    await admin.locator(".dateTrigger").click();
    await admin
      .locator("#datePicker")
      .getByText("7 days", { exact: true })
      .click();
    await admin
      .locator("#datePicker")
      .getByText("Apply", { exact: true })
      .click();
    await expect(admin.locator(".kpi")).toContainText("140");
    await admin.locator("a[title=Reports]").click();
    await expect(admin.locator(".gaPicker [aria-current]")).toHaveText(
      labels[1],
    );
    const url = await admin
      .locator('form[action$="xlsx"]')
      .getAttribute("action");
    const response = await admin.request.post(url, {
      headers: { origin: baseURL },
    });
    expect(response.status()).toBe(200);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await response.body());
    expect(book.worksheets[0].getCell("D1").value).toBe(labels[1]);
    expect(book.worksheets[0].getCell("B5").value).toBe(140);
    const other = await admin.request.post(url.replace(ids[1], "123"), {
      headers: { origin: baseURL },
    });
    expect(other.status()).toBe(403);
    await admin.locator("a[title='Google Analytics']").click();
    await expect(admin.locator(".gaPicker [aria-current]")).toHaveText(
      labels[1],
    );
    await admin.locator(".gaPicker").getByText(labels[0]).click();
    await expect(admin.locator(".gaPicker [aria-current]")).toHaveText(
      labels[0],
    );
    await reader.goto("/?view=ga4&property=" + ids[1]);
    await expect(reader.locator(".gaPicker")).toHaveCount(0);
    await expect(reader.locator(".gaSettings")).not.toContainText(
      "Data through",
    );
    console.log(
      "GA4 property selection, calendar, separate exports and ownership passed.",
    );
  } finally {
    await db.query(
      "delete from integration_setup.ga4_connections where property=any($1)",
      [created],
    );
    await db.query(
      "delete from integration_setup.ga4_catalog where property=any($1)",
      [created],
    );
    await db.end();
  }
}

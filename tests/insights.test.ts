import { insightRange } from "../src/server/connectors/live/report";
import { it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import {
  analyze,
  defaults,
  funnels,
  evaluate,
  reportCSV,
  type Dataset,
} from "../src/insights";
import { demoDataset, validSettings } from "../src/server/insights";
import { defaultPeriod, selectedPeriod } from "../src/server/periods";
import { summarizeWithDaily, displaySummary } from "../src/server/metrics";
import { sources, extract } from "../src/server/connectors/demo";

const sample: Dataset = {
  mode: "live",
  days: ["2026-03-06", "2026-03-07"],
  prior: ["2026-02-27", "2026-02-28"],
  segments: [],
  totals: {
    clicks: { current: [1, 0], prior: [1, 1] },
    impressions: { current: [10, 90], prior: [10, 90] },
    sent: { current: [100, 100], prior: [90, 90] },
    delivered: { current: [75, 85], prior: [90, 90] },
  },
};
it("weights CTR and matches funnel stages within a source and day filter", () => {
  const a = analyze(sample, defaults);
  expect(funnels(a).map((f) => f.current)).toEqual([1, 80]);
  const r = a.rows.find((r) => r.key === "ctr")!;
  expect(r.now.value).toBe(1);
  expect(r.delta).toBe("-1 pp");
  expect(evaluate(r, "Drop by %", 50)).toBe(true);
  expect(evaluate(r, "Target", 1)).toBe(true);
  expect(evaluate(r, "Above", 1)).toBe(false);
  expect(evaluate(r, "Below", 1)).toBe(false);
  expect(
    funnels(
      analyze(sample, {
        ...defaults,
        source: "Search Console",
        days: "Weekdays",
      }),
    )[0].current,
  ).toBe(10);
  expect(
    funnels(
      analyze(sample, { ...defaults, source: "Brevo", days: "Weekends" }),
    )[0].current,
  ).toBe(85);
  expect(analyze(sample, { ...defaults, segment: "Unknown" }).rows).toEqual([]);
});
it("suppresses incomplete or invalid rates and stale alerts", () => {
  const d = structuredClone(sample);
  d.totals.impressions!.current = [10, null];
  d.totals.sent!.current = [1, 1];
  d.totals.delivered!.note = "Sync overdue";
  const a = analyze(d, defaults);
  expect(funnels(a).map((f) => f.current)).toEqual([null, null]);
  for (const r of a.rows.filter((r) => r.note)) {
    expect(evaluate(r, "Target", 1)).toBeNull();
    expect(evaluate(r, "Drop by %", 5)).toBeNull();
  }
  d.totals.impressions!.current = [0, 0];
  expect(funnels(analyze(d, defaults))[0].current).toBeNull();
  d.totals.clicks!.prior = [0, 0];
  expect(
    evaluate(
      analyze(d, defaults).rows.find((r) => r.key === "clicks")!,
      "Rise by %",
      1,
    ),
  ).toBeNull();
});
it("matches demo segment totals for both periods, respects disabled sources and provisional results", () => {
  const rows = sources.flatMap(extract);
  const create = (
    p: typeof defaultPeriod | ReturnType<typeof selectedPeriod>,
  ) => {
    const data = summarizeWithDaily(p!, rows, ["Brevo"]);
    const s = displaySummary(data.summary);
    return { s, d: demoDataset(s, data.daily, data.previousDaily()) };
  };
  const { s, d } = create(defaultPeriod);
  for (const r of s.channels) {
    const [filtered] = analyze(d, {
      ...defaults,
      segment: "Channel · " + r.name,
    }).rows;
    expect(filtered.now.value).toBe(r.current);
    expect(filtered.before.value).toBe(r.previous);
  }
  expect(analyze(d, { ...defaults, source: "Brevo" }).rows).toHaveLength(0);
  const dec = analyze(create(selectedPeriod("month-2026-12-01")).d, defaults);
  expect(
    evaluate(
      dec.rows.find((r) => r.key === "clicks")!,
      "Target",
      5,
    ),
  ).toBeNull();
});
it("exports only the requested fields and escapes formulas", () => {
  const csv = reportCSV(
    '=SUM("x")',
    defaults,
    analyze(sample, { ...defaults, source: "Brevo" }),
    false,
    false,
    "live",
    "period",
    "before",
  );
  expect(csv.startsWith('"\'=SUM(""x"")"')).toBe(true);
  expect(csv).not.toContain("Search Console");
  expect(csv).not.toContain("Previous");
  expect(csv).not.toContain("2026-03-06");
});
it("checks template and rule bounds and rejects unknown fields", () => {
  const rule = {
    id: randomUUID(),
    metric: "sessions",
    condition: "Target",
    days: "All days",
    segment: "",
    value: 100,
  };
  const template = {
    id: randomUUID(),
    title: "Plan",
    metrics: ["sessions"],
    filters: defaults,
    compare: true,
    daily: false,
  };
  const settings = { rules: [rule], templates: [template] };
  expect(validSettings(settings, "demo")).toBe(true);
  for (const item of [
    { ...rule, value: -1 },
    { ...rule, metric: "bad" },
    { ...rule, extra: 1 },
    { ...rule, value: Infinity },
    { ...rule, segment: "Page · /" },
  ])
    expect(validSettings({ ...settings, rules: [item] }, "live")).toBe(false);
  expect(validSettings({ ...settings, owner_id: randomUUID() }, "demo")).toBe(
    false,
  );
  expect(
    validSettings({ ...settings, templates: [template, template] }, "demo"),
  ).toBe(false);
});

it("bounds custom live dates independently from the demo and compares equal periods", () => {
  const now = new Date("2028-04-04T10:00:00Z");
  const p = insightRange("2028-02-29", "2028-03-01", now);
  expect(p?.days).toEqual(["2028-02-29", "2028-03-01"]);
  expect(p?.prior).toEqual(["2028-02-27", "2028-02-28"]);
  for (const [from, to] of [
    ["2028-02-30", "2028-03-02"],
    ["2028-04-01", "2028-04-05"],
    ["2026-03-01", "2028-03-01"],
    ["2028-03-15", "2028-03-02"],
  ])
    expect(insightRange(from, to, now)).toBeUndefined();
});

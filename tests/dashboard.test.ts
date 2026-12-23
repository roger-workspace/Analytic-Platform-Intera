import { describe, it, expect } from "vitest";
import {
  dashboardReport,
  dashboardPeriod,
  chartSummary,
  pullMetrics,
  type Feed,
} from "../src/server/dashboard";
import { liveDataset } from "../src/server/insights";
import { changeTone, displaySummary, summarize } from "../src/server/metrics";
import { overviewBrief } from "../src/server/overview";
import { defaultPeriod, range, shift } from "../src/server/periods";
import { sources, extract } from "../src/server/connectors/demo";
import { type Transport } from "../src/server/connectors/live/http";
import type { Rule } from "../src/insights";

const now = new Date("2027-01-16T12:00:00Z");
const base: Feed = {
  provider: "ga4",
  account: "123",
  through: "2027-01-15",
  updated: "2027-01-16",
  revision: "a",
  key_revision: "b",
  key_id: "c",
  readings: [],
};
const goal: Rule = {
  id: "target",
  metric: "sessions",
  value: 400,
  days: "All days",
  segment: "",
  condition: "Target",
};
const noWait = async () => {};
describe("Personal dashboard", () => {
  it("does not inject any example data and uses the latest common period", () => {
    const empty = dashboardReport([], undefined, now);
    expect(empty.sources).toEqual([]);
    expect(chartSummary(empty).metrics).toEqual([]);
    expect(empty.period.end).toBe("2027-01-15");
    const feeds = [
      base,
      { ...base, provider: "search" as const, through: "2027-01-13" },
    ];
    expect(dashboardPeriod(feeds, undefined, now).end).toBe("2027-01-13");
    expect(
      dashboardPeriod(feeds, "range-2026-01-01-2027-01-16", now).days,
    ).toHaveLength(30);
    expect(
      dashboardPeriod(feeds, "range-2027-01-01-2027-01-07", now).days,
    ).toHaveLength(7);
  });
  it("imports GA4 sessions from both pages, merges corrections and stops on expired authorization", async () => {
    let value = 10;
    const calls: string[] = [];
    const api: Transport = async (url, init) => {
      const {
        dateRanges: [{ startDate, endDate }],
        offset,
        limit,
      } = JSON.parse(String(init.body));
      calls.push(startDate);
      const days = range(startDate, endDate);
      return Response.json({
        metadata: { timeZone: "Europe/Madrid" },
        rowCount: days.length,
        rows: days.slice(+offset, +offset + +limit).map((day) => ({
          dimensionValues: [{ value: day.replaceAll("-", "") }],
          metricValues: [{ value: String(value) }],
        })),
      });
    };
    const first = await pullMetrics(
      "ga4",
      "123",
      "fixture",
      undefined,
      now,
      api,
      noWait,
    );
    expect(first.readings).toHaveLength(90);
    value = 9;
    const refreshed = await pullMetrics(
      "ga4",
      "123",
      "fixture",
      first,
      now,
      api,
      noWait,
    );
    expect(calls).toHaveLength(3);
    expect(calls[2]).toBe(shift(first.through, -6));
    expect(refreshed.readings).toHaveLength(90);
    expect(refreshed.readings.at(-1)?.value).toBe(9);
    await expect(
      pullMetrics(
        "ga4",
        "123",
        "fixture",
        first,
        now,
        async () => new Response(null, { status: 401 }),
        noWait,
      ),
    ).rejects.toMatchObject({ code: "auth" });
    expect(first.readings.at(-1)?.value).toBe(10);
  });
  it("discovers the Brevo account and only counts actual campaign sends", async () => {
    const api: Transport = async (url) => {
      if (url.endsWith("/account")) return Response.json({ user_id: 42 });
      const last = new URL(url).searchParams
        .get("startDate")
        ?.startsWith("2027-01-15");
      return Response.json({
        count: last ? 1 : 0,
        campaigns: last
          ? [
              {
                id: 7,
                status: "sent",
                statistics: { globalStats: { sent: 91, delivered: 81 } },
              },
            ]
          : [],
      });
    };
    const batch = await pullMetrics(
      "brevo",
      "",
      "fixture",
      undefined,
      now,
      api,
      noWait,
    );
    expect(batch.account).toBe("42");
    expect(batch.readings).toHaveLength(180);
    const report = dashboardReport(
      [{ ...base, ...batch, provider: "brevo" }],
      undefined,
      now,
    );
    expect(chartSummary(report).metrics[0].current).toBe(81);
    expect(liveDataset(report).totals.sent?.current.at(-1)).toBe(91);
  });
  it("only exports CSV readings for the requested period", () => {
    const report = dashboardReport(
      [
        {
          ...base,
          provider: "youtube",
          readings: [
            { date: "2027-01-01", metric: "views", value: 34 },
            { date: "2027-01-02", metric: "views", value: 43 },
          ],
        },
      ],
      "range-2027-01-01-2027-01-01",
      now,
    );
    expect(report.imports).toEqual([
      {
        name: "YouTube",
        readings: [{ date: "2027-01-01", metric: "views", value: 34 }],
      },
    ]);
  });
  it("shows goals, alerts and a headline only on confirmed readings", () => {
    const readings = range("2026-11-17", "2027-01-15").map((day, i) => ({
      day,
      metric: "sessions" as const,
      value: i < 30 ? 20 : 10,
    }));
    const summarizeFeed = (feed: Feed) => {
      const report = dashboardReport([feed], undefined, now);
      return overviewBrief(chartSummary(report), [goal], liveDataset(report));
    };
    const full = summarizeFeed({ ...base, readings });
    expect(full.headline).toBe("Sessions fell 50%.");
    expect(full.alerts).toHaveLength(1);
    expect(full.goals[0].progress).toBe(75);
    for (const partial of [
      { ...base, readings: readings.slice(0, -1) },
      { ...base, readings, updated: "2027-01-12" },
    ]) {
      const brief = summarizeFeed(partial);
      expect(brief.goals[0].progress).toBeNull();
      expect(brief.headline).toContain("not enough confirmed data");
    }
  });
  it("does not overstate small changes or attribute unverified campaign drops", () => {
    expect(changeTone(2.98, 3, true)).toBe("neutral");
    expect(changeTone(2.9, 3, true)).toBe("negative");
    expect(changeTone(996, 1000)).toBe("neutral");
    const sample = displaySummary(
      summarize(defaultPeriod, sources.flatMap(extract)),
    );
    expect(overviewBrief(sample, []).headline).toContain(
      "Events calendar accounting for 58%",
    );
    expect(
      overviewBrief({ ...sample, campaigns: sample.campaigns.slice(1) }, [])
        .headline,
    ).not.toContain("accounting");
  });
});

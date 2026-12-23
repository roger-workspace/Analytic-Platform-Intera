import { describe, it, expect } from "vitest";
import {
  period,
  defaultPeriod,
  last,
  presetStart,
  selectedPeriod,
} from "../src/server/periods";
import {
  change,
  ctr,
  summarize,
  summarizeWithDaily,
} from "../src/server/metrics";
import { sources, extract } from "../src/server/connectors/demo";
const rows = sources.flatMap(extract);
describe("calendario de Madrid", () => {
  it("cambio de año", () => {
    const p = period("week", "2026-01-01");
    expect([p.start, p.end, p.prior[0]]).toEqual([
      "2025-12-29",
      "2026-01-04",
      "2025-12-22",
    ]);
  });
  it("febrero y año bisiesto", () => {
    expect(period("month", "2026-03-20").prior).toHaveLength(28);
    expect(period("month", "2024-02-01").days).toHaveLength(29);
  });
  it.each(["2026-03-29", "2026-10-25"])("cambio horario %s", (day) => {
    const p = period("week", day);
    expect(new Set(p.days).size).toBe(7);
    expect(p.days[6]).toBe(day);
  });
});
it("CTR ponderado y denominador cero", () => {
  const p = defaultPeriod;
  const sample = rows
    .filter(
      (r) =>
        r.source === "Search Console" && p.days.slice(0, 2).includes(r.day),
    )
    .map((r) => ({
      ...r,
      value:
        r.metric === "clicks"
          ? r.day === p.start
            ? 10
            : 9
          : r.day === p.start
            ? 100
            : 900,
    }));
  expect(summarize(p, sample).metrics[2].current).toBeCloseTo(1.9);
  expect(ctr(0, 0)).toBeNull();
  expect(change(15, 0)).toBe("+15");
  expect(change(5, 3, true)).toBe("+2 pp");
});
it("distingue ceros, ausencias, provisionales y desconexiones", () => {
  const month = (m: string) =>
    summarize(period("month", "2026-" + m + "-01"), rows);
  expect(month("03").metrics[1].points[3]).toBe(0);
  expect(month("03").metrics[2].points[3]).toBeNull();
  expect(month("09").metrics[1].points[9]).toBeNull();
  expect(month("09").metrics[1].coverage).toBe("29/30");
  expect(month("12").warnings.join(" ")).toContain("provisional");
  expect(month("12").metrics[0].coverage).toBe("20/31");
  const disabled = summarize(defaultPeriod, rows, ["Brevo"]);
  expect(disabled.metrics[3].current).toBeNull();
  expect(disabled.warnings).toContain("Brevo sin conectar");
  expect(disabled.metrics[0].current).toBeGreaterThan(0);
});
it("sesiones repartidas sin pérdida ni negativos", () => {
  expect(rows.every((r) => r.value === null || r.value >= 0)).toBe(true);
  const s = summarize(defaultPeriod, rows);
  for (const group of [s.pages, s.channels])
    expect(group.reduce((sum, r) => sum + (r.current ?? 0), 0)).toEqual(
      s.metrics[0].current,
    );
});

it("los gráficos diarios coinciden con el desglose y excluyen fuentes desactivadas", () => {
  const { summary, daily } = summarizeWithDaily(defaultPeriod, rows);
  for (const key of ["channels", "pages", "campaigns"] as const) {
    summary[key].forEach((row, i) => {
      expect(daily[key][i]).toHaveLength(defaultPeriod.days.length);
      expect(
        daily[key][i].reduce<number>((sum, n) => sum + (n ?? 0), 0),
      ).toEqual(row.current);
    });
  }
  expect(
    summarizeWithDaily(defaultPeriod, rows, ["GA4", "Brevo"]).daily,
  ).toEqual({ channels: [], pages: [], campaigns: [] });
});

describe("demo date selection", () => {
  it("caps unfinished December and compares like-for-like without changing older snapshots", () => {
    const p = selectedPeriod("month-2026-12-01")!;
    expect(p.end).toBe(last);
    expect([p.prior[0], p.prior.at(-1)]).toEqual(["2026-11-01", "2026-11-20"]);
    expect(selectedPeriod(p.key)).toEqual(p);
    const summary = summarize(p, rows);
    expect(summary.warnings).toEqual([
      "Search Console provisional desde 2026-12-18",
    ]);
    expect(summary.metrics.every((m) => m.coverage === "20/20")).toBe(true);
  });
  it.each([7, 15, "month", 365] as const)(
    "uses the last available day for %s",
    (n) => {
      const p = selectedPeriod("range-" + presetStart(n) + "-" + last)!;
      expect(p.days.length).toBe(n === "month" ? 30 : n);
      expect(p.days.at(-1)).toBe(last);
      if (n === 365) {
        expect(p.prior).toEqual([]);
        expect(summarize(p, rows).metrics[0].previous).toBeNull();
      }
    },
  );
  it("validates the range and canonicalizes existing weeks", () => {
    expect(selectedPeriod("range-2026-11-09-2026-11-15")?.key).toBe(
      "week-2026-11-09",
    );
    expect(selectedPeriod("range-2026-02-29-2026-03-03")).toBeUndefined();
    expect(selectedPeriod("range-2026-12-20-2026-12-31")).toBeUndefined();
    expect(selectedPeriod("range-2026-12-11-2026-12-10")).toBeUndefined();
  });
});

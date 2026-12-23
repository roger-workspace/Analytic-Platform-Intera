import {
  activeRules,
  analyze,
  anomalies,
  defaults,
  type Reading,
  type Rule,
  type Dataset,
} from "../insights";
import { changeTone, format, type Summary } from "./metrics";
import { demoTotals } from "./insights";

const topics = {
  sessions: "sessions",
  clicks: "organic clicks",
  delivered: "email deliveries",
  ctr: "organic CTR",
};
function movement(row: Reading) {
  if (
    !row.comparable ||
    !row.before.value ||
    row.now.value === null ||
    row.key === "sent" ||
    row.key === "impressions"
  )
    return [];
  const rate = row.key === "ctr";
  const direction = changeTone(row.now.value, row.before.value, rate);
  if (direction === "neutral") return [];
  const amount = row.delta.replace(/^[+-]/, "").replace(" %", "%");
  return [
    {
      key: row.key,
      direction,
      description:
        topics[row.key] +
        (direction === "positive" ? " grew " : " fell ") +
        amount,
      size: Math.abs(row.now.value - row.before.value) / row.before.value,
    },
  ];
}

// Attribute a share of the net drop only when both campaign totals reconcile.
function campaignDetail(s: Summary) {
  const deliveries = s.metrics.find((m) => m.key === "delivered");
  if (
    !deliveries ||
    deliveries.current === null ||
    deliveries.previous === null ||
    !s.campaigns.length
  )
    return "";
  let current = 0,
    previous = 0,
    largest = 0,
    name = "";
  for (const c of s.campaigns) {
    if (c.current === null || c.previous === null) return "";
    current += c.current;
    previous += c.previous;
    if (c.previous - c.current > largest) {
      largest = c.previous - c.current;
      name = c.name;
    }
  }
  if (
    current !== deliveries.current ||
    previous !== deliveries.previous ||
    previous <= current
  )
    return "";
  const share = largest / (previous - current);
  if (share < 0.5 || share > 1) return "";
  return (
    ", with " +
    name +
    " accounting for " +
    Math.round(share * 100) +
    "% of the drop"
  );
}
function headline(s: Summary, rows: Reading[]) {
  const movements = rows.flatMap(movement).sort((a, b) => b.size - a.size);
  const volumes = movements.filter((r) => r.key !== "ctr");
  const pool = volumes.length ? volumes : movements;
  const up = pool.find((r) => r.direction === "positive");
  const down = pool.find((r) => r.direction === "negative");
  if (!up && !down) {
    if (!rows.length)
      return "No connected sources are reporting for this period.";
    if (!rows.some((r) => r.comparable && r.before.value))
      return "There is not enough confirmed data to compare these periods.";
    return "The available metrics show little change from the previous period.";
  }
  let text =
    up && down
      ? up.description + ", but " + down.description
      : (up ?? down)!.description;
  if (down?.key === "delivered") text += campaignDetail(s);
  return text[0].toUpperCase() + text.slice(1) + ".";
}
export function overviewBrief(s: Summary, rules: Rule[], dataset?: Dataset) {
  const { rows } = analyze(
    dataset ?? {
      mode: "demo",
      days: s.period.days,
      prior: s.period.prior,
      totals: demoTotals(s),
      segments: [],
    },
    defaults,
  );
  const active = activeRules(rows, rules, defaults);
  const alerts = [
    ...anomalies(rows).map((r) =>
      r.note ? r.source + " · " + r.note : r.title + " " + r.delta,
    ),
    ...active.flatMap(({ row, rule, met }) => {
      if (!met || rule.condition === "Target") return [];
      const relative = rule.condition.endsWith("%");
      const threshold = relative
        ? rule.value + "%"
        : format(rule.value, row.key === "ctr");
      return [
        row.title + " · " + rule.condition.replace(" %", "") + " " + threshold,
      ];
    }),
  ];
  const goals = active.flatMap(({ row, rule, met }) => {
    if (rule.condition !== "Target") return [];
    return [
      {
        id: rule.id,
        key: row.key,
        target: format(rule.value, row.key === "ctr"),
        progress:
          met === null ? null : Math.floor((100 * row.now.value!) / rule.value),
      },
    ];
  });
  return { headline: headline(s, rows), alerts, goals };
}
export type OverviewBrief = ReturnType<typeof overviewBrief>;

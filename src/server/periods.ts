export type Kind = "week" | "month";
const date = (day: string) => new Date(day + "T00:00:00Z");
const iso = (d: Date) => d.toISOString().slice(0, 10);
export function shift(day: string, n: number) {
  const d = date(day);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
}
export function range(start: string, end: string) {
  const days: string[] = [];
  for (let d = start; d <= end; d = shift(d, 1)) days.push(d);
  return days;
}
export function period(kind: Kind, day: string) {
  const d = date(day);
  const start =
    kind === "week"
      ? shift(day, -((d.getUTCDay() + 6) % 7))
      : day.slice(0, 7) + "-01";
  const end =
    kind === "week"
      ? shift(start, 6)
      : iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
  const before = shift(start, -1);
  const previous =
    kind === "week" ? shift(start, -7) : before.slice(0, 7) + "-01";
  return {
    kind,
    key: kind + "-" + start,
    start,
    end,
    days: range(start, end),
    prior: range(previous, before),
  };
}
export const first = "2025-12-01",
  last = "2026-12-20";
export const choices = (["month", "week"] as const).flatMap((kind) =>
  range("2026-01-01", last)
    .filter((day) =>
      kind === "month" ? day.endsWith("-01") : date(day).getUTCDay() === 1,
    )
    .reverse()
    .map((day) => period(kind, day)),
);
export const defaultPeriod = choices.find((p) => p.key === "month-2026-11-01")!;
export function label(day: string, year = true, locale = "en-GB") {
  return date(day)
    .toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: year ? "numeric" : undefined,
      timeZone: "UTC",
    })
    .replaceAll(" de ", " ");
}
export const interval = (days: string[], legacy = false) =>
  !days.length
    ? legacy
      ? "N/D"
      : "N/A"
    : label(
        days[0],
        days[0].slice(0, 4) !== days.at(-1)!.slice(0, 4),
        legacy ? "es-ES" : "en-GB",
      ) +
      (legacy ? " al " : " to ") +
      label(days.at(-1)!, true, legacy ? "es-ES" : "en-GB");

// Demo boundaries belong to the sample dataset, never to the live adapters.
export const demoChoices = choices.map((p) =>
  p.end > last ? demoRange(p.start, last) : p,
);
export function demoRange(start: string, end: string) {
  const days = range(start, end);
  const month = period("month", start);
  const monthToDate = start === month.start && end === last && end < month.end;
  const previous = monthToDate
    ? month.prior.slice(0, days.length)
    : range(shift(start, -days.length), shift(start, -1));
  return {
    kind: "range" as const,
    key: "range-" + start + "-" + end,
    start,
    end,
    days,
    prior: previous[0] < first ? [] : previous,
  };
}
export function selectedPeriod(key: unknown) {
  if (typeof key !== "string") return;
  const index = choices.findIndex((p) => p.key === key);
  if (index >= 0) return demoChoices[index];
  const match = /^range-(\d{4}-\d{2}-\d{2})-(\d{4}-\d{2}-\d{2})$/.exec(key);
  if (!match) return;
  const [, start, end] = match;
  if (
    start < first ||
    end > last ||
    start > end ||
    ![start, end].every(
      (day) => Number.isFinite(date(day).getTime()) && iso(date(day)) === day,
    )
  )
    return;
  return (
    demoChoices.find((p) => p.start === start && p.end === end) ??
    demoRange(start, end)
  );
}
export function presetStart(length: 7 | 15 | "month" | 365, anchor = last) {
  if (length !== "month") return shift(anchor, 1 - length);
  const previous = period("month", anchor).prior;
  return shift(
    previous[Math.min(date(anchor).getUTCDate(), previous.length) - 1],
    1,
  );
}

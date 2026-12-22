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
  label(
    days[0],
    days[0].slice(0, 4) !== days.at(-1)!.slice(0, 4),
    legacy ? "es-ES" : "en-GB",
  ) +
  (legacy ? " al " : " to ") +
  label(days.at(-1)!, true, legacy ? "es-ES" : "en-GB");

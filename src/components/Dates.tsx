"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarDays, ChevronDown, X } from "lucide-react";
import { DayPicker, TZDate } from "@daypicker/react";
import { t } from "@/messages";
import type { Period } from "@/server/metrics";
import {
  demoChoices,
  first as sampleFirst,
  range,
  shift,
  period as fixedPeriod,
  last as sampleLast,
  label,
  presetStart,
  interval,
  selectedPeriod,
} from "@/server/periods";

const shortcuts = [7, 15, "month", 365] as const;
const utc = (day: string) => new TZDate(day + "T00:00:00Z", "UTC");
const iso = (date: Date) => date.toISOString().slice(0, 10);

export function Dates({
  period,
  view,
  live,
}: {
  period: Period;
  view: string;
  live?: { today: string; latest: string; property?: string };
}) {
  const first = live ? "2001-01-01" : sampleFirst;
  const last = live?.latest ?? sampleLast;
  const limit = live?.today ?? last;
  const shortcut = (n: (typeof shortcuts)[number]) => presetStart(n, last);
  const router = useRouter();
  const [start, setStart] = useState(period.start);
  const [end, setEnd] = useState(period.end);
  const [cursor, move] = useState(period.end);
  const [kind, setKind] = useState<"month" | "week">(
    period.kind === "week" ? "week" : "month",
  );

  const key = "range-" + start + "-" + end;
  const selected = live
    ? end &&
      start >= first &&
      start <= end &&
      end <= limit &&
      shift(start, 364) >= end
      ? { days: range(start, end), key }
      : undefined
    : end
      ? selectedPeriod(key)
      : undefined;
  const options = live
    ? Array.from({ length: kind === "week" ? 52 : 12 }, (_, i) =>
        fixedPeriod(
          kind,
          kind === "week"
            ? shift(last, -i * 7)
            : iso(
                new Date(
                  Date.UTC(+last.slice(0, 4), +last.slice(5, 7) - 1 - i, 1),
                ),
              ),
        ),
      ).filter((p) => p.end <= limit && p.start >= first)
    : demoChoices.filter(
        (p) => p.kind === kind || (kind === "month" && p.kind === "range"),
      );
  function choose(a: string, b: string) {
    setStart(a);
    setEnd(b);
    move(b || a);
  }
  return (
    <>
      <button
        className="secondary dateTrigger"
        popoverTarget="datePicker"
        aria-haspopup="dialog"
        onClick={() => {
          choose(period.start, period.end);
          setKind(period.kind === "week" ? "week" : "month");
        }}
      >
        <CalendarDays size={17} />
        {interval(period.days)}
        <ChevronDown size={15} />
      </button>
      <div
        id="datePicker"
        className="datePicker"
        popover="auto"
        role="dialog"
        aria-label="Select date range"
      >
        <form
          method="get"
          onSubmit={(event) => {
            if (view !== "insights" || !selected) return;
            event.preventDefault();
            event.currentTarget.parentElement?.hidePopover();
            router.push(
              "/?view=insights&period=" +
                selected.key +
                (live?.property ? "&property=" + live.property : ""),
              {
                scroll: false,
              },
            );
          }}
        >
          {live?.property && (
            <input type="hidden" name="property" value={live.property} />
          )}
          <input type="hidden" name="view" value={view} />
          <input type="hidden" name="period" value={selected?.key ?? ""} />
          <div className="pickerBody">
            <div className="shortcuts">
              <strong>Last available</strong>
              {shortcuts.map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={end === last && start === shortcut(n)}
                  onClick={() => choose(shortcut(n), last)}
                >
                  {n === "month" ? "1 month" : n + " days"}
                </button>
              ))}
              <small>
                {live ? "Through" : "Demo data through"} {label(last)}
              </small>
            </div>
            <div className="calendar">
              <DayPicker
                mode="range"
                labels={{
                  labelDayButton: (day, modifiers) =>
                    label(iso(day)) +
                    (modifiers.today ? ", today" : "") +
                    (modifiers.selected ? ", selected" : ""),
                }}
                timeZone="UTC"
                weekStartsOn={1}
                navLayout="around"
                resetOnSelect
                required
                startMonth={utc(first)}
                endMonth={utc(limit)}
                disabled={{ after: utc(limit), before: utc(first) }}
                month={utc(cursor)}
                onMonthChange={(date) => move(iso(date))}
                selected={{ from: utc(start), to: end ? utc(end) : undefined }}
                onSelect={(range) => {
                  if (range.from) {
                    setStart(iso(range.from));
                    setEnd(range.to ? iso(range.to) : "");
                  }
                }}
              />
              <div className="fixedPeriods">
                {(["week", "month"] as const).map((k) => (
                  <button
                    type="button"
                    key={k}
                    aria-pressed={kind === k}
                    onClick={() => setKind(k)}
                  >
                    {t(k)}
                  </button>
                ))}
                <select
                  aria-label="Calendar period"
                  id="period"
                  value={
                    selected && options.some((p) => p.key === selected.key)
                      ? selected.key
                      : ""
                  }
                  onChange={(e) => {
                    const p = options.find((o) => o.key === e.target.value);
                    if (p) choose(p.start, p.end);
                  }}
                >
                  <option value="" disabled>
                    Choose {kind}
                  </option>
                  {options.map((p) => (
                    <option key={p.key} value={p.key}>
                      {interval(p.days)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          <div className="pickerFoot">
            <span role="status">
              {selected
                ? interval(selected.days)
                : end
                  ? "Choose up to 365 days"
                  : label(start) + " · Select end date"}
            </span>
            <button
              type="button"
              popoverTarget="datePicker"
              popoverTargetAction="hide"
              aria-label="Close"
            >
              <X size={17} />
            </button>
            <button className="primary" disabled={!selected}>
              {t("apply")}
            </button>
          </div>
        </form>
      </div>
    </>
  );
}

"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CalendarDays, ChevronDown, X } from "lucide-react";
import { DayPicker, TZDate } from "@daypicker/react";
import { t } from "@/messages";
import type { Period } from "@/server/metrics";
import {
  demoChoices,
  first,
  last,
  label,
  presetStart,
  interval,
  selectedPeriod,
} from "@/server/periods";

const shortcuts = [7, 15, "month", 365] as const;
const utc = (day: string) => new TZDate(day + "T00:00:00Z", "UTC");
const iso = (date: Date) => date.toISOString().slice(0, 10);

export function Dates({ period, view }: { period: Period; view: string }) {
  const router = useRouter();
  const [start, setStart] = useState(period.start);
  const [end, setEnd] = useState(period.end);
  const [cursor, move] = useState(period.end);
  const [kind, setKind] = useState(period.kind === "week" ? "week" : "month");

  const selected = end
    ? selectedPeriod("range-" + start + "-" + end)
    : undefined;
  const options = demoChoices.filter(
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
            router.push("/?view=insights&period=" + selected.key, {
              scroll: false,
            });
          }}
        >
          <input type="hidden" name="view" value={view} />
          <input type="hidden" name="period" value={selected?.key ?? ""} />
          <div className="pickerBody">
            <div className="shortcuts">
              <strong>Last available</strong>
              {shortcuts.map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={end === last && start === presetStart(n)}
                  onClick={() => choose(presetStart(n), last)}
                >
                  {n === "month" ? "1 month" : n + " days"}
                </button>
              ))}
              <small>Demo data through {label(last)}</small>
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
                endMonth={utc(last)}
                disabled={{ after: utc(last) }}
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
                    const p = selectedPeriod(e.target.value);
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

"use client";
import Form from "next/form";
import { useState } from "react";
import { shift } from "@/server/periods";

export function LiveRange({
  start,
  end,
  today,
}: {
  start: string;
  end: string;
  today: string;
}) {
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const tooLong =
    from &&
    to &&
    from < to &&
    Number.isFinite(Date.parse(from)) &&
    shift(from, 364) < to;
  return (
    <Form className="liveDates" action="/integraciones" scroll={false}>
      <input type="hidden" name="view" value="insights" />
      <label>
        From
        <input
          type="date"
          name="from"
          min="2001-01-01"
          max={today}
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          required
        />
      </label>
      <label>
        To
        <input
          type="date"
          name="to"
          min={from || "2001-01-01"}
          max={today}
          value={to}
          onChange={(e) => setTo(e.target.value)}
          required
        />
      </label>
      <button className="primary" disabled={!!tooLong}>
        Apply
      </button>
      {tooLong && <p role="alert">Choose up to 365 days.</p>}
    </Form>
  );
}

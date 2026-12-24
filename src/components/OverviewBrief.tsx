import { Bell, Target } from "lucide-react";
import type { OverviewBrief as Brief } from "@/server/overview";

export function OverviewBrief({
  brief,
  period,
  writable,
  property,
}: {
  brief: Brief;
  period: string;
  property?: string;
  writable: boolean;
}) {
  const { headline, goals, alerts } = brief;
  const reached = goals.filter(
    (g) => g.progress !== null && g.progress >= 100,
  ).length;
  const paused = goals.filter((g) => g.progress === null).length;
  const url =
    "/?view=insights&period=" +
    period +
    (property ? "&property=" + property : "") +
    "&section=";
  return (
    <section className="overviewBrief" aria-label="Period highlights">
      <p>{headline}</p>
      <div>
        {(writable || goals.length > 0) && (
          <a href={url + "goals"}>
            <Target size={16} aria-hidden="true" />
            {goals.length
              ? reached +
                " of " +
                goals.length +
                (goals.length === 1 ? " goal reached" : " goals reached") +
                (paused ? " · " + paused + " on hold" : "")
              : "Set goals"}
          </a>
        )}
        <a
          href={url + "alerts"}
          className={alerts.length ? "hasAlerts" : undefined}
        >
          <Bell size={16} aria-hidden="true" />
          {alerts.length
            ? alerts.length + " alert" + (alerts.length > 1 ? "s" : "")
            : "No active alerts"}
        </a>
      </div>
      {alerts.length > 0 && (
        <p className="firstAlert">
          {alerts[0]}
          {alerts.length > 1 ? " · +" + (alerts.length - 1) + " more" : ""}
        </p>
      )}
    </section>
  );
}

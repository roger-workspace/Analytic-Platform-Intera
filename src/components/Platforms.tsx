import { type ReactNode } from "react";
import { type Integration, metricName } from "@/manual";
import { type ApiIntegration } from "@/api-integrations";
import { type Summary, format } from "@/server/metrics";
import { label } from "@/server/periods";
import { Trend, Channels } from "./Charts";
import { ProviderMark } from "./ProviderMark";

type Platform = {
  hidden?: boolean;
  id: string;
  name: string;
  provider: string;
  source?: string;
};
const builtIn: Platform[] = [
  {
    id: "ga4",
    name: "Google Analytics",
    provider: "Google Analytics 4",
    source: "GA4",
  },
  {
    id: "search",
    name: "Search Console",
    provider: "Search Console",
    source: "Search Console",
  },
  { id: "linkedin", name: "LinkedIn", provider: "LinkedIn" },
  { id: "youtube", name: "YouTube", provider: "YouTube" },
  { id: "brevo", name: "Brevo", provider: "Brevo", source: "Brevo" },
];

export function platformList(
  manual: (Pick<Integration, "id" | "name" | "provider"> & {
    hasReadings: boolean;
  })[],
  apis: ApiIntegration[],
) {
  // Keep direct platform URLs usable even before the first import.
  const items: Platform[] = builtIn.map((item) =>
    item.id === "linkedin" || item.id === "youtube"
      ? {
          ...item,
          hidden: !manual.some(
            (m) => m.provider === item.provider && m.hasReadings,
          ),
        }
      : item,
  );
  for (const row of manual) {
    if (row.provider === "Other source")
      items.push({
        id: "csv-" + row.id,
        name: row.name,
        provider: row.provider,
      });
    else if (!items.some((p) => p.provider === row.provider))
      items.push({
        id: "csv-" + row.provider.replaceAll(" ", "-").toLowerCase(),
        name: row.provider,
        provider: row.provider,
      });
  }
  for (const api of apis)
    if (api.provider === "custom")
      items.push({
        id: "api-" + api.id,
        name: api.name,
        provider: "Other platform",
      });
  return items;
}

export function PlatformNav({
  items,
  view,
  period,
  property,
}: {
  items: Platform[];
  view: string;
  period: string;
  property?: string;
}) {
  return (
    <>
      <span className="groupName">Platforms</span>
      {items
        .filter((item) => !item.hidden)
        .map((item) => (
          <a
            key={item.id}
            className="platformLink"
            aria-label={item.name}
            title={item.name}
            href={
              "/?view=" +
              encodeURIComponent(item.id) +
              "&period=" +
              period +
              (property ? "&property=" + property : "")
            }
            aria-current={item.id === view ? "page" : undefined}
          >
            <ProviderMark name={item.provider} />
            <span>{item.name}</span>
          </a>
        ))}
    </>
  );
}

export function ImportData({
  item,
  data,
}: {
  item: Integration;
  data: Summary;
}) {
  const { start, end } = data.period;
  const rows = item.readings
    .filter((r) => r.date >= start && r.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date));
  const metrics = Array.from(new Set(rows.map((r) => metricName(r.metric))));
  return (
    <section className="panel csvPanel">
      <h2>{item.name}</h2>
      <p>
        CSV import · {rows.length} of {item.readings.length} readings in this
        period
      </p>
      {!rows.length ? (
        <p>
          {item.readings.length
            ? "Choose a period with imported data."
            : "Waiting for a CSV upload."}
        </p>
      ) : (
        <div className="detailGrid">
          {metrics.map((metric) => {
            const entries = rows.filter((r) => metricName(r.metric) === metric);
            const max = Math.max(1, ...entries.map((r) => r.value));
            const latest = entries.at(-1)!;
            return (
              <article className="detailCard" key={metric}>
                <h3>{metric[0].toUpperCase() + metric.slice(1)}</h3>
                <div className="detailCount">
                  <strong>{format(latest.value)}</strong>Latest ·{" "}
                  {label(latest.date)}
                </div>
                <div
                  className="barlets"
                  style={{ gap: entries.length > 70 ? 0 : undefined }}
                  aria-hidden="true"
                >
                  {entries.map((row) => (
                    <i
                      key={row.date}
                      title={label(row.date) + " · " + format(row.value)}
                      style={{ height: (row.value / max) * 100 + "%" }}
                    />
                  ))}
                </div>
                <div className="endpoints">
                  <span>{label(entries[0].date)}</span>
                  {entries.length > 1 && <span>{label(latest.date)}</span>}
                </div>
                <details className="detailData">
                  <summary>View readings</summary>
                  <div
                    className="scroll"
                    tabIndex={0}
                    role="region"
                    aria-label={metric + " readings"}
                  >
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">Date</th>
                          <th scope="col">Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {entries.map((row) => (
                          <tr key={row.date}>
                            <th scope="row">{row.date}</th>
                            <td>{format(row.value)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function PlatformView({
  item,
  data,
  manual,
  pages,
  campaigns,
  admin,
  live,
}: {
  item: Platform;
  data: Summary;
  manual: Integration[];
  pages: ReactNode;
  campaigns: ReactNode;
  admin: boolean;
  live: boolean;
}) {
  const imports = manual.filter((row) =>
    row.provider === "Other source"
      ? item.id === "csv-" + row.id
      : item.provider === row.provider,
  );
  const metrics = data.metrics.filter((m) => m.source === item.source);
  const demo = metrics.some((m) => m.current !== null);
  return (
    <div className="platformView">
      {demo && (
        <>
          <Trend view="channels" data={{ ...data, metrics }} />
          {item.id === "ga4" && (
            <div className="detailsRow">
              {pages}
              <Channels data={data} />
            </div>
          )}
          {item.id === "brevo" && campaigns}
        </>
      )}
      {!demo && !imports.length && (
        <section className="panel platformEmpty">
          <ProviderMark name={item.provider} />
          <h2>
            {item.source
              ? "No demo data for this period"
              : item.id.startsWith("api-")
                ? "API configuration saved"
                : "No data yet"}
          </h2>
          <p>
            {item.source
              ? "Check the selected dates and demo source status."
              : item.id.startsWith("api-")
                ? "A dedicated connector is required before this API can sync."
                : admin
                  ? "Import a sample CSV in Integrations to see this platform’s metrics here."
                  : "No demo metrics are available for this platform."}
          </p>
        </section>
      )}
      {imports.map((row) => (
        <ImportData key={row.id} item={row} data={data} />
      ))}
      <div className="platformActions">
        {admin && (
          <a
            className="secondary"
            href={"/?view=integrations&period=" + data.period.key}
          >
            Manage integrations
          </a>
        )}
        {live && item.source && (
          <a className="secondary" href={"/integraciones#" + item.id}>
            Open live dashboard
          </a>
        )}
      </div>
    </div>
  );
}

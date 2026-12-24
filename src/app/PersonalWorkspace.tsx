import { analyticsApp, ga4Properties, selectProperty } from "@/server/ga4";
import { AnalyticsConnections } from "@/components/AnalyticsConnections";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Activity,
  ArrowLeftRight,
  Blocks,
  ChartNoAxesCombined,
  ChartSpline,
  Database,
  FileText,
  LayoutDashboard,
  LogOut,
} from "lucide-react";
import { authorized, roles } from "@/server/access";
import { insightSettings, liveDataset } from "@/server/insights";
import { overviewBrief } from "@/server/overview";
import { personalList } from "@/server/personal-keys";
import { liveAccess } from "./integraciones/access";
import {
  chartSummary,
  dashboardPeriod,
  dashboardReport,
  feeds,
  isConnector,
} from "@/server/dashboard";
import { catalog, dayIn } from "@/server/connectors/live/model";
import { analyze, defaults } from "@/insights";
import { Brand } from "@/components/Brand";
import { Theme } from "@/components/Theme";
import { Navigation } from "@/components/Navigation";
import { Dates } from "@/components/Dates";
import { OverviewBrief } from "@/components/OverviewBrief";
import { Trend, Indicators } from "@/components/Charts";
import { DashboardSources, DailyRefresh } from "@/components/DashboardSources";
import { PersonalKeys } from "@/components/PersonalKeys";
import { ImportData, PlatformNav } from "@/components/Platforms";
import { Insights } from "@/components/insights/Insights";
import { Results } from "@/components/insights/Results";
import { LegalFooter } from "@/components/LegalFooter";
import type { Reading } from "@/manual";
import { signOut } from "./actions";

const nav = [
  ["overview", "Overview", LayoutDashboard],
  ["channels", "Channels", ChartNoAxesCombined],
  ["insights", "Insights", ChartSpline],
  ["reports", "Reports", FileText],
] as const;
const platforms = [
  ["ga4", "Google Analytics"],
  ["search", "Search Console"],
  ["brevo", "Brevo"],
  ["linkedin", "LinkedIn"],
  ["youtube", "YouTube"],
] as const;
export async function PersonalWorkspace({
  params,
}: {
  params: Record<string, string>;
}) {
  const result = await authorized(async (db, user) => ({
    role: user.role,
    items: await feeds(db),
    properties: await ga4Properties(db),
    keys: params.view === "integrations" ? await personalList(db) : null,
    settings: await insightSettings(db, "personal"),
    shared: await liveAccess(db, user.role),
  }));
  if (!result) redirect("/acceso");
  const { role, keys, shared, settings } = result;
  const selection = selectProperty(
    result.items ?? [],
    result.properties,
    params.property,
  );
  if (!selection) redirect("/?view=integrations&google=invalid");
  const { items, selected: ga4 } = selection;
  const googleReady = !!analyticsApp() && !!result.properties.length;
  const suffix = ga4 ? "&property=" + ga4.property : "";
  const automatic = !!ga4;
  const today = dayIn(new Date(), "Europe/Madrid");
  const report = dashboardReport(items, params.period);
  const period = report.period;
  const focused = items.find((f) => f.provider === params.view);
  const latest = dashboardPeriod(focused ? [focused] : items).end;
  const summary = chartSummary(report);
  const data = liveDataset(report);
  data.mode = "personal";
  const sources = platforms.map(([provider, name]) => {
    const item = items.find((r) => r.provider === provider);
    return {
      provider,
      name,
      account: item?.account ?? "",
      revision: item?.revision ?? null,
      keyRevision:
        item?.key_revision ??
        keys?.items.find((k) => k.service === provider)?.revision ??
        null,
      through: item?.through ?? "",
      updated: item?.updated ?? "",
      csv: !isConnector(provider),
    };
  });
  const connected = sources.filter((s) => s.revision);
  const platform = connected.find((s) => s.provider === params.view);
  const [view, title] = platform
    ? [platform.provider, platform.name]
    : keys
      ? ["integrations", "Integrations"]
      : (nav.find(([id]) => id === params.view) ?? nav[0]);
  const overview = view === "overview";
  const navigate = (id: string) =>
    "/?view=" + id + "&period=" + period.key + suffix;
  const selected = platform
    ? report.sources.filter((s) => s.provider === platform.provider)
    : report.sources;
  const filtered = analyze(
    { ...data, totals: liveDataset({ ...report, sources: selected }).totals },
    defaults,
  );
  const ready = filtered.rows.some((r) => r.now.coverage > 0);
  const brief = overviewBrief(summary, settings.settings.rules, data);
  const social = items.filter(
    (s) =>
      !isConnector(s.provider) &&
      (!platform || platform.provider === s.provider),
  );
  const reportsReady = view === "reports" && !!report.imports?.length;
  const showSocial =
    !!social.length &&
    (overview || view === "channels" || reportsReady || platform?.csv);
  const noMetrics = !ready && !showSocial;
  const manage = (
    <Link href="/?view=integrations" className="primary">
      <Blocks size={16} />
      Manage integrations
    </Link>
  );
  const empty = (
    <section className="panel connectEmpty">
      <Database size={30} aria-hidden="true" />
      <h2>
        {!result.items
          ? "Dashboard storage unavailable"
          : items.length
            ? "No readings for this selection"
            : "Connect your first source"}
      </h2>
      <p>
        {!result.items
          ? "Ask your administrator to enable personal dashboard storage."
          : items.length
            ? "Select dates with imported readings or refresh a source in Integrations."
            : "Add a Google Analytics, Search Console or Brevo connection, or import LinkedIn and YouTube data from a CSV."}
      </p>
      {manage}
    </section>
  );
  return (
    <div className={overview ? "workspace home" : "workspace"}>
      <header>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <div className="top">
          <Link href="/" aria-label="INTERA home">
            <Brand />
          </Link>
          <span className="breadcrumb">
            <span>/</span>Marketing Hub<span>/</span>My dashboard
          </span>
          <Navigation>
            <span className="groupName">Analytics</span>
            {nav.map(([id, text, Icon]) => (
              <a
                key={id}
                href={navigate(id)}
                title={text}
                aria-label={text}
                aria-current={id === view ? "page" : undefined}
              >
                <Icon size={17} />
                <span>{text}</span>
              </a>
            ))}
            {!!connected.length && (
              <PlatformNav
                items={connected.map((s) => ({
                  id: s.provider,
                  name: s.name,
                  provider: s.name,
                }))}
                view={view}
                period={period.key}
                property={ga4?.property}
              />
            )}
            <span className="groupName">Manage</span>
            <Link
              href={"/?view=integrations" + suffix}
              aria-current={keys ? "page" : undefined}
              aria-label="Integrations"
              title="Integrations"
            >
              <Blocks size={17} />
              <span>Integrations</span>
            </Link>
            {shared && (
              <Link
                href="/integraciones"
                aria-label="Shared sources"
                title="Shared sources"
              >
                <Activity size={17} />
                <span>Shared sources</span>
              </Link>
            )}
            <section className="sourceHealth">
              <p>
                My sources <b>{items.length}</b>
              </p>
              {connected.map((s) => (
                <p key={s.provider}>
                  {s.name}
                  <span>{s.csv ? "CSV" : s.through}</span>
                </p>
              ))}
            </section>
          </Navigation>
          <div className="account">
            <Theme />
            <span className="profile">
              <span className="avatar" aria-hidden="true">
                {roles[role][0]}
              </span>
              <span>{roles[role]}</span>
            </span>
            <form action={signOut}>
              <button aria-label="Sign out" title="Sign out">
                <LogOut size={18} />
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className={overview ? "dashboard overview" : "dashboard"}>
        <div className="heading">
          <div>
            <h1 id="content" tabIndex={-1}>
              {title}
            </h1>
            {!keys && ready && (
              <p>
                <ArrowLeftRight size={14} />
                Compared with {report.before}
              </p>
            )}
          </div>
          {!keys && (
            <div className="tools">
              {view === "reports" && role !== "reader" && (
                <a
                  href={navigate("insights") + "&builder=1"}
                  className="secondary"
                >
                  Report builder
                </a>
              )}
              {ga4 && (
                <div
                  role="group"
                  aria-label="GA4 property"
                  className="gaPicker"
                >
                  {selection.connected.map((p) => (
                    <a
                      key={p.property}
                      aria-current={
                        p.property === ga4.property ? "true" : undefined
                      }
                      href={
                        "/?view=" +
                        view +
                        "&period=" +
                        period.key +
                        "&property=" +
                        p.property +
                        (params.builder === "1" ? "&builder=1" : "")
                      }
                    >
                      {p.domain}
                    </a>
                  ))}
                </div>
              )}
              <Dates
                period={period}
                view={view}
                live={{ today, latest, property: ga4?.property }}
              />
            </div>
          )}
        </div>
        {!keys && (
          <DailyRefresh
            sources={connected.filter(
              (s) => !automatic || s.provider !== "ga4",
            )}
          />
        )}
        {!keys && ga4?.issue && (
          <p className="warning">
            {ga4.domain} · Last sync failed. Previous readings are shown.{" "}
            <Link href="/?view=integrations">Check connection</Link>
          </p>
        )}
        {!keys && params.period && params.period !== period.key && (
          <p className="hint">
            Invalid range. Showing the latest available period.
          </p>
        )}
        {keys ? (
          <div className="integrations">
            <AnalyticsConnections
              properties={result.properties}
              enabled={googleReady}
              message={params.google}
            />
            <PersonalKeys
              keys={
                googleReady
                  ? {
                      ...keys,
                      services: keys.services.filter(
                        (s) =>
                          s.id !== "ga4" ||
                          keys.items.some((k) => k.service === "ga4"),
                      ),
                    }
                  : keys
              }
            />
            {result.items ? (
              <DashboardSources
                sources={sources.filter(
                  (s) =>
                    s.provider !== "ga4" ||
                    (!automatic && (!googleReady || s.keyRevision)),
                )}
              />
            ) : (
              <p className="warning">
                Dashboard storage is unavailable. Contact your administrator.
              </p>
            )}
          </div>
        ) : view === "insights" ? (
          <Insights
            domain={ga4?.domain}
            role={role}
            saved={settings}
            data={data}
            builder={params.builder === "1"}
            section={
              params.section === "goals"
                ? "Goals"
                : params.section === "alerts"
                  ? "Alerts"
                  : undefined
            }
          />
        ) : (
          <>
            {noMetrics && empty}
            {ready && overview && (
              <>
                <OverviewBrief
                  property={ga4?.property}
                  brief={brief}
                  period={period.key}
                  writable={role !== "reader"}
                />
                <Indicators
                  metrics={summary.metrics.slice(0, 4)}
                  goals={brief.goals}
                />
                <Trend view="overview" data={summary} />
              </>
            )}
            {ready && platform && !platform.csv && (
              <Trend
                view="channels"
                data={{
                  ...summary,
                  metrics: summary.metrics.filter((m) =>
                    filtered.rows.some((r) => r.key === m.key),
                  ),
                }}
              />
            )}
            {(ready || reportsReady) &&
              (view === "channels" || view === "reports" || platform) && (
                <section className="panel">
                  <div className="insBetween">
                    <h2>
                      {view === "reports"
                        ? "Performance report"
                        : "Channel performance"}
                    </h2>
                    {view === "reports" && role !== "reader" && (
                      <div className="insRow">
                        {["pdf", "xlsx"].map((format) => (
                          <form
                            method="post"
                            key={format}
                            action={
                              "/integraciones/exportar?scope=personal&period=" +
                              period.key +
                              suffix +
                              "&format=" +
                              format
                            }
                          >
                            <button className="secondary">
                              Download {format === "pdf" ? "PDF" : "Excel"}
                            </button>
                          </form>
                        ))}
                      </div>
                    )}
                  </div>
                  {ready && (
                    <Results
                      analysis={filtered}
                      compare
                      daily={view !== "reports"}
                    />
                  )}
                </section>
              )}
            {showSocial &&
              social.map((f) => {
                const name = f.provider === "linkedin" ? "LinkedIn" : "YouTube";
                return (
                  <ImportData
                    key={f.provider}
                    item={{
                      id: f.provider,
                      provider: name,
                      name,
                      readings: f.readings as Reading[],
                    }}
                    data={summary}
                  />
                );
              })}
            {overview && ready && (
              <section className="panel">
                <div className="insBetween">
                  <h2>Data coverage</h2>
                  <Link href="/?view=integrations">Manage sources</Link>
                </div>
                {report.sources.map((s) => (
                  <a
                    key={s.provider}
                    href={navigate(s.provider)}
                    className="coverageLine"
                  >
                    <b>{catalog[s.provider].title}</b>
                    <span>
                      {s.note} · Through {s.through}
                    </span>
                    <span>
                      {s.readings[0].current.coverage}/{period.days.length} days
                    </span>
                  </a>
                ))}
              </section>
            )}
          </>
        )}
      </main>
      <LegalFooter />
    </div>
  );
}

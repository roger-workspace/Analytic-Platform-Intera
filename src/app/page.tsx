import { LegalFooter } from "@/components/LegalFooter";
import { Detail } from "@/components/Detail";
import { Navigation } from "@/components/Navigation";
import { Integrations, AddIntegration } from "@/components/Integrations";
import type { Integration } from "@/manual";
import { listApis } from "@/server/api-integrations";
import { Theme } from "@/components/Theme";
import { es } from "../messages";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  LogOut,
  LayoutDashboard,
  ChartNoAxesCombined,
  FileText,
  Blocks,
  Settings2,
  ArrowLeftRight,
  TriangleAlert,
} from "lucide-react";
import { authorized, querySummary, signature, roles } from "@/server/access";
import { choices, defaultPeriod } from "@/server/periods";
import { format, type Summary } from "@/server/metrics";
import { Brand, Demo } from "@/components/Brand";
import { Dates, Export } from "@/components/Controls";
import { Trend, Channels, ChannelRing, Indicators } from "@/components/Charts";
import { signOut } from "./actions";
const nav = [
  ["overview", es.overview, LayoutDashboard],
  ["channels", es.channels, ChartNoAxesCombined],
  ["reports", es.reports, FileText],
  ["integrations", es.integrations, Blocks],
  ["admin", es.admin, Settings2],
] as const;
function Breakdown({
  title,
  unit,
  rows,
}: {
  title: string;
  unit: string;
  rows: Summary["pages"];
}) {
  return (
    <section className="panel breakdown">
      <h2>{title}</h2>
      <div tabIndex={0} className="scroll" role="region" aria-label={title}>
        <table>
          <caption className="sr-only">{title}</caption>
          <thead>
            <tr>
              {[title.split(" ")[0], unit, es.previous, es.change].map((t) => (
                <th key={t} scope="col">
                  {t}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <th scope="row">{r.name}</th>
                <td>{format(r.current)}</td>
                <td>{format(r.previous)}</td>
                <td
                  className={r.delta.startsWith("-") ? "negative" : "positive"}
                >
                  {r.delta}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p>{es.noData}</p>}
    </section>
  );
}
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const params = await searchParams;
  const period = choices.find((p) => p.key === params.period) ?? defaultPeriod;
  const result = await authorized(async (c, user) => {
    const { summary, connections, daily } = await querySummary(c, period);
    const report = (
      await c.query(
        "select id,created_at::text as revision,(extract(epoch from now())*1000)::bigint as stamp from reports where org='demo' and period=$1 and snapshot=$2::jsonb",
        [period.key, summary],
      )
    ).rows[0];
    const expires = Number(report?.stamp) + 900000;
    const links = report
      ? ["pdf", "xlsx"].map(
          (f) =>
            "/api/download?id=" +
            report.id +
            "&revision=" +
            encodeURIComponent(report.revision) +
            "&format=" +
            f +
            "&expires=" +
            expires +
            "&sig=" +
            signature(user, report.id, f, expires, report.revision),
        )
      : [];
    const managing = params.view === "integrations" && user.role === "admin";
    const apis = managing ? await listApis(c) : null;
    const manual = managing
      ? (
          await c.query<Integration>(
            "select id,name,provider,readings from manual_integrations where org='demo' order by updated_at desc",
          )
        ).rows
      : [];
    return {
      summary,
      connections,
      role: user.role,
      links,
      manual,
      daily,
      apis,
    };
  });
  if (!result) redirect("/acceso");
  const { summary: s, role, links, connections } = result;
  const items = nav.filter((n) => n[0] !== "admin" || role === "admin");
  const [view, title] = items.find((n) => n[0] === params.view) ?? nav[0];
  const dated = ["overview", "reports", "channels"].includes(view);

  const pages = (
    <Breakdown title={es.pages} unit={es.sessions} rows={s.pages} />
  );
  const campaigns = (
    <Breakdown title={es.campaigns} unit="Entregas" rows={s.campaigns} />
  );
  return (
    <div className={view === "overview" ? "workspace home" : "workspace"}>
      <header>
        <a className="skip" href="#content">
          {es.skip}
        </a>
        <div className="top">
          <Brand />
          <span className="breadcrumb">
            <span>/</span>Marketing Hub<span>/</span>intera-group.com
          </span>
          <Navigation>
            <span className="groupName">Análisis</span>
            {items.map(([id, text, Icon]) => (
              <div key={id}>
                {id === "integrations" && (
                  <span className="groupName">Gestión</span>
                )}
                <a
                  title={text}
                  aria-label={text}
                  href={"/?view=" + id + "&period=" + period.key}
                  aria-current={id === view ? "page" : undefined}
                >
                  <Icon size={17} />
                  <span>{text}</span>
                </a>
              </div>
            ))}
            <section className="sourceHealth">
              <p>
                Fuentes activas{" "}
                <b>
                  {connections.filter((c) => c.enabled).length}/
                  {connections.length}
                </b>
              </p>
              {connections.map((c) => (
                <p key={c.source}>
                  {c.source}{" "}
                  <span className={c.enabled ? "on" : "off"}>
                    {c.enabled ? "Activa" : "Inactiva"}
                  </span>
                </p>
              ))}
            </section>
          </Navigation>
          <div className="account">
            <Demo />
            <Theme />
            <span className="profile">
              <span className="avatar" aria-hidden="true" title={roles[role]}>
                {roles[role][0]}
              </span>
              <span>{role === "admin" ? "Admin" : roles[role]}</span>
            </span>
            <form action={signOut}>
              <button aria-label={es.logout} title={es.logout}>
                <LogOut size={18} />
              </button>
            </form>
          </div>
        </div>
      </header>
      <main
        className={view === "overview" ? "dashboard overview" : "dashboard"}
      >
        <div className="heading">
          <div>
            <div className="titleRow">
              <h1 id="content" tabIndex={-1}>
                {title}
              </h1>
            </div>
            {dated && (
              <p>
                <ArrowLeftRight size={14} />
                Comparado con el {s.comparison}
              </p>
            )}
          </div>
          {result.apis && (
            <AddIntegration availability={result.apis.availability} />
          )}
          {dated && (
            <div className="tools">
              <Dates period={period} view={view} />
              <Export links={links} />
            </div>
          )}
        </div>
        {dated && s.warnings.length > 0 && (
          <div className="warning">
            <TriangleAlert size={18} />
            Informe parcial · {s.warnings.join(" · ")}
          </div>
        )}

        {view === "overview" && (
          <>
            <Indicators metrics={s.metrics.slice(0, 4)} />
            <div className="overviewCharts">
              <Trend data={s} view={view} />
              <ChannelRing data={s} />
            </div>
            <div className="tables">
              {pages}
              {campaigns}
            </div>
          </>
        )}
        {view === "channels" && (
          <>
            <Trend data={s} view={view} />
            <div className="detailsRow">
              <Detail
                data={s}
                daily={result.daily}
                tables={{
                  channels: (
                    <Breakdown
                      title={es.acquisition}
                      unit={es.sessions}
                      rows={s.channels}
                    />
                  ),
                  pages,
                  campaigns,
                }}
              />
              <Channels data={s} />
            </div>
          </>
        )}
        {view === "reports" && (
          <section className="panel">
            <h2>
              Informe {period.kind === "week" ? "semanal" : "mensual"} ·{" "}
              {s.dates}
            </h2>
            <p className="my-4" role="status">
              {links.length
                ? params.done
                  ? "Informe generado."
                  : "Disponible para descargar."
                : "Sin informe para esta selección."}
            </p>
            <div
              className="scroll"
              tabIndex={0}
              role="region"
              aria-label="Indicadores"
            >
              <table>
                <caption className="sr-only">Resumen del informe</caption>
                <thead>
                  <tr>
                    {[
                      "Indicador",
                      es.source,
                      es.current,
                      es.previous,
                      es.change,
                      "Días",
                      "Actualizado (Madrid)",
                    ].map((t) => (
                      <th key={t} scope="col">
                        {t}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {s.metrics.map((m) => (
                    <tr key={m.key}>
                      <th scope="row">{m.title}</th>
                      <td>{m.source}</td>
                      <td>{format(m.current, m.rate)}</td>
                      <td>{format(m.previous, m.rate)}</td>
                      <td>{m.delta}</td>
                      <td>{m.coverage}</td>
                      <td>{m.updated}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {role !== "reader" && (
              <form method="post" action="/api/generate">
                <input type="hidden" name="period" value={period.key} />
                <button className="primary mt-6">{es.generate}</button>
              </form>
            )}
          </section>
        )}
        {view === "integrations" && (
          <Integrations
            admin={role === "admin"}
            connections={connections}
            manual={result.manual}
            apis={result.apis}
            saved={params.saved}
          />
        )}
        {view === "admin" && (
          <section className="panel">
            <h2>Permisos del equipo</h2>
            <p className="my-4">
              Tu rol es {roles[role]}. Las invitaciones de prueba se gestionan
              con el script local.
            </p>
            {Object.values(roles).map((r, i) => (
              <p key={r} className="py-3 border-t border-slate-200">
                <b>{r}</b> ·{" "}
                {
                  [
                    "Consultar y descargar",
                    "Generar informes",
                    "Generar informes y gestionar plantillas cuando estén disponibles",
                    "Gestionar accesos y conexiones",
                  ][i]
                }
              </p>
            ))}
            <Link className="secondary mt-4" href="/?view=integrations">
              Gestionar conexiones
            </Link>
          </section>
        )}
      </main>
      <LegalFooter />
    </div>
  );
}

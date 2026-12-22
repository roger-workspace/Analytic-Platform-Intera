import { Navigation } from "@/components/Navigation";
import { Integrations, AddIntegration } from "@/components/Integrations";
import type { Integration } from "@/manual";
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
import { Indicators, Trend, Channels } from "@/components/Charts";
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
    const { summary, connections } = await querySummary(c, period);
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
    const manual =
      params.view === "integrations" && user.role === "admin"
        ? (
            await c.query<Integration>(
              "select id,name,provider,readings from manual_integrations where org='demo' order by updated_at desc",
            )
          ).rows
        : [];
    return { summary, connections, role: user.role, links, manual };
  });
  if (!result) redirect("/acceso");
  const { summary: s, role, links, connections } = result;
  const items = nav.filter((n) => n[0] !== "admin" || role === "admin");
  const [view, title] = items.find((n) => n[0] === params.view) ?? nav[0];
  const dated = ["overview", "reports", "channels"].includes(view);
  return (
    <>
      <header>
        <a className="skip" href="#content">
          {es.skip}
        </a>
        <div className="shell top">
          <Brand />
          <Navigation>
            {items.map(([id, text, Icon]) => (
              <a
                key={id}
                href={"/?view=" + id + "&period=" + period.key}
                aria-current={id === view ? "page" : undefined}
              >
                <Icon size={17} />
                {text}
              </a>
            ))}
          </Navigation>
          <div className="account">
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
      <main className="shell dashboard">
        <div className="heading">
          <div>
            <div className="titleRow">
              <h1 id="content" tabIndex={-1}>
                {title}
              </h1>
              <Demo />
            </div>
            {dated && (
              <p>
                <ArrowLeftRight size={14} />
                Comparado con el {s.comparison}
              </p>
            )}
          </div>
          {view === "integrations" && role === "admin" && <AddIntegration />}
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
            <Indicators metrics={s.metrics} />
            <div className="charts">
              <Trend data={s} />
              <Channels data={s} />
            </div>
            <div className="tables">
              <Breakdown title={es.pages} unit={es.sessions} rows={s.pages} />
              <Breakdown
                title={es.campaigns}
                unit="Entregas"
                rows={s.campaigns}
              />
            </div>
          </>
        )}
        {view === "channels" && (
          <>
            <Breakdown
              title={es.acquisition}
              unit={es.sessions}
              rows={s.channels}
            />
            <Trend data={s} />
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
    </>
  );
}

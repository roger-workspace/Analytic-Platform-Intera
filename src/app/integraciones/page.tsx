import Link from "next/link";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  Clock3,
  ShieldCheck,
  Database,
  Download,
} from "lucide-react";
import { LegalFooter } from "@/components/LegalFooter";
import { Brand } from "@/components/Brand";
import { Theme } from "@/components/Theme";
import { catalog, providers, dayIn } from "@/server/connectors/live/model";
import { display } from "@/server/connectors/live/report";
import { load, previewEnabled } from "./access";
import { Refresh } from "./Refresh";
import "./live.css";

export const metadata = { title: "Integraciones | INTERA" };
export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; kind?: string }>;
}) {
  if (!previewEnabled()) notFound();
  const query = await searchParams;
  const report = await load(query.date, query.kind);
  if (!report) redirect("/");
  const { period: p, sources } = report;
  const ready = sources.some((s) =>
    s.readings.some((m) => m.current.coverage > 0),
  );
  const params = new URLSearchParams({ kind: p.kind, date: p.start });
  return (
    <div className="liveHub">
      <header>
        <Brand />
        <Link href="/?view=integrations" prefetch={false}>
          <ArrowLeft size={16} />
          Volver a la demo
        </Link>
        <Theme />
      </header>
      <main>
        <div className="liveTitle">
          <h1>Integraciones</h1>
          <span>
            <ShieldCheck size={16} />
            Solo lectura
          </span>
        </div>
        <p>
          Espacio independiente para fuentes autorizadas. Los datos de
          demostración y los CSV de prueba quedan fuera de esta vista.
        </p>
        <div className="liveGrid">
          {providers.map((provider) => {
            const spec = catalog[provider],
              source = sources.find((s) => s.provider === provider);
            return (
              <article className="panel" key={provider}>
                <div className="liveSource">
                  <span className="providerMark">
                    <Image
                      unoptimized
                      src={"/brands/" + spec.icon}
                      alt=""
                      width={28}
                      height={28}
                    />
                  </span>
                  <div>
                    <h2>{spec.title}</h2>
                    <p>{spec.auth}</p>
                  </div>
                </div>
                <p>{spec.label}</p>
                <strong
                  className={
                    source?.note === "Sincronizada"
                      ? "positive"
                      : source
                        ? "negative"
                        : ""
                  }
                >
                  {source?.note ?? "Sin conexión autorizada"}
                </strong>
                {source && (
                  <p>
                    Última carga válida {source.success ?? "N/D"} · Datos hasta{" "}
                    {source.through ?? "N/D"} · {spec.zone}
                  </p>
                )}
                {source?.status === "partial" && (
                  <p>
                    Faltan {source.missing} días en la última consulta. Se
                    conservan las lecturas anteriores disponibles.
                  </p>
                )}
              </article>
            );
          })}
        </div>
        <Refresh />
        {!sources.length ? (
          <section className="panel liveEmpty">
            <Database size={30} />
            <h2>Sin datos reales todavía</h2>
            <p>
              Cuando se autorice una cuenta y termine la primera sincronización,
              aquí aparecerán sus métricas, la cobertura por fecha y las
              descargas.
            </p>
            <span>
              <Clock3 size={15} />
              Actualización diaria prevista a las 09:00 de Madrid. Desactivada.
            </span>
          </section>
        ) : (
          <>
            <section className="panel">
              <form className="liveDates" method="get">
                <label>
                  Periodo
                  <select name="kind" defaultValue={p.kind}>
                    <option value="week">Semana</option>
                    <option value="month">Mes</option>
                  </select>
                </label>
                <label>
                  Fecha del periodo
                  <input
                    type="date"
                    name="date"
                    min="2001-01-01"
                    max={dayIn(new Date(), "Europe/Madrid")}
                    defaultValue={p.start}
                    required
                  />
                </label>
                <button className="primary">Consultar</button>
              </form>
              <div className="liveTitle">
                <h2>{report.dates}</h2>
                {ready && (
                  <form method="post" className="liveDownloads">
                    {["pdf", "xlsx"].map((f) => (
                      <button
                        key={f}
                        formAction={
                          "/integraciones/exportar?" + params + "&format=" + f
                        }
                        className="secondary"
                      >
                        <Download size={15} />
                        {f === "pdf" ? "PDF" : "Excel"}
                      </button>
                    ))}
                  </form>
                )}
              </div>
              <p>
                Comparado con {report.before}. Las cifras parciales incluyen
                solo los días disponibles. N/D indica datos no disponibles.
              </p>
            </section>
            {sources.map((s) => {
              const spec = catalog[s.provider];
              return (
                <section className="panel" key={s.provider}>
                  <h2>{spec.title}</h2>
                  {s.provider === "brevo" && (
                    <p>
                      Resultados acumulados de campañas por fecha de envío en
                      UTC.
                    </p>
                  )}
                  <div className="liveGrid">
                    {s.readings.map((m) => {
                      const max = Math.max(
                        1,
                        ...m.current.daily.map((n) => n ?? 0),
                      );
                      return (
                        <article key={m.name}>
                          <h3>{m.name}</h3>
                          <strong>
                            {display(m.current.value, m.rate)}
                          </strong>{" "}
                          {m.delta}
                          <p>
                            Anterior {display(m.prior.value, m.rate)} ·
                            Cobertura {m.current.coverage}/{p.days.length} días
                          </p>
                          {!m.complete && <p>Comparación incompleta</p>}
                          {m.alert && (
                            <p className="negative">
                              Caída de al menos un 20 %
                            </p>
                          )}
                          <div className="liveBars" aria-hidden="true">
                            {m.current.daily.map((n, i) => (
                              <i
                                key={i}
                                title={p.days[i] + " · " + display(n, m.rate)}
                                style={{
                                  height: ((n ?? 0) / max) * 100 + "%",
                                  opacity: n === null ? 0 : n === 0 ? 0.35 : 1,
                                }}
                              />
                            ))}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  <details>
                    <summary>Datos diarios de {spec.title}</summary>
                    <div
                      tabIndex={0}
                      role="region"
                      aria-label={"Datos diarios de " + spec.title}
                      className="scroll"
                    >
                      <table>
                        <caption className="sr-only">{spec.title}</caption>
                        <thead>
                          <tr>
                            <th scope="col">Fecha</th>
                            {s.readings.map((m) => (
                              <th key={m.name} scope="col">
                                {m.name}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {p.days.map((d, i) => (
                            <tr key={d}>
                              <th scope="row">{d}</th>
                              {s.readings.map((m) => (
                                <td key={m.name}>
                                  {display(m.current.daily[i], m.rate)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                </section>
              );
            })}
          </>
        )}
      </main>
      <LegalFooter />
    </div>
  );
}

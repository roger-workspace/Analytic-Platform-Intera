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

export const metadata = { title: "Live dashboard | INTERA" };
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
          Back to demo
        </Link>
        <Theme />
      </header>
      <main>
        <div className="liveTitle">
          <h1>Integrations</h1>
          <span>
            <ShieldCheck size={16} />
            Read only
          </span>
        </div>
        <p>
          Only approved accounts appear here. Demo data and CSV uploads stay separate.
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
                    source?.note === "Synced"
                      ? "positive"
                      : source
                        ? "negative"
                        : ""
                  }
                >
                  {source?.note ?? "No authorized connection"}
                </strong>
                {source && (
                  <p>
                    Last successful sync {source.success ?? "N/A"} · Data through{" "}
                    {source.through ?? "N/A"} · {spec.zone}
                  </p>
                )}
                {source?.status === "partial" && (
                  <p>
                    Missing {source.missing} days in the latest sync. Previous readings have been retained.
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
            <h2>No live data yet</h2>
            <p>
              After you authorize an account and the first sync completes, you will see its metrics, daily coverage and downloads here.
            </p>
            <span>
              <Clock3 size={15} />
              Daily sync at 09:00 Madrid time is off.
            </span>
          </section>
        ) : (
          <>
            <section className="panel">
              <form className="liveDates" method="get">
                <label>
                  Period
                  <select name="kind" defaultValue={p.kind}>
                    <option value="week">Week</option>
                    <option value="month">Month</option>
                  </select>
                </label>
                <label>
                  Period date
                  <input
                    type="date"
                    name="date"
                    min="2001-01-01"
                    max={dayIn(new Date(), "Europe/Madrid")}
                    defaultValue={p.start}
                    required
                  />
                </label>
                <button className="primary">Apply</button>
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
                Compared with {report.before}. Las cifras parciales incluyen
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
                      Cumulative campaign results by send date in UTC.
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
                            Previous {display(m.prior.value, m.rate)} · Coverage {m.current.coverage}/{p.days.length} days
                          </p>
                          {!m.complete && <p>Incomplete comparison</p>}
                          {m.alert && (
                            <p className="negative">
                              Down at least 20%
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
                    <summary>Daily data for {spec.title}</summary>
                    <div
                      tabIndex={0}
                      role="region"
                      aria-label={"Daily data for " + spec.title}
                      className="scroll"
                    >
                      <table>
                        <caption className="sr-only">{spec.title}</caption>
                        <thead>
                          <tr>
                            <th scope="col">Date</th>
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

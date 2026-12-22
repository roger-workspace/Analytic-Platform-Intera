"use client";
import { useState, type ReactNode } from "react";
import {
  ChartColumn,
  Table2,
  File,
  Mail,
  ChartNoAxesCombined,
} from "lucide-react";
import { format, type Summary } from "@/server/metrics";
import { label } from "@/server/periods";
import { es } from "@/messages";

const groups = {
  channels: {
    title: "Adquisición",
    icon: ChartNoAxesCombined,
    unit: es.sessions,
  },
  pages: { title: es.pages, icon: File, unit: es.sessions },
  campaigns: { title: es.campaigns, icon: Mail, unit: "Entregas" },
};
type Group = keyof typeof groups;
export function Detail({
  data,
  daily,
  tables,
}: {
  data: Summary;
  daily: Record<Group, (number | null)[][]>;
  tables: Record<Group, ReactNode>;
}) {
  const [group, select] = useState<Group>("channels");
  const [table, toggle] = useState(false);
  const { icon: Icon, unit } = groups[group];
  const rows = data[group];
  const dates = data.period.days;
  return (
    <section className="tables">
      <div className="tabStrip">
        <div role="group" aria-label="Desglose">
          {(Object.keys(groups) as Group[]).map((id) => (
            <button
              key={id}
              aria-pressed={group === id}
              onClick={() => select(id)}
            >
              {groups[id].title}
            </button>
          ))}
        </div>
        <button
          className="miniButton"
          aria-label={
            table ? "Ver gráficos de detalle" : "Ver tabla de detalle"
          }
          title={table ? "Ver gráficos" : "Ver tabla"}
          onClick={() => toggle(!table)}
        >
          {table ? <ChartColumn size={17} /> : <Table2 size={17} />}
        </button>
      </div>
      {table ? (
        tables[group]
      ) : (
        <div className="detailGrid">
          {rows.map((row, i) => {
            const values = daily[group][i];
            const max = Math.max(1, ...values.map((v) => v ?? 0));
            return (
              <article key={row.name} className="detailCard">
                <h3>
                  <Icon size={15} />
                  {row.name === "/" ? "Inicio (/)" : row.name}
                </h3>
                <div className="detailCount">
                  <span>
                    <i />
                    {format(row.current)} {unit.toLowerCase()}
                  </span>
                  <span
                    className={
                      row.delta.startsWith("-") ? "negative" : "positive"
                    }
                  >
                    {row.delta}
                  </span>
                </div>
                <div className="barlets" aria-hidden="true">
                  {values.map((v, k) => (
                    <i
                      key={k}
                      title={label(dates[k], false) + " · " + format(v)}
                      style={{
                        height: ((v ?? 0) / max) * 100 + "%",
                        opacity: v === null ? 0 : v === 0 ? 0.25 : 1,
                      }}
                    />
                  ))}
                </div>
                <div className="endpoints">
                  <span>{label(dates[0], false)}</span>
                  <span>{label(dates.at(-1)!, false)}</span>
                </div>
                <details className="detailData">
                  <summary>Datos diarios</summary>
                  <div
                    className="scroll"
                    tabIndex={0}
                    role="region"
                    aria-label={"Datos diarios de " + row.name}
                  >
                    <table>
                      <caption className="sr-only">{row.name}</caption>
                      <thead>
                        <tr>
                          <th scope="col">Fecha</th>
                          <th scope="col">{unit}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {values.map((v, k) => (
                          <tr key={k}>
                            <th scope="row">{label(dates[k])}</th>
                            <td>{format(v)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </article>
            );
          })}
          {!rows.length && <p>{es.noData}</p>}
        </div>
      )}
    </section>
  );
}

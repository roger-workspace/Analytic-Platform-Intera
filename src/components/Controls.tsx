"use client";
import { es } from "../messages";
import { useRef, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  Download,
  FileText,
  FileSpreadsheet,
  X,
} from "lucide-react";
import { choices, interval } from "@/server/periods";
import type { Period } from "@/server/metrics";
export function Dates({ period, view }: { period: Period; view: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, set] = useState(period.kind);
  const options = choices.filter((p) => p.kind === kind);
  return (
    <>
      <button className="secondary" onClick={() => dialog.current?.showModal()}>
        <CalendarDays size={17} />
        {interval(period.days)}
        <ChevronDown size={15} />
      </button>
      <dialog ref={dialog} aria-labelledby="dateTitle">
        <form method="get">
          <div className="flex items-center justify-between">
            <h2 id="dateTitle">{es.selectPeriod}</h2>
            <button
              type="button"
              aria-label={es.close}
              onClick={() => dialog.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          <input type="hidden" name="view" value={view} />
          <div className="switcher">
            {(["week", "month"] as const).map((k) => (
              <button
                type="button"
                key={k}
                onClick={() => set(k)}
                aria-pressed={kind === k}
              >
                {k === "week" ? es.week : es.month}
              </button>
            ))}
          </div>
          <label htmlFor="period">{es.period}</label>
          <select
            name="period"
            id="period"
            key={kind}
            defaultValue={period.kind === kind ? period.key : options[0].key}
          >
            {options.map((p) => (
              <option key={p.key} value={p.key}>
                {interval(p.days)}
              </option>
            ))}
          </select>
          <button className="primary w-full mt-5">{es.apply}</button>
        </form>
      </dialog>
    </>
  );
}
export function Export({ links }: { links: string[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="primary" onClick={() => ref.current?.showModal()}>
        <Download size={17} />
        {es.export}
        <ChevronDown size={15} />
      </button>
      <dialog ref={ref} aria-labelledby="exportTitle">
        <div className="flex items-center justify-between mb-5">
          <h2 id="exportTitle">{es.exportTitle}</h2>
          <button aria-label={es.close} onClick={() => ref.current?.close()}>
            <X size={20} />
          </button>
        </div>
        {links.length ? (
          <>
            <a className="secondary w-full mb-3" href={links[0]} download>
              <FileText size={17} />
              {es.downloadPdf}
            </a>
            <a className="secondary w-full" href={links[1]} download>
              <FileSpreadsheet size={17} />
              {es.downloadExcel}
            </a>
            <p className="mt-4">
              Enlaces válidos durante 15 minutos. Actualiza la página para
              renovarlos.
            </p>
          </>
        ) : (
          <p>
            No hay un informe autorizado para estos datos. Solicita a Dirección
            que lo genere en Informes.
          </p>
        )}
      </dialog>
    </>
  );
}

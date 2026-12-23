"use client";
import { t } from "../messages";
import { useRef } from "react";
import {
  ChevronDown,
  Download,
  FileText,
  FileSpreadsheet,
  X,
} from "lucide-react";
export function Export({ links }: { links: string[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button className="primary" onClick={() => ref.current?.showModal()}>
        <Download size={17} />
        {t("export")}
        <ChevronDown size={15} />
      </button>
      <dialog ref={ref} aria-labelledby="exportTitle">
        <div className="flex items-center justify-between mb-5">
          <h2 id="exportTitle">{t("exportTitle")}</h2>
          <button aria-label={t("close")} onClick={() => ref.current?.close()}>
            <X size={20} />
          </button>
        </div>
        {links.length ? (
          <>
            <a className="secondary w-full mb-3" href={links[0]} download>
              <FileText size={17} />
              {t("downloadPdf")}
            </a>
            <a className="secondary w-full" href={links[1]} download>
              <FileSpreadsheet size={17} />
              {t("downloadExcel")}
            </a>
            <p className="mt-4">
              Links expire in 15 minutes. Refresh the page to renew them.
            </p>
          </>
        ) : (
          <p>
            No approved report is available. Ask a director to generate one in
            Reports.
          </p>
        )}
      </dialog>
    </>
  );
}

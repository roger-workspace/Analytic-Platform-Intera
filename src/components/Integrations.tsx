"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import {
  Plus,
  X,
  Download,
  FileUp,
  Trash2,
  ArrowRight,
  Blocks,
  BookOpen,
  Table2,
} from "lucide-react";
import { es } from "@/messages";
import {
  providers,
  fields,
  parseCSV,
  maxBytes,
  template,
  type Integration,
  type Reading,
} from "@/manual";

const marks: Record<string, string> = {
  GA4: "analytics.svg",
  "Google Analytics 4": "analytics.svg",
  "Search Console": "search-console.png",
  Brevo: "brevo.svg",
  LinkedIn: "linkedin.svg",
  Webflow: "webflow.png",
  YouTube: "youtube.png",
  "Google Ads": "ads.png",
};
function ProviderMark({ name }: { name: string }) {
  const src = marks[name];
  return (
    <span className="providerMark">
      {src ? (
        <Image
          alt=""
          width={32}
          height={32}
          unoptimized
          src={"/brands/" + src}
        />
      ) : (
        <Blocks size={25} />
      )}
    </span>
  );
}

function Preview({ rows }: { rows: Reading[] }) {
  return (
    <div
      className="scroll"
      tabIndex={0}
      role="region"
      aria-label="Valores importados"
    >
      <table>
        <caption className="sr-only">Datos diarios</caption>
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Métrica</th>
            <th scope="col">Valor</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.date + row.metric}>
              <th scope="row">{row.date}</th>
              <td>{row.metric}</td>
              <td>{row.value.toLocaleString("es-ES")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
type Action = "create" | "import" | "delete";
function Editor({ action, record }: { action: Action; record?: Integration }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [intro, setIntro] = useState(false);
  const [csv, setCSV] = useState("");
  const [preview, setPreview] = useState<Reading[]>([]);
  const [error, setError] = useState("");
  const [invalidFile, setInvalid] = useState(false);
  const [pending, setPending] = useState(false);
  const creating = action === "create",
    deleting = action === "delete";
  const title = creating
    ? es.addIntegration
    : deleting
      ? "Eliminar integración"
      : "Importar CSV";
  const Icon = creating ? Plus : deleting ? Trash2 : FileUp;
  const heading = action + (record?.id ?? "");
  function open() {
    setIntro(creating);
    setError("");
    setInvalid(false);
    setCSV("");
    setPreview([]);
    ref.current?.querySelector("form")?.reset();
    ref.current?.showModal();
  }
  async function load(file?: File) {
    setCSV("");
    setPreview([]);
    setError("");
    setInvalid(false);
    if (!file) return;
    setPending(true);
    try {
      if (file.size > maxBytes) throw Error("Elige un CSV de hasta 64 KB.");
      const text = await file.text();
      setPreview(parseCSV(text));
      setCSV(text);
    } catch (e) {
      setError((e as Error).message);
      setInvalid(true);
    } finally {
      setPending(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || invalidFile) return;
    const data = new FormData(event.currentTarget);
    data.set("action", action);
    if (record) data.set("id", record.id);
    data.set("csv", csv);
    setPending(true);
    try {
      const response = await fetch("/api/manual", {
        method: "POST",
        body: data,
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      ref.current?.close();
      setPending(false);
      const url = "/?view=integrations&saved=" + action;
      if (location.pathname + location.search === url) router.refresh();
      else router.replace(url, { scroll: false });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo guardar. Vuelve a intentarlo.",
      );
      setPending(false);
    }
  }
  return (
    <>
      <button
        className={creating ? "primary" : "secondary"}
        type="button"
        aria-haspopup="dialog"
        aria-label={record ? title + " de " + record.name : undefined}
        onClick={open}
      >
        <Icon size={16} />
        {creating ? title : deleting ? "Eliminar" : title}
      </button>
      <dialog
        className="manualDialog"
        aria-labelledby={heading}
        ref={ref}
        onCancel={(event) => {
          if (pending) event.preventDefault();
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 tabIndex={-1} id={heading}>
            {title}
          </h2>
          <button
            disabled={pending}
            type="button"
            aria-label={es.close}
            onClick={() => ref.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        {intro ? (
          <div className="introSteps">
            <p>Antes de empezar</p>
            <ol>
              <li>
                Elige la plataforma y un nombre que te ayude a reconocer la
                cuenta.
              </li>
              <li>
                Si tienes datos diarios, prepara un CSV con la plantilla.
                También puedes añadirlos después.
              </li>
              <li>
                Revisa la vista previa y guarda. Podrás consultar los datos en
                Integraciones.
              </li>
            </ol>
            <p className="hint">
              Usa datos de prueba sin información personal ni claves. La carga
              es local y no inicia una sincronización automática.
            </p>
            <div className="formActions">
              <Sample />
              <button
                type="button"
                className="primary"
                onClick={() => {
                  setIntro(false);
                  ref.current?.querySelector("h2")?.focus();
                }}
              >
                Continuar <ArrowRight size={16} />
              </button>
            </div>
          </div>
        ) : (
          <form
            key={heading}
            method="post"
            action="/api/manual"
            onSubmit={submit}
            aria-labelledby={heading}
          >
            {creating ? (
              <>
                <label htmlFor="manual-provider">Plataforma</label>
                <select
                  required
                  name="provider"
                  id="manual-provider"
                  defaultValue=""
                >
                  <option value="" disabled>
                    Selecciona una fuente
                  </option>
                  {providers.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
                <label htmlFor="manual-name">Nombre de la integración</label>
                <span id="name-hint">
                  Por ejemplo, LinkedIn España. No introduzcas credenciales.
                </span>
                <input
                  id="manual-name"
                  name="name"
                  autoComplete="off"
                  required
                  minLength={2}
                  maxLength={70}
                  aria-describedby="name-hint"
                  type="text"
                />
              </>
            ) : (
              <p className="mt-4">
                <strong>{record?.name}</strong> · {record?.provider}
              </p>
            )}
            {deleting ? (
              <p className="my-4">
                Se eliminará esta integración y sus datos locales. Esta acción
                no se puede deshacer.
              </p>
            ) : (
              <>
                <label htmlFor={heading + "-file"}>
                  Archivo CSV {creating ? "(opcional)" : ""}
                </label>
                <span id={heading + "-hint"}>
                  Hasta 500 filas y 64 KB. Usa un recuento diario por métrica.
                </span>
                <input
                  type="file"
                  id={heading + "-file"}
                  accept=".csv,text/csv"
                  required={!creating}
                  disabled={pending}
                  aria-invalid={invalidFile}
                  aria-describedby={
                    heading +
                    "-hint" +
                    (invalidFile ? " " + heading + "-error" : "")
                  }
                  onChange={(e) => load(e.target.files?.[0])}
                />
                <details className="format">
                  <summary>Formato y plantilla</summary>
                  <p>
                    Guarda el archivo en UTF-8. Separa las columnas con comas o
                    puntos y coma. Pon la fecha en formato AAAA-MM-DD y un valor
                    entero de cero o más.
                  </p>
                  <p>Métricas admitidas</p>
                  <p>{fields.join(", ")}.</p>
                  <Sample />
                </details>
                {preview.length > 0 && (
                  <>
                    <h3>Vista previa · {rowCount(preview.length)}</h3>
                    <Preview rows={preview} />
                  </>
                )}
                {action === "import" && !!record?.readings.length && (
                  <p className="warning">
                    Al guardar se sustituirán los datos anteriores (
                    {rowCount(record.readings.length)}).
                  </p>
                )}
              </>
            )}
            {error && (
              <p role="alert" id={heading + "-error"}>
                {error}
              </p>
            )}
            <div className="formActions">
              <button
                className="secondary"
                type="button"
                disabled={pending}
                onClick={() => ref.current?.close()}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className={deleting ? "primary remove" : "primary"}
                disabled={pending || invalidFile}
              >
                {pending
                  ? "Procesando…"
                  : deleting
                    ? "Confirmar eliminación"
                    : creating
                      ? "Guardar integración"
                      : "Guardar datos"}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
function Sample() {
  return (
    <a
      className="secondary"
      download="intera-plantilla.csv"
      href={"data:text/csv;charset=utf-8," + encodeURIComponent(template)}
    >
      <Download size={16} />
      Descargar plantilla
    </a>
  );
}
export function AddIntegration() {
  return <Editor action="create" />;
}
type Connection = { source: string; enabled: boolean };
function rowCount(count: number) {
  return count === 1 ? "1 fila" : count + " filas";
}
export function Integrations({
  connections,
  manual,
  admin,
  saved,
}: {
  connections: Connection[];
  manual: Integration[];
  admin: boolean;
  saved?: string;
}) {
  const messages: Record<string, string> = {
    create: "Integración guardada.",
    import: "Datos actualizados.",
    delete: "Integración eliminada.",
  };
  return (
    <div className="integrations">
      {admin && saved && Object.hasOwn(messages, saved) && (
        <p role="status" className="hint">
          {messages[saved]}
        </p>
      )}
      {admin && (
        <section className="panel guide">
          <div className="icon">
            <BookOpen size={22} />
          </div>
          <div>
            <h2>Cómo añadir una integración</h2>
            <p>
              Elige una fuente, ponle un nombre y añade un CSV ahora o más
              adelante. Los datos se consultan aquí y se mantienen separados del
              resumen de demostración.
            </p>
          </div>
          <Sample />
        </section>
      )}
      {admin && manual.length > 0 && (
        <section>
          <h2>{es.manual}</h2>
          {manual.map((r) => (
            <article key={r.id} className="panel manualItem">
              <div className="flex flex-wrap gap-3 items-center justify-between">
                <div className="sourceTitle">
                  <ProviderMark name={r.provider} />
                  <div>
                    <h3>{r.name}</h3>
                    <p>
                      {r.provider} ·{" "}
                      {r.readings.length
                        ? rowCount(r.readings.length)
                        : "Pendiente de datos"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Editor action="import" record={r} />
                  <Editor action="delete" record={r} />
                </div>
              </div>
              {!!r.readings.length && (
                <details>
                  <summary>
                    <Table2 size={16} />
                    Ver datos
                  </summary>
                  <Preview rows={r.readings} />
                </details>
              )}
            </article>
          ))}
        </section>
      )}
      <section>
        <h2>Fuentes de demostración</h2>
        <div className="sourceList">
          {connections.map((r) => {
            return (
              <article className="panel sourceCard" key={r.source}>
                <div className="flex gap-3 items-center">
                  <ProviderMark name={r.source} />
                  <h3>
                    {r.source === "GA4" ? "Google Analytics 4" : r.source}
                  </h3>
                </div>
                <p className={r.enabled ? "connected" : ""}>
                  {r.enabled ? "Conectado" : "Sin conectar"} · Simulación local
                </p>
                {admin && (
                  <form
                    method="post"
                    action="/api/connections"
                    aria-label={r.source}
                  >
                    <input type="hidden" name="source" value={r.source} />
                    <button
                      name="enabled"
                      value={String(!r.enabled)}
                      className="secondary"
                    >
                      {r.enabled ? "Desconectar" : "Conectar"}
                    </button>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}

"use client";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import {
  Plus,
  Cable,
  KeyRound,
  X,
  Download,
  FileUp,
  Trash2,
  ArrowRight,
  Blocks,
  BookOpen,
  Table2,
} from "lucide-react";
import { ApiFields, Credential } from "./ApiFields";
import {
  apiProviders,
  authNames,
  type ApiIntegration,
  type ApiAvailability,
} from "@/api-integrations";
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
type EditorProps =
  | { action: "create"; availability: ApiAvailability; record?: never }
  | { action: "import" | "delete"; record: Integration; availability?: never }
  | {
      action: "replace" | "delete";
      record: ApiIntegration;
      availability?: never;
    };
function Editor({ action, record, availability }: EditorProps) {
  const apiRecord = record && "auth" in record ? record : null;
  const [useApi, setUseApi] = useState(false);
  const api = !!apiRecord || useApi;
  const endpoint = api ? "/api/integrations" : "/api/manual";
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [intro, setIntro] = useState(action === "create");
  const [opened, setOpened] = useState(false);
  const [csv, setCSV] = useState("");
  const [preview, setPreview] = useState<Reading[]>([]);
  const [error, setError] = useState("");
  const [invalidFile, setInvalid] = useState(false);
  const [pending, setPending] = useState(false);
  const creating = action === "create",
    deleting = action === "delete";
  const title = creating
    ? !intro && api
      ? "Configurar API"
      : es.addIntegration
    : deleting
      ? "Eliminar integración"
      : apiRecord
        ? "Cambiar credencial"
        : "Importar CSV";
  const Icon = creating
    ? Plus
    : deleting
      ? Trash2
      : apiRecord
        ? KeyRound
        : FileUp;
  const heading = action + (record?.id ?? "");
  function open() {
    setOpened(true);
    setUseApi(false);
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
    if (!api) data.set("csv", csv);
    setError("");
    setPending(true);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        body: data,
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      ref.current?.close();
      setPending(false);
      const url = "/?view=integrations&saved=" + (api ? "api-" : "") + action;
      if (location.pathname + location.search === url) router.refresh();
      else router.replace(url, { scroll: false });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo guardar. Vuelve a intentarlo.",
      );
      setPending(false);
      requestAnimationFrame(() =>
        ref.current?.querySelector<HTMLElement>('[role="alert"]')?.focus(),
      );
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
        {creating ? es.addIntegration : deleting ? "Eliminar" : title}
      </button>
      <dialog
        className="manualDialog"
        aria-labelledby={heading}
        ref={ref}
        onClose={() => setOpened(false)}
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
        {opened &&
          (intro ? (
            <div className="introSteps">
              <p>Antes de empezar</p>
              <fieldset className="integrationMethod">
                <legend className="sr-only">Método de integración</legend>
                <input
                  type="radio"
                  id="method-csv"
                  className="sr-only"
                  name="method"
                  value="csv"
                  checked={!useApi}
                  onChange={() => setUseApi(false)}
                />
                <label htmlFor="method-csv">
                  <FileUp size={18} />
                  Archivo CSV
                </label>
                <input
                  type="radio"
                  id="method-api"
                  className="sr-only"
                  name="method"
                  value="api"
                  checked={useApi}
                  onChange={() => setUseApi(true)}
                />
                <label htmlFor="method-api">
                  <Cable size={18} />
                  API
                </label>
              </fieldset>
              {api ? (
                <>
                  <ol>
                    <li>
                      Elige Brevo, Google Analytics 4, Search Console u otra
                      plataforma.
                    </li>
                    <li>
                      Para una API personalizada, ten a mano su URL HTTPS y el
                      método de autenticación.
                    </li>
                    <li>
                      Guarda la configuración. Podrás cambiar la credencial o
                      eliminar la API después.
                    </li>
                  </ol>
                  <p className="hint">
                    Usa solo datos y credenciales de prueba. Guardar la API no
                    conecta cuentas ni inicia la sincronización.
                  </p>
                  {availability === "missing" && (
                    <p role="alert">
                      Falta aplicar la migración 003 en este entorno para
                      guardar APIs.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <ol>
                    <li>
                      Elige la plataforma y un nombre para reconocer la cuenta.
                    </li>
                    <li>
                      Prepara un CSV con la plantilla o añade los datos más
                      adelante.
                    </li>
                    <li>
                      Revisa la vista previa y guarda los datos en
                      Integraciones.
                    </li>
                  </ol>
                  <p className="hint">
                    Usa datos de prueba sin información personal ni claves. La
                    carga no inicia una sincronización automática.
                  </p>
                </>
              )}
              <div className="formActions">
                {!api && <Sample />}
                {(!api || availability !== "missing") && (
                  <button
                    type="button"
                    className="primary ml-auto"
                    onClick={() => {
                      setIntro(false);
                      ref.current?.querySelector("h2")?.focus();
                    }}
                  >
                    Continuar <ArrowRight size={16} />
                  </button>
                )}
              </div>
            </div>
          ) : (
            <form
              key={heading}
              method="post"
              action={endpoint}
              onSubmit={submit}
              onInput={api && error ? () => setError("") : undefined}
              aria-labelledby={heading}
            >
              {api ? (
                apiRecord ? (
                  <>
                    <p className="mt-4">
                      <strong>{apiRecord.name}</strong> · {apiRecord.target}
                    </p>
                    {deleting ? (
                      <p className="my-4">
                        Se eliminará la configuración guardada y cualquier
                        credencial asociada. Esta acción no se puede deshacer.
                      </p>
                    ) : (
                      <Credential
                        id={heading + "-credential"}
                        bearer={apiRecord.auth === "bearer"}
                      />
                    )}
                  </>
                ) : (
                  <ApiFields keysEnabled={availability === "ready"} />
                )
              ) : (
                <>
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
                      <label htmlFor="manual-name">
                        Nombre de la integración
                      </label>
                      <span id="name-hint">
                        Por ejemplo, LinkedIn España. No introduzcas
                        credenciales.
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
                      Se eliminará esta integración y sus datos locales. Esta
                      acción no se puede deshacer.
                    </p>
                  ) : (
                    <>
                      <label htmlFor={heading + "-file"}>
                        Archivo CSV {creating ? "(opcional)" : ""}
                      </label>
                      <span id={heading + "-hint"}>
                        Hasta 500 filas y 64 KB. Usa un recuento diario por
                        métrica.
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
                          Guarda el archivo en UTF-8. Separa las columnas con
                          comas o puntos y coma. Pon la fecha en formato
                          AAAA-MM-DD y un valor entero de cero o más.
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
                      {action === "import" && !!record.readings.length && (
                        <p className="warning">
                          Al guardar se sustituirán los datos anteriores (
                          {rowCount(record.readings.length)}).
                        </p>
                      )}
                    </>
                  )}
                </>
              )}
              {error && (
                <p tabIndex={-1} role="alert" id={heading + "-error"}>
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
                      : api
                        ? creating
                          ? "Guardar API"
                          : "Guardar credencial"
                        : creating
                          ? "Guardar integración"
                          : "Guardar datos"}
                </button>
              </div>
            </form>
          ))}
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
export function AddIntegration({
  availability,
}: {
  availability: ApiAvailability;
}) {
  return <Editor action="create" availability={availability} />;
}
type Connection = { source: string; enabled: boolean };
function rowCount(count: number) {
  return count === 1 ? "1 fila" : count + " filas";
}
export function Integrations({
  connections,
  manual,
  apis,
  admin,
  saved,
}: {
  connections: Connection[];
  manual: Integration[];
  apis: { availability: ApiAvailability; items: ApiIntegration[] } | null;
  admin: boolean;
  saved?: string;
}) {
  const messages: Record<string, string> = {
    "api-create": "API guardada. La sincronización sigue desactivada.",
    "api-delete": "Configuración de API eliminada.",
    "api-replace": "Credencial actualizada.",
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
              Importa datos con un archivo CSV o configura la API de una
              plataforma. Ambos métodos se mantienen separados del resumen de
              demostración.
            </p>
          </div>
          <Sample />
        </section>
      )}
      {admin && apis && apis.items.length > 0 && (
        <section>
          <h2>APIs configuradas</h2>
          {apis.items.map((r) => (
            <article key={r.id} className="panel manualItem apiItem">
              <div className="flex flex-wrap gap-3 items-center justify-between">
                <div className="sourceTitle">
                  <ProviderMark name={apiProviders[r.provider]} />
                  <div className="min-w-0">
                    <h3>{r.name}</h3>
                    <p>
                      {r.provider === "custom"
                        ? "API personalizada"
                        : apiProviders[r.provider]}{" "}
                      · {r.target}
                    </p>
                    <p>
                      {authNames[r.auth]}
                      {r.header && " (" + r.header + ")"} ·{" "}
                      {r.auth === "oauth"
                        ? "Autorización pendiente"
                        : "Sin verificar"}{" "}
                      · Sin sincronizar
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {r.auth !== "oauth" && apis.availability === "ready" && (
                    <Editor action="replace" record={r} />
                  )}
                  <Editor action="delete" record={r} />
                </div>
              </div>
            </article>
          ))}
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

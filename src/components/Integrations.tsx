"use client";
import Link from "next/link";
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
import { t } from "@/messages";
import {
  providers,
  fields,
  metricName,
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
export function ProviderMark({ name }: { name: string }) {
  const src = marks[name];
  return (
    <span className="providerMark" aria-hidden="true">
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
      aria-label="Imported values"
    >
      <table>
        <caption className="sr-only">Daily data</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Metric</th>
            <th scope="col">Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.date + row.metric}>
              <th scope="row">{row.date}</th>
              <td>{metricName(row.metric)}</td>
              <td>{row.value.toLocaleString("en-GB")}</td>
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
      ? "Configure API"
      : t("addIntegration")
    : deleting
      ? "Delete integration"
      : apiRecord
        ? "Replace credential"
        : "Import CSV";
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
      if (file.size > maxBytes) throw Error("Choose a CSV file up to 64 KB.");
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
        e instanceof Error ? e.message : "Could not save. Please try again.",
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
        aria-label={record ? title + " for " + record.name : undefined}
        onClick={open}
      >
        <Icon size={16} />
        {creating ? t("addIntegration") : deleting ? "Delete" : title}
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
            aria-label={t("close")}
            onClick={() => ref.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        {opened &&
          (intro ? (
            <div className="introSteps">
              <p>Before you start</p>
              <fieldset className="integrationMethod">
                <legend className="sr-only">Integration method</legend>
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
                  CSV file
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
                      Select Brevo, Google Analytics 4, Search Console or
                      another platform.
                    </li>
                    <li>
                      For a custom API, have the HTTPS URL and authentication
                      method ready.
                    </li>
                    <li>
                      Save the configuration. You can replace the credential or
                      remove the API later.
                    </li>
                  </ol>
                  <p className="hint">
                    Use test data only. Saving a configuration does not connect
                    an account or start a sync.
                  </p>
                  {availability === "missing" && (
                    <p role="alert">
                      Apply migration 003 in this environment to save APIs.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <ol>
                    <li>Choose a platform and a name for the account.</li>
                    <li>Use the CSV template or add data later.</li>
                    <li>
                      Review the preview and save your data in Integrations.
                    </li>
                  </ol>
                  <p className="hint">
                    Use sample data without personal information or credentials.
                    Uploading does not start automatic syncing.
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
                    Continue <ArrowRight size={16} />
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
                        This will permanently delete the saved setup and its
                        associated credential.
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
                      <label htmlFor="manual-provider">Platform</label>
                      <select
                        required
                        name="provider"
                        id="manual-provider"
                        defaultValue=""
                      >
                        <option value="" disabled>
                          Select a source
                        </option>
                        {providers.map((p) => (
                          <option key={p}>{p}</option>
                        ))}
                      </select>
                      <label htmlFor="manual-name">Integration name</label>
                      <span id="name-hint">
                        For example, LinkedIn UK. Do not enter credentials.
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
                      This will permanently delete this integration and its
                      local data.
                    </p>
                  ) : (
                    <>
                      <label htmlFor={heading + "-file"}>
                        CSV file {creating ? "(optional)" : ""}
                      </label>
                      <span id={heading + "-hint"}>
                        Up to 500 rows and 64 KB. Use one daily count per
                        metric.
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
                        <summary>Format and template</summary>
                        <p>
                          Save the file in UTF-8. Separate columns with commas
                          or semicolons. Use YYYY-MM-DD dates and non-negative
                          whole numbers.
                        </p>
                        <p>Supported metrics</p>
                        <p>{fields.join(", ")}.</p>
                        <Sample />
                      </details>
                      {preview.length > 0 && (
                        <>
                          <h3>Preview · {rowCount(preview.length)}</h3>
                          <Preview rows={preview} />
                        </>
                      )}
                      {action === "import" && !!record.readings.length && (
                        <p className="warning">
                          Saving will replace the previous data (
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
                  Cancel
                </button>
                <button
                  type="submit"
                  className={deleting ? "primary remove" : "primary"}
                  disabled={pending || invalidFile}
                >
                  {pending
                    ? "Processing…"
                    : deleting
                      ? "Confirm deletion"
                      : api
                        ? creating
                          ? "Save API"
                          : "Save credential"
                        : creating
                          ? "Save integration"
                          : "Save data"}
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
      download="intera-template.csv"
      href={"data:text/csv;charset=utf-8," + encodeURIComponent(template)}
    >
      <Download size={16} />
      Download template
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
  return count === 1 ? "1 row" : count + " rows";
}
export function Integrations({
  connections,
  manual,
  apis,
  live,
  managed,
  admin,
  saved,
}: {
  connections: Connection[];
  manual: Integration[];
  apis: { availability: ApiAvailability; items: ApiIntegration[] } | null;
  admin: boolean;
  live: boolean;
  managed?: { api_id: string; linked: boolean; pending: boolean }[];
  saved?: string;
}) {
  const messages: Record<string, string> = {
    "api-create": "API saved. Sync remains off.",
    "api-delete": "API configuration deleted.",
    "api-replace": "Credential updated.",
    create: "Integration saved.",
    import: "Data updated.",
    delete: "Integration deleted.",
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
            <h2>How to add an integration</h2>
            <p>
              Import a CSV or save an API configuration. Both are separate from
              the demo overview.
              {live &&
                " Open Live data to authorize approved accounts. Demo credentials are never reused."}
            </p>
          </div>
          <Sample />
        </section>
      )}
      {admin && apis && apis.items.length > 0 && (
        <section>
          <h2>Saved APIs</h2>
          {apis.items.map((r) => {
            const binding = managed?.find((item) => item.api_id === r.id);
            return (
              <article key={r.id} className="panel manualItem apiItem">
                <div className="flex flex-wrap gap-3 items-center justify-between">
                  <div className="sourceTitle">
                    <ProviderMark name={apiProviders[r.provider]} />
                    <div className="min-w-0">
                      <h3>{r.name}</h3>
                      <p>
                        {r.provider === "custom"
                          ? "Custom API"
                          : apiProviders[r.provider]}{" "}
                        · {r.target}
                      </p>
                      <p>
                        {authNames[r.auth]}
                        {r.header && " (" + r.header + ")"} ·{" "}
                        {binding?.linked
                          ? binding.pending
                            ? t("queued")
                            : "Live sync enabled"
                          : r.auth === "oauth"
                            ? "Pending authorization"
                            : "Unverified"}{" "}
                        {!binding?.linked && "· Not synced"}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {live && r.provider !== "custom" && (
                      <Link
                        className="secondary"
                        prefetch={false}
                        href={"/integraciones#" + r.provider}
                      >
                        {binding?.linked
                          ? "Manage sync"
                          : binding
                            ? "Set up live sync"
                            : "Live dashboard"}
                      </Link>
                    )}
                    {!binding?.linked &&
                      r.auth !== "oauth" &&
                      apis.availability === "ready" && (
                        <Editor action="replace" record={r} />
                      )}
                    {!binding?.linked && <Editor action="delete" record={r} />}
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}
      {admin && manual.length > 0 && (
        <section>
          <h2>{t("manual")}</h2>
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
                        : "Awaiting data"}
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
                    View data
                  </summary>
                  <Preview rows={r.readings} />
                </details>
              )}
            </article>
          ))}
        </section>
      )}
      <section>
        <h2>Demo sources</h2>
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
                  {r.enabled ? "Connected" : "Disconnected"} · Simulation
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
                      {r.enabled ? "Disconnect" : "Connect"}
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

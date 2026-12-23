"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ProviderMark } from "./ProviderMark";
import { fields, maxBytes } from "@/manual";
import { dayIn } from "@/server/connectors/live/model";

export type SourceInfo = {
  provider: string;
  name: string;
  revision: string | null;
  keyRevision: string | null;
  account: string;
  through: string;
  updated: string;
  csv: boolean;
};
type Result = { ok: boolean; message: string };
async function request(
  s: SourceInfo,
  action: string,
  extra: { account?: string; csv?: string } = {},
): Promise<Result> {
  try {
    const res = await fetch("/api/dashboard", {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: s.provider,
        revision: s.revision,
        keyRevision: s.keyRevision,
        action,
        ...extra,
      }),
    });
    const data = await res.json();
    return { ok: res.ok, message: data.message };
  } catch {
    return {
      ok: false,
      message: "Could not confirm the update. Reload before trying again.",
    };
  }
}
export function DailyRefresh({ sources }: { sources: SourceInfo[] }) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const running = useRef(false);
  useEffect(() => {
    let disposed = false;
    const update = async () => {
      if (document.hidden || running.current) return;
      const now = new Date();
      const today = dayIn(now, "Europe/Madrid");
      const hour = Number(
        new Intl.DateTimeFormat("en-GB", {
          timeZone: "Europe/Madrid",
          hour: "2-digit",
          hourCycle: "h23",
        }).format(now),
      );
      if (hour < 9) return;
      running.current = true;
      const failed: string[] = [];
      let changed = false;
      try {
        for (const s of sources) {
          if (!s.revision || s.csv || s.updated >= today || disposed) continue;
          setNotice("Refreshing " + s.name + "…");
          const response = await request(s, "refresh");
          if (response.ok) changed = true;
          else failed.push(s.name + " · " + response.message);
        }
        if (!disposed) {
          setNotice(failed.join(" · "));
          if (changed) router.refresh();
        }
      } finally {
        running.current = false;
      }
    };
    const start = window.setTimeout(update, 100);
    const id = window.setInterval(update, 3600000);
    document.addEventListener("visibilitychange", update);
    return () => {
      disposed = true;
      clearTimeout(start);
      clearInterval(id);
      document.removeEventListener("visibilitychange", update);
    };
  }, [router, sources]);
  return notice ? (
    <p className="hint" role="status">
      {notice}
    </p>
  ) : null;
}
function Source({ source: s }: { source: SourceInfo }) {
  const router = useRouter();
  const [busy, send] = useTransition();
  const [result, setResult] = useState<Result | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [filename, setFilename] = useState("");
  const linked = !!s.revision;
  function run(action: string, form?: FormData) {
    setResult(null);
    send(async () => {
      const file = form?.get("csv");
      if (file instanceof File && (!file.size || file.size > maxBytes)) {
        setResult({ ok: false, message: "Choose a CSV file up to 64 KB." });
        return;
      }
      const response = await request(s, action, {
        csv: file instanceof File ? await file.text() : undefined,
        account: String(form?.get("account") ?? ""),
      });
      setResult(response);
      if (response.ok) {
        setConfirm(false);
        router.refresh();
      }
    });
  }
  return (
    <article className="panel feedCard">
      <div className="sourceTitle">
        <ProviderMark name={s.name} />
        <div>
          <h3>{s.name}</h3>
          <p>
            {linked
              ? "Data through " + s.through
              : s.csv
                ? "CSV import"
                : "Not linked to dashboard"}
          </p>
        </div>
      </div>
      {linked && !s.csv && (
        <p>
          {s.account} · Last update {s.updated}
        </p>
      )}
      {!s.csv && !s.keyRevision ? (
        <p>
          Add a {s.name} {s.provider === "brevo" ? "API key" : "access token"}{" "}
          under My API keys to start.
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(
              s.csv ? "upload" : linked ? "refresh" : "connect",
              new FormData(e.currentTarget),
            );
          }}
        >
          {s.csv ? (
            <label className="csvPicker">
              <input
                required
                name="csv"
                type="file"
                accept=".csv,text/csv"
                aria-label={"Choose " + s.name + " CSV file"}
                onChange={(e) => setFilename(e.target.files?.[0]?.name ?? "")}
              />
              <span>Choose CSV file</span>
              <span>{filename || "No file selected"}</span>
            </label>
          ) : !linked && s.provider !== "brevo" ? (
            <label>
              {s.provider === "ga4"
                ? "GA4 property ID"
                : "Search Console property"}
              <input
                name="account"
                required
                maxLength={512}
                placeholder={
                  s.provider === "ga4"
                    ? "Numeric property ID"
                    : "sc-domain:example.com"
                }
              />
            </label>
          ) : null}
          <button className="primary" disabled={busy}>
            {busy
              ? "Syncing…"
              : s.csv
                ? linked
                  ? "Replace CSV"
                  : "Import CSV"
                : linked
                  ? "Refresh now"
                  : "Connect to dashboard"}
          </button>
        </form>
      )}
      {linked && (
        <div className="flex flex-wrap gap-2">
          {confirm ? (
            <>
              <p>
                Remove the imported readings from your dashboard? Saved keys
                stay in My API keys.
              </p>
              <button
                disabled={busy}
                className="secondary"
                onClick={() => run("remove")}
              >
                Confirm removal
              </button>
              <button className="secondary" onClick={() => setConfirm(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => setConfirm(true)}
            >
              Remove source
            </button>
          )}
        </div>
      )}
      {result && <p role={result.ok ? "status" : "alert"}>{result.message}</p>}
    </article>
  );
}
export function DashboardSources({ sources }: { sources: SourceInfo[] }) {
  return (
    <section className="feedSettings">
      <h2>Dashboard sources</h2>
      <p>
        Connect an account to import up to 90 days of data. Sources refresh
        daily after 09:00 Madrid time when the dashboard is open. Replace
        expired Google tokens and reconnect to resume updates.
      </p>
      <div className="feedGrid">
        {sources
          .filter((s) => !s.csv)
          .map((s) => (
            <Source key={s.provider} source={s} />
          ))}
      </div>
      <h2>Social channels</h2>
      <p>
        Import a private CSV with columns <b>date,metric,value</b>. Use
        YYYY-MM-DD and whole numbers. Up to 500 rows per file.
      </p>
      <details>
        <summary>Supported metrics</summary>
        {fields.join(", ")}
      </details>
      <div className="feedGrid">
        {sources
          .filter((s) => s.csv)
          .map((s) => (
            <Source key={s.provider} source={s} />
          ))}
      </div>
    </section>
  );
}

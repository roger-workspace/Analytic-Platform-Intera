import { RefreshCw, Unplug } from "lucide-react";
import { t } from "@/messages";
import type { Control } from "@/server/connectors/live/manage";

export function SourceControls({
  source,
  google,
}: {
  source: Control;
  google: boolean;
}) {
  const googleSource = source.provider !== "brevo";
  return (
    <section className="liveControls">
      <p>
        <b>{source.name}</b> · {source.account}
      </p>
      <form method="post" action="/api/live">
        <input type="hidden" name="id" value={source.api_id} />
        <input type="hidden" name="revision" value={source.revision} />
        {source.linked ? (
          <>
            <p>{t("syncTime")}</p>
            <button
              className="secondary"
              name="action"
              value="sync"
              disabled={source.pending}
            >
              <RefreshCw size={15} />
              {source.pending ? t("queued") : t("sync")}
            </button>
            <details>
              <summary>{t("disconnect")}</summary>
              <p>
                Stop future syncs and remove the saved live credential. Past
                data will be hidden.
              </p>
              <button className="secondary" name="action" value="disconnect">
                <Unplug size={15} />
                Confirm disconnect
              </button>
            </details>
          </>
        ) : googleSource && !google ? (
          <p>Google sign-in is not configured.</p>
        ) : (
          <>
            <p>
              Authorization starts the initial 90-day import and daily sync.
              Only connect an approved account.
            </p>
            {!googleSource && (
              <label>
                Live Brevo API key
                <input
                  name="key"
                  type="password"
                  autoComplete="off"
                  maxLength={4096}
                  required
                />
              </label>
            )}
            <button className="primary" name="action" value="authorize">
              {googleSource ? t("authorize") : "Connect Brevo"}
            </button>
          </>
        )}
      </form>
    </section>
  );
}

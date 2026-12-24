import Link from "next/link";
import { ProviderMark } from "./ProviderMark";
import { failures } from "@/server/connectors/live/model";
import type { Property } from "@/server/ga4";

const notices: Record<string, string> = {
  connected: "Google Analytics connected. The first import is complete.",
  partial:
    "Only some properties returned data. Check the Google account’s permissions for the others.",
  denied: "Google authorization was cancelled. No connection changed.",
  invalid: "Could not confirm the connection. Sign in again and retry.",
  disconnected:
    "This property is disconnected. Background updates have stopped.",
  queued: "Refresh requested. The scheduler checks every 15 minutes.",
  ...Object.fromEntries(
    Object.entries(failures).filter(([id]) => id !== "invalid"),
  ),
};
export function AnalyticsConnections({
  properties,
  enabled,
  message,
}: {
  properties: Property[];
  enabled: boolean;
  message?: string;
}) {
  if (!properties.length) return null;
  const notice =
    message && Object.hasOwn(notices, message) ? notices[message] : null;
  const missing = properties.filter(
    (p) => !p.revision || p.issue === "disconnected",
  );
  return (
    <section className="panel gaSettings" aria-labelledby="ga-title">
      <div className="insBetween">
        <div className="sourceTitle">
          <ProviderMark name="GA4" />
          <div>
            <h2 id="ga-title">Google Analytics 4</h2>
            <p>
              Read-only access to daily session totals. Updates at 09:00 Madrid
              time, even when the dashboard is closed.{" "}
              <Link className="gaView" href="/privacy#google">
                How we use Google data
              </Link>
            </p>
          </div>
        </div>
        {enabled && missing.length > 1 && (
          <form action="/api/ga4" method="post">
            {missing.map((p) => (
              <input
                type="hidden"
                name="property"
                value={p.property}
                key={p.property}
              />
            ))}
            <button className="primary" name="action" value="authorize">
              Connect both with Google
            </button>
          </form>
        )}
      </div>
      {!enabled && (
        <p className="hint">Google sign-in is awaiting administrator setup.</p>
      )}
      {notice && (
        <p role="status" className="hint">
          {notice}
        </p>
      )}
      <div className="feedGrid">
        {properties.map((p) => {
          const linked = !!p.revision && p.issue !== "disconnected";
          const problem =
            p.issue && p.issue !== "disconnected" ? failures[p.issue] : null;
          return (
            <article className="feedCard" key={p.property}>
              <div>
                <h3>{p.domain}</h3>
                <p>Property {p.property}</p>
              </div>
              {linked ? (
                <>
                  <p>
                    Data through {p.through} · Updated {p.updated}
                  </p>
                  {problem && (
                    <p role="alert">{problem}. Previous readings retained.</p>
                  )}
                  <p>
                    {p.next
                      ? "Next update " + p.next + " (Madrid)"
                      : "Reconnect to resume updates."}
                  </p>
                  <Link
                    className="gaView"
                    href={"/?view=ga4&property=" + p.property}
                  >
                    View analytics →
                  </Link>
                </>
              ) : (
                <p>Not connected</p>
              )}
              <form method="post" action="/api/ga4">
                <input type="hidden" name="property" value={p.property} />
                <input type="hidden" name="revision" value={p.revision ?? ""} />
                <div className="insRow">
                  {enabled && (
                    <button
                      className="secondary"
                      name="action"
                      value="authorize"
                    >
                      {linked ? "Reconnect" : "Connect with Google"}
                    </button>
                  )}
                  {enabled && linked && p.next && (
                    <button className="secondary" name="action" value="refresh">
                      Request refresh
                    </button>
                  )}
                </div>
                {linked && (
                  <details>
                    <summary>Disconnect</summary>
                    <p>
                      Stop updates and remove this property’s saved
                      authorization. Its history will be hidden until you
                      reconnect.
                    </p>
                    <button
                      className="secondary"
                      name="action"
                      value="disconnect"
                    >
                      Confirm disconnect
                    </button>
                  </details>
                )}
              </form>
            </article>
          );
        })}
      </div>
    </section>
  );
}

import { randomBytes, createHash } from "node:crypto";
import { scopes } from "./google";
import { check } from "./model";
import { record, type RequestJSON } from "./http";

export type GoogleApp = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};
// Private provisioning boundary. Only the URL is safe to send to a browser.
// The caller holds complete() in the initiating server session for one use.
export function prepareGoogleConsent(
  provider: keyof typeof scopes,
  app: GoogleApp,
  sessionId: string,
  request: RequestJSON,
  storeRefreshToken: (
    provider: keyof typeof scopes,
    token: string,
  ) => Promise<void>,
) {
  const { url, state, verifier } = beginConsent(provider, app, sessionId);
  const expires = Date.now() + 5 * 60000;
  let consumed = false;
  return {
    url,
    async complete(session: string, query: URLSearchParams) {
      check(
        session === sessionId &&
          !consumed &&
          Date.now() < expires &&
          query.get("state") === state,
        "auth",
      );
      consumed = true;
      await storeRefreshToken(
        provider,
        await exchangeCode(provider, app, request, verifier, query),
      );
    },
  };
}

export function beginConsent(
  provider: keyof typeof scopes,
  app: GoogleApp,
  sessionId: string,
) {
  const callback = new URL(app.redirectUri);
  check(
    sessionId &&
      app.clientId &&
      app.clientSecret &&
      callback.protocol === "https:" &&
      !callback.username &&
      !callback.password &&
      !callback.hash &&
      !callback.search,
    "config",
  );
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const start = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  start.search = new URLSearchParams({
    client_id: app.clientId,
    redirect_uri: app.redirectUri,
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: scopes[provider],
    state,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  }).toString();
  return { url: start.href, state, verifier };
}

export async function exchangeCode(
  provider: keyof typeof scopes,
  app: GoogleApp,
  request: RequestJSON,
  verifier: string,
  query: URLSearchParams,
) {
  const code = query.get("code");
  check(code && !query.has("error"), "auth");
  const body = new URLSearchParams({
    client_id: app.clientId,
    client_secret: app.clientSecret,
    redirect_uri: app.redirectUri,
    grant_type: "authorization_code",
    code,
    code_verifier: verifier,
  });
  const grant = record(
    await request("https://oauth2.googleapis.com/token", {
      method: "POST",
      body,
    }),
  );
  check(
    typeof grant.scope === "string" &&
      grant.scope.split(" ").includes(scopes[provider]),
    "permission",
  );
  check(typeof grant.refresh_token === "string" && grant.refresh_token, "auth");
  return grant.refresh_token;
}

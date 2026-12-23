import type { KeyIssue, PersonalService } from "../personal-keys";

type Payload = Record<string, unknown>;
type Endpoint = {
  url: string;
  // Return only an application-generated summary. Never proxy provider data.
  summary: (body: Payload) => string | null;
};
type Adapter = PersonalService & {
  header: "api-key" | "bearer";
  check: Endpoint;
  usage?: Endpoint;
};
const token = "Access token";
const count = (value: unknown, label: string) =>
  Array.isArray(value) ? label + ": " + value.length : null;
const adapters: Adapter[] = [
  {
    id: "brevo",
    name: "Brevo",
    field: "API key",
    hint: "Use a v3 key with account and email campaign read access.",
    header: "api-key",
    check: {
      url: "https://api.brevo.com/v3/account",
      summary: (b) => (validAccount(b) ? "Account verified." : null),
    },
    usage: {
      url: "https://api.brevo.com/v3/emailCampaigns?status=sent&limit=1",
      summary: (b) =>
        typeof b.count === "number" &&
        Number.isSafeInteger(b.count) &&
        b.count >= 0 &&
        Array.isArray(b.campaigns)
          ? "Sent campaigns: " + b.count
          : null,
    },
  },
  {
    id: "webflow",
    name: "Webflow",
    field: token,
    hint: "Use a token with sites:read access.",
    header: "bearer",
    check: {
      url: "https://api.webflow.com/v2/sites",
      summary: (b) => count(b.sites, "Accessible sites"),
    },
  },
  {
    id: "ga4",
    name: "Google Analytics 4",
    field: token,
    hint: "Use a Google OAuth token with analytics.readonly and the Analytics Admin API enabled.",
    header: "bearer",
    check: {
      url: "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200",
      summary: (b) => count(b.accountSummaries, "Accounts on the first page"),
    },
  },
  {
    id: "search",
    name: "Search Console",
    field: token,
    hint: "Use a Google OAuth token with webmasters.readonly access.",
    header: "bearer",
    check: {
      url: "https://www.googleapis.com/webmasters/v3/sites",
      summary: (b) => count(b.siteEntry, "Visible properties"),
    },
  },
  {
    id: "youtube",
    name: "YouTube",
    field: token,
    hint: "Use a Google OAuth token with youtube.readonly access.",
    header: "bearer",
    check: {
      url: "https://www.googleapis.com/youtube/v3/channels?part=id&mine=true&maxResults=50",
      summary: (b) =>
        b.kind === "youtube#channelListResponse"
          ? count(b.items ?? [], "Channels on the first page")
          : null,
    },
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    field: token,
    hint: "Use a LinkedIn OAuth token with openid and profile access.",
    header: "bearer",
    check: {
      url: "https://api.linkedin.com/v2/userinfo",
      summary: (b) =>
        typeof b.sub === "string" && b.sub.length > 0
          ? "LinkedIn profile verified."
          : null,
    },
  },
];
export const personalServices = adapters.map(({ id, name, field, hint }) => ({
  id,
  name,
  field,
  hint,
}));
const validAccount = (body: Payload) =>
  typeof body.user_id === "number" &&
  Number.isSafeInteger(body.user_id) &&
  body.user_id > 0;
const record = (v: unknown): v is Payload =>
  !!v && typeof v === "object" && !Array.isArray(v);

function issue(status: number, body: Payload, challenge: string): KeyIssue {
  const nested = record(body.error) ? body.error : {};
  const reasons = Array.isArray(nested.errors)
    ? nested.errors.filter(record).map((v) => v.reason)
    : [];
  const info = [
    body.code,
    body.message,
    body.error_description,
    body.error,
    nested.message,
    nested.code,
    nested.status,
    ...reasons,
    challenge,
  ]
    .filter((v) => typeof v === "string")
    .join(" ")
    .toLowerCase()
    .replace(/[_-]/g, " ");
  if (
    status === 402 ||
    /insufficient (funds|balance|credits?|quota)|billing|payment required|not enough credits?|out of credits?|credit(s)? (exhausted|depleted)|no (balance|credits?)/.test(
      info,
    )
  )
    return "balance";
  if (
    status === 429 ||
    /rate ?limit|quota ?exceeded|too many requests|resource exhausted|daily ?limit/.test(
      info,
    )
  )
    return "limited";
  if (/expir(ed|y|ation)/.test(info)) return "expired";
  if (/insufficient (scope|permission)|permission denied/.test(info))
    return "permission";
  if (
    status === 401 ||
    /invalid (api )?(key|token|credential)|unauthorized|key not found/.test(
      info,
    )
  )
    return "invalid";
  if (status === 403) return "permission";
  return "unavailable";
}

type Result = { ok: true; summary: string } | { ok: false; issue: KeyIssue };
export async function callService(
  service: string,
  secret: string,
  operation: "check" | "usage",
  account?: string,
): Promise<Result> {
  const adapter = adapters.find((item) => item.id === service);
  if (!adapter || !/^[!-~]{1,4096}$/.test(secret))
    return { ok: false, issue: "invalid" };
  const endpoint =
    operation === "usage" && adapter.usage ? adapter.usage : adapter.check;
  try {
    const response = await fetch(endpoint.url, {
      method: "GET",
      headers: {
        accept: "application/json",
        ...(adapter.header === "api-key"
          ? { "api-key": secret }
          : { Authorization: "Bearer " + secret }),
      },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const json: unknown = await response.json().catch(() => null);
    const body = record(json) ? json : {};
    if (!response.ok || body.error)
      return {
        ok: false,
        issue: issue(
          response.status,
          body,
          response.headers.get("www-authenticate") ?? "",
        ),
      };
    if (
      account !== undefined &&
      (!validAccount(body) || String(body.user_id) !== account)
    )
      return { ok: false, issue: "permission" };
    const summary = endpoint.summary(body);
    return summary
      ? { ok: true, summary }
      : { ok: false, issue: "unavailable" };
  } catch {
    return { ok: false, issue: "unavailable" };
  }
}

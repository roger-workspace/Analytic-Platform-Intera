import { check, SyncError, type Connector, type Point } from "./model";
import { record, list, count, type RequestJSON } from "./http";
import { catalog } from "./model";

export const scopes = {
  ga4: "https://www.googleapis.com/auth/analytics.readonly",
  search: "https://www.googleapis.com/auth/webmasters.readonly",
};
export type GoogleGrant = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
};
export function googleConnector(
  provider: keyof typeof scopes,
  account: string,
  grant: GoogleGrant | { accessToken: string },
  request: RequestJSON,
): Connector {
  let token = "",
    expires = 0;
  async function renew() {
    if ("accessToken" in grant) {
      check(grant.accessToken, "auth");
      token = grant.accessToken;
      expires = Infinity;
      return;
    }
    const body = new URLSearchParams({
      client_id: grant.clientId,
      client_secret: grant.clientSecret,
      refresh_token: grant.refreshToken,
      grant_type: "refresh_token",
    });
    const result = record(
      await request("https://oauth2.googleapis.com/token", {
        method: "POST",
        body,
      }).catch((e) => {
        if (e instanceof SyncError && e.code === "invalid")
          throw new SyncError("auth");
        throw e;
      }),
    );
    check(
      typeof result.access_token === "string" && result.access_token,
      "auth",
    );
    if (result.scope !== undefined)
      check(
        typeof result.scope === "string" &&
          result.scope.split(" ").includes(scopes[provider]),
        "permission",
      );
    expires = Date.now() + (count(result.expires_in) - 60) * 1000;
    token = result.access_token;
  }
  async function api(url: string, body?: object) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!token || Date.now() >= expires) await renew();
      try {
        return record(
          await request(url, {
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
            method: body ? "POST" : "GET",
            body: body ? JSON.stringify(body) : undefined,
          }),
        );
      } catch (e) {
        if (
          "accessToken" in grant ||
          !(e instanceof SyncError && e.code === "auth") ||
          attempt
        )
          throw e;
        token = "";
      }
    }
    throw new SyncError("auth");
  }
  const property =
    "https://analyticsdata.googleapis.com/v1beta/properties/" +
    account +
    ":runReport";
  const site =
    "https://www.googleapis.com/webmasters/v3/sites/" +
    encodeURIComponent(account);
  return {
    async verify() {
      check(
        "accessToken" in grant
          ? grant.accessToken
          : grant.clientId && grant.clientSecret && grant.refreshToken,
        "config",
      );
      if (provider === "ga4") {
        check(/^\d+$/.test(account), "config");
        await renew();
      } else {
        check(/^(sc-domain:|https:\/\/)\S+$/.test(account), "config");
        const info = await api(site);
        check(info.siteUrl === account, "identity");
        check(
          ["siteOwner", "siteFullUser", "siteRestrictedUser"].includes(
            String(info.permissionLevel),
          ),
          "permission",
        );
      }
    },
    async extract({ start, end }) {
      const points: Point[] = [];
      const size = 50;
      for (let offset = 0; offset < 100; offset += size) {
        if (provider === "ga4") {
          const data = await api(property, {
            dateRanges: [{ startDate: start, endDate: end }],
            dimensions: [{ name: "date" }],
            keepEmptyRows: true,
            metrics: [{ name: "sessions" }],
            orderBys: [{ dimension: { dimensionName: "date" } }],
            offset: String(offset),
            limit: String(size),
          });
          const meta = record(data.metadata);
          check(meta.timeZone === catalog.ga4.zone, "identity");
          check(
            !meta.subjectToThresholding &&
              !meta.dataLossFromOtherRow &&
              (!meta.samplingMetadatas ||
                list(meta.samplingMetadatas).length === 0),
          );
          const rows = list(data.rows);
          check(rows.length <= size);
          for (const item of rows) {
            const row = record(item);
            const raw = record(list(row.dimensionValues)[0]).value;
            check(typeof raw === "string" && /^\d{8}$/.test(raw));
            points.push({
              day: raw.slice(0, 4) + "-" + raw.slice(4, 6) + "-" + raw.slice(6),
              metric: "sessions",
              value: count(record(list(row.metricValues)[0]).value),
            });
          }
          const total = count(data.rowCount);
          if (offset + rows.length === total) return points;
          check(rows.length === size && total > offset + size);
        } else {
          const data = await api(site + "/searchAnalytics/query", {
            startDate: start,
            endDate: end,
            dimensions: ["date"],
            dataState: "final",
            type: "web",
            startRow: offset,
            rowLimit: size,
          });
          const rows = list(data.rows ?? []);
          check(rows.length <= size);
          for (const item of rows) {
            const row = record(item),
              day = list(row.keys)[0];
            check(typeof day === "string");
            points.push(
              { day, metric: "clicks", value: count(row.clicks) },
              { day, metric: "impressions", value: count(row.impressions) },
            );
          }
          if (rows.length < size) return points;
        }
      }
      throw new SyncError("invalid");
    },
  };
}

import { range } from "../../periods";
import { check, type Connector, type Point } from "./model";
import { count, list, record, sleep, type RequestJSON } from "./http";

// Aggregate cumulative statistics by campaign send day, not by event day.
export function brevoConnector(
  account: string,
  apiKey: string,
  request: RequestJSON,
  wait = sleep,
): Connector {
  const api = async (path: string) =>
    record(
      await request("https://api.brevo.com/v3/" + path, {
        headers: { "api-key": apiKey },
      }),
    );
  return {
    async verify() {
      check(apiKey && /^\d+$/.test(account), "config");
      const profile = await api("account");
      check(String(count(profile.user_id)) === account, "identity");
    },
    async extract({ start, end }) {
      const points: Point[] = [];
      const seen = new Set<number>();
      for (const day of range(start, end)) {
        let sent = 0,
          delivered = 0,
          total = 0;
        for (let offset = 0; ; offset += 50) {
          check(offset < 1000);
          await wait(500);
          const params = new URLSearchParams({
            status: "sent",
            statistics: "globalStats",
            startDate: day + "T00:00:00.000Z",
            endDate: day + "T23:59:59.999Z",
            offset: String(offset),
            limit: "50",
          });
          const data = await api("emailCampaigns?" + params);
          if (!offset) total = count(data.count);
          const batch = list(data.campaigns);
          check(
            count(data.count) === total &&
              batch.length === Math.min(50, total - offset),
          );
          for (const item of batch) {
            const campaign = record(item),
              id = count(campaign.id);
            check(!seen.has(id) && campaign.status === "sent");
            seen.add(id);
            const stats = record(record(campaign.statistics).globalStats);
            sent += count(stats.sent);
            delivered += count(stats.delivered);
          }
          if (offset + batch.length === total) break;
        }
        points.push(
          { day, metric: "sent", value: sent },
          { day, metric: "delivered", value: delivered },
        );
      }
      return points;
    },
  };
}

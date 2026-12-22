import { first, last, range } from "../periods";
export const sources = ["GA4", "Search Console", "Brevo"] as const;
export type Source = (typeof sources)[number];
type Entry = [string, string, number | null];
export type Row = {
  source: Source;
  day: string;
  metric: string;
  dimension: string;
  value: number | null;
  unit: string;
  provisional: boolean;
  updated: string;
};
const pages = ["/", "/soluciones", "/productos", "/blog", "/contacto"];
const campaigns = [
  "Boletín INTERA",
  "Novedades de producto",
  "Agenda de eventos",
];
const channels = [
  "Búsqueda orgánica",
  "Directo",
  "Referencias",
  "Email",
  "Redes sociales",
];
const noise = (i: number) =>
  Math.sin(i * 42.73) * 0.5 + Math.cos(i * 13.84) * 0.5;
function split(values: string[], weights: number[], total: number): Entry[] {
  let rest = total;
  return values.map((name, i) => {
    const n = i === values.length - 1 ? rest : Math.round(total * weights[i]);
    rest -= n;
    return ["sessions", name, n];
  });
}
export const adapters: Record<Source, (day: string, i: number) => Entry[]> = {
  GA4(day, i) {
    const n = Math.round(
      (650 + i * 0.68 + noise(i) * 184 + Math.sin(i / 2) * 113) *
        (i % 7 >= 5 ? 0.66 : 1) *
        (day.startsWith("2026-11") ? 1.14 : 1),
    );
    return [
      ["sessions", "", n],
      ...split(pages, [0.38, 0.26, 0.18, 0.11], n),
      ...split(channels, [0.45 + noise(i) * 0.055, 0.24, 0.14, 0.1], n).map(
        ([, d, v]): Entry => ["channel", d, v],
      ),
    ];
  },
  "Search Console"(day, i) {
    const impressions =
      day === "2026-03-04"
        ? 0
        : Math.round(7500 + i * 10 + 2180 * noise(i + 40));
    const missing = day === "2026-09-10";
    return [
      ["impressions", "", missing ? null : impressions],
      [
        "clicks",
        "",
        missing
          ? null
          : Math.round(impressions * (0.038 + noise(i + 1) * 0.009)),
      ],
    ];
  },
  Brevo(day, i) {
    const counts = campaigns.map((_, j) =>
      i % 7 === j + 1 ? Math.round(1820 + noise(i) * 420) : 0,
    );
    return [
      ["delivered", "", counts.reduce((a, b) => a + b, 0)],
      ...campaigns.map((name, j): Entry => ["delivered", name, counts[j]]),
    ];
  },
};
export function extract(source: Source) {
  return range(first, last).flatMap((day, i) =>
    adapters[source](day, i).map(([metric, dimension, value]): Row => ({
      source,
      day,
      metric,
      dimension,
      value,
      unit: metric === "channel" ? "sessions" : metric,
      provisional: source === "Search Console" && day >= "2026-12-18",
      updated: "2026-12-21T07:00:00Z",
    })),
  );
}

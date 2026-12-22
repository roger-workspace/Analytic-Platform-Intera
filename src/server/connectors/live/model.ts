import { shift, range } from "../../periods";

export const catalog = {
  ga4: {
    title: "Google Analytics 4",
    icon: "analytics.svg",
    auth: "OAuth 2.0",
    zone: "Europe/Madrid",
    metrics: ["sessions"],
    label: "Sesiones",
    lag: 1,
    revisit: 7,
  },
  search: {
    title: "Search Console",
    icon: "search-console.png",
    auth: "OAuth 2.0",
    zone: "America/Los_Angeles",
    metrics: ["clicks", "impressions"],
    label: "Clics e impresiones",
    lag: 3,
    revisit: 10,
  },
  brevo: {
    title: "Brevo",
    icon: "brevo.svg",
    auth: "Clave API",
    zone: "UTC",
    metrics: ["sent", "delivered"],
    label: "Envíos y entregas de campañas",
    lag: 1,
    revisit: 14,
  },
} as const;
export type Provider = keyof typeof catalog;
export const providers = Object.keys(catalog) as Provider[];
export type Metric = (typeof catalog)[Provider]["metrics"][number];
export type Point = { day: string; metric: Metric; value: number };
export type Window = { start: string; end: string };
export type Account = { provider: Provider; account: string };
export type Connector = {
  verify: () => Promise<void>;
  extract: (window: Window) => Promise<Point[]>;
};
export const failures = {
  auth: "Autorización no válida o caducada",
  permission: "Acceso denegado",
  quota: "Límite de solicitudes alcanzado",
  offline: "Proveedor no disponible",
  invalid: "Respuesta incompleta o no válida",
  config: "Falta configuración",
  identity: "Cuenta o zona horaria incorrecta",
  storage: "Error de almacenamiento",
};
export class SyncError extends Error {
  constructor(readonly code: keyof typeof failures) {
    super(failures[code]);
  }
}
export function check(
  value: unknown,
  code: keyof typeof failures = "invalid",
): asserts value {
  if (!value) throw new SyncError(code);
}
export function dayIn(date: Date, zone: string) {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}
export const validDay = (day: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day)) &&
  new Date(day).toISOString().slice(0, 10) === day;
export function plan(provider: Provider, now: Date, last?: string) {
  const spec = catalog[provider];
  const end = shift(dayIn(now, spec.zone), -spec.lag);
  const initial = shift(end, -89);
  const start = last ? shift(last, 1 - spec.revisit) : initial;
  // Bounded catch-up after an extended outage. Never silently skip a gap.
  check(start <= end, "config");
  const until = shift(start, 89);
  return { start, end: until < end ? until : end };
}
export function validate(provider: Provider, window: Window, points: Point[]) {
  const metrics: readonly Metric[] = catalog[provider].metrics;
  const days = new Set(range(window.start, window.end));
  const seen = new Set<string>();
  for (const p of points) {
    const key = p.day + ":" + p.metric;
    check(
      days.has(p.day) &&
        metrics.includes(p.metric) &&
        Number.isSafeInteger(p.value) &&
        p.value >= 0 &&
        !seen.has(key),
    );
    seen.add(key);
  }
  // An omitted day is unknown, never a zero. Reject a partial metric set per day.
  check(points.length > 0);
  for (const day of days) {
    const count = metrics.filter((metric) =>
      seen.has(day + ":" + metric),
    ).length;
    check(count === 0 || count === metrics.length);
  }
  return days.size - points.length / metrics.length;
}

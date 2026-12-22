import { catalog } from "./server/connectors/live/model";

export const apiProviders = {
  custom: "Otra plataforma",
  brevo: catalog.brevo.title,
  ga4: catalog.ga4.title,
  search: catalog.search.title,
};
export type ApiProvider = keyof typeof apiProviders;
export const authNames = {
  key: "Clave API",
  bearer: "Token Bearer",
  oauth: "OAuth 2.0",
};
export type ApiIntegration = {
  id: string;
  name: string;
  provider: ApiProvider;
  target: string;
  auth: keyof typeof authNames;
  header: string | null;
};
export type ApiAvailability = "missing" | "oauth-only" | "ready";

export const providers = [
  "Google Analytics 4",
  "Search Console",
  "Brevo",
  "Google Ads",
  "YouTube",
  "LinkedIn",
  "Webflow",
  "Other source",
];
export const fields = [
  "sesiones",
  "clics",
  "impresiones",
  "entregas",
  "visitas",
  "visualizaciones",
  "conversiones",
  "formularios",
  "suscriptores",
  "rebotes",
  "bajas",
  "eventos",
];
export type Reading = { date: string; metric: string; value: number };
export type Integration = {
  id: string;
  name: string;
  provider: string;
  readings: Reading[];
};
export const template =
  "fecha,metrica,valor\n2026-11-01,impresiones,3500\n2026-11-01,clics,64\n2026-11-02,clics,81\n";
export const maxBytes = 64000;
export function parseCSV(text: string): Reading[] {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const delimiter = header.includes(";") ? ";" : ",";
  const columns = (row: string) =>
    row.split(delimiter).map((s) => s.trim().toLowerCase());
  if (columns(header).join(",") !== "fecha,metrica,valor")
    throw Error(
      "Use the columns date, metric and value in that order, as in the template.",
    );
  if (!lines.length || lines.length > 500)
    throw Error("Include between 1 and 500 rows of data.");
  const keys = new Set<string>();
  return lines.map((line, i) => {
    const values = columns(line);
    const [date, metric, amount] = values;
    const row = "Row " + (i + 2) + ". ";
    if (values.length !== 3) throw Error(row + "Three columns are required.");
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      throw Error(row + "Use a valid date in YYYY-MM-DD format.");
    if (!fields.includes(metric))
      throw Error(row + "Choose a supported metric.");
    if (!/^\d{1,12}$/.test(amount))
      throw Error(row + "Enter a whole number of zero or more without separators.");
    const key = date + metric;
    if (keys.has(key))
      throw Error(row + "This date and metric already have a value.");
    keys.add(key);
    return { date, metric, value: Number(amount) };
  });
}

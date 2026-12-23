import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import ExcelJS from "exceljs";
import {
  demoLabel,
  isProvisional,
  format,
  type Summary,
  displaySummary,
} from "./metrics";
const clean = (s: string) => s.replace(/[\u00a0\u202f]/g, " ");
const warnings = (s: Summary) => [
  s.warnings.every(isProvisional) ? "Full coverage" : "Partial report",
  ...s.warnings,
];
const sections = (s: Summary) => [
  { title: "Landing pages · GA4 · sessions", rows: s.pages },
  { title: "Campaigns · Brevo · deliveries", rows: s.campaigns },
  { title: "Channels · GA4 · sessions", rows: s.channels },
];
export async function pdf(snapshot: Summary) {
  const s = displaySummary(snapshot);
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const normal = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const blue = rgb(0.2, 0.2, 0.6),
    ink = rgb(0.08, 0.11, 0.24),
    white = rgb(1, 1, 1);
  function text(
    str: string,
    x: number,
    y: number,
    size = 10,
    strong = false,
    color = ink,
  ) {
    page.drawText(clean(str), {
      x,
      y,
      size,
      color,
      font: strong ? bold : normal,
    });
  }
  page.drawRectangle({ x: 0, y: 749, width: 595, height: 93, color: blue });
  text("INTERA   /   Marketing Intelligence Hub", 30, 805, 16, true, white);
  text(demoLabel, 445, 806, 10, true, white);
  text(
    s.dates + "     · Compared with " + s.comparison,
    30,
    771,
    12,
    false,
    white,
  );
  let y = 718;
  function row(cells: string[], xs: number[], head = false) {
    if (head)
      page.drawRectangle({
        x: 24,
        y: y - 6,
        width: 546,
        height: 21,
        color: rgb(0.93, 0.94, 0.99),
      });
    cells.forEach((v, i) => text(v, xs[i], y, 9, head, head ? blue : ink));
    y -= 21;
  }
  const xs = [30, 121, 207, 265, 321, 375, 430, 503];
  row(
    [
      "Metric",
      "Source",
      "Unit",
      "Current",
      "Previous",
      "Change",
      "Days (now/prev.)",
      "Updated",
    ],
    xs,
    true,
  );
  s.metrics.forEach((m) =>
    row(
      [
        m.title,
        m.source,
        m.unit,
        format(m.current, m.rate),
        format(m.previous, m.rate),
        m.delta,
        m.coverage + " · " + m.priorCoverage,
        m.updated,
      ],
      xs,
    ),
  );
  for (const section of sections(s)) {
    y -= 13;
    const positions = [30, 300, 390, 490];
    row([section.title, "Current", "Previous", "Change"], positions, true);
    section.rows.forEach((r) =>
      row([r.name, format(r.current), format(r.previous), r.delta], positions),
    );
  }
  y -= 12;
  for (const warning of warnings(s)) {
    for (const line of warning.match(/.{1,95}(?:\s|$)/g) ?? []) {
      text(line, 30, y, 10, true, blue);
      y -= 15;
    }
  }
  text(
    "Europe/Madrid · pp = percentage points · N/A = unavailable · Version 1",
    30,
    28,
    9,
  );
  return doc.save();
}
export async function xlsx(snapshot: Summary) {
  const s = displaySummary(snapshot);
  const book = new ExcelJS.Workbook();
  function sheet(name: string, widths: number[]) {
    const tab = book.addWorksheet(name, {
      views: [{ showGridLines: true }],
      pageSetup: { orientation: "landscape", fitToPage: true },
    });
    tab.columns = widths.map((width) => ({ width }));
    function header(values: string[]) {
      const row = tab.addRow(values);
      row.height = 23;
      row.eachCell((cell) => {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF333399" },
        };
        cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
        cell.alignment = { vertical: "middle" };
      });
    }
    header(["INTERA", demoLabel, s.dates, "Previous", s.comparison]);
    return { tab, header };
  }
  const { tab, header } = sheet(
    "Overview",
    [28, 26, 27, 17, 28, 17, 16, 16, 24],
  );
  header([
    "Metric",
    "Source",
    "Unit",
    "Current",
    "Previous",
    "Change",
    "Days",
    "Prev. days",
    "Updated (Madrid)",
  ]);
  for (const m of s.metrics) {
    const row = tab.addRow([
      m.title,
      m.source,
      m.unit,
      m.current ?? "N/A",
      m.previous ?? "N/A",
      m.delta,
      m.coverage,
      m.priorCoverage,
      m.updated,
    ]);
    if (m.rate) for (const col of [4, 5]) row.getCell(col).numFmt = '0.00" %"';
  }
  for (const section of sections(s)) {
    tab.addRow([]);
    header([section.title, "Current", "Previous", "Change"]);
    section.rows.forEach((r) =>
      tab.addRow([r.name, r.current ?? "N/A", r.previous ?? "N/A", r.delta]),
    );
  }
  tab.getColumn(1).width = 44;
  for (const msg of [
    ...warnings(s),
    "pp = percentage points · N/A = unavailable",
  ]) {
    const row = tab.addRow([msg]);
    tab.mergeCells(row.number, 1, row.number, 9);
    row.height = 18 * Math.ceil(msg.length / 110);
    row.getCell(1).alignment = { wrapText: true };
  }
  const daily = sheet("Daily series", [24, 27, 26, 24, 28, 24]);
  daily.header([
    "Date (Madrid)",
    ...s.metrics.map((m) => m.title + (m.rate ? " (%)" : "")),
  ]);
  for (const key of ["prior", "days"] as const) {
    s.period[key].forEach((day, i) =>
      daily.tab.addRow([
        day,
        ...s.metrics.map(
          (m) => m[key === "prior" ? "prior" : "points"][i] ?? "N/A",
        ),
      ]),
    );
  }
  return book.xlsx.writeBuffer();
}

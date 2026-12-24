import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import ExcelJS from "exceljs";
import { catalog } from "./model";
import type { Report } from "./report";
import { display } from "./report";
const headers = ["Metric", "Current", "Previous", "Change", "Days now/prev."];
export async function workbook(r: Report) {
  const book = new ExcelJS.Workbook();
  for (const s of r.sources) {
    const spec = catalog[s.provider];
    const sheet = book.addWorksheet(spec.title);
    sheet.columns = [28, 26, 26, 22, 22].map((width) => ({ width }));
    sheet.addRow([
      "INTERA",
      spec.title,
      spec.zone,
      ...(s.provider === "ga4" && r.ga4Domain ? [r.ga4Domain] : []),
    ]);
    sheet.addRow(["Period", r.dates, "Previous", r.before]);
    sheet.addRow([
      s.note,
      "Last sync",
      s.success ?? "N/A",
      "Through",
      s.through ?? "N/A",
    ]);
    sheet.addRow(headers).font = { bold: true };
    for (const m of s.readings) {
      const row = sheet.addRow([
        m.name,
        m.current.value ?? "N/A",
        m.prior.value ?? "N/A",
        m.delta,
        m.current.coverage + " / " + m.prior.coverage,
      ]);
      if (m.rate)
        for (const col of [2, 3]) row.getCell(col).numFmt = '0.00" %"';
    }
    sheet.addRow(["Date", ...s.readings.map((m) => m.name)]).font = {
      bold: true,
    };
    r.period.days.forEach((day, i) =>
      sheet.addRow([
        day,
        ...s.readings.map((m) => m.current.daily[i] ?? "N/A"),
      ]),
    );
    if (s.provider === "brevo")
      sheet.addRow(["Campaign totals by send date (UTC)."]);
    sheet.addRow([
      "N/A indicates unavailable data. Partial figures include only available days.",
    ]);
  }
  for (const source of r.imports ?? []) {
    const sheet = book.addWorksheet(source.name);
    sheet.columns = [25, 30, 25].map((width) => ({ width }));
    sheet.addRow(["INTERA", source.name, "CSV import"]);
    sheet.addRow(["Period", r.dates]);
    sheet.addRow(["Date", "Metric", "Value"]).font = { bold: true };
    for (const reading of source.readings)
      sheet.addRow([reading.date, reading.metric, reading.value]);
  }
  return book.xlsx.writeBuffer();
}
export async function documentPDF(r: Report) {
  const doc = await PDFDocument.create();
  let page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  let y = 794;
  function line(value: string, size = 10, x = 30) {
    page.drawText(value.replace(/[\u00a0\u202f]/g, " "), {
      x,
      y,
      size,
      font,
      color: rgb(0.1, 0.13, 0.32),
    });
  }
  line("INTERA  /  Live dashboard", 20);
  y -= 32;
  line(r.dates + "   · Compared with " + r.before, 12);
  y -= 42;
  const row = (cells: string[]) => {
    cells.forEach((v, i) => line(v, 10, [30, 165, 270, 375, 465][i]));
    y -= 20;
  };
  for (const s of r.sources) {
    const spec = catalog[s.provider];
    line(
      spec.title +
        "   ·   " +
        spec.zone +
        (s.provider === "ga4" && r.ga4Domain ? "   ·   " + r.ga4Domain : ""),
      r.ga4Domain && s.provider === "ga4" ? 11 : 14,
    );
    y -= 22;
    line(
      s.note +
        "   · Last sync " +
        (s.success ?? "N/A") +
        "   · Through " +
        (s.through ?? "N/A"),
    );
    y -= 24;
    row(headers);
    for (const m of s.readings)
      row([
        m.name,
        display(m.current.value, m.rate),
        display(m.prior.value, m.rate),
        m.delta,
        m.current.coverage + " / " + m.prior.coverage,
      ]);
    if (s.provider === "brevo") {
      line("Campaign totals by send date (UTC).");
      y -= 20;
    }
    y -= 24;
  }
  line(
    "N/A indicates unavailable data. Partial figures include only available days.",
  );
  for (const [i, source] of (r.imports ?? []).entries()) {
    if (r.sources.length || i) {
      page = doc.addPage([595, 842]);
      y = 794;
      line("INTERA  /  Live dashboard", 20);
      y -= 32;
      line(r.dates, 12);
      y -= 42;
    } else y -= 38;
    line(source.name + "   ·   CSV import", 14);
    y -= 24;
    line(
      "Latest reading per metric in the selected period. All readings are available in Excel.",
    );
    y -= 30;
    row(["Metric", "Date", "Value"]);
    const latest = new Map(
      source.readings.map((reading) => [reading.metric, reading]),
    );
    for (const reading of latest.values())
      row([reading.metric, reading.date, display(reading.value)]);
  }
  return doc.save();
}

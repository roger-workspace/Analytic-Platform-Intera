import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import ExcelJS from "exceljs";
import { catalog } from "./model";
import type { Report } from "./report";
import { display } from "./report";
const headers = ["Indicador", "Actual", "Anterior", "Cambio", "Días act./ant."];
export async function workbook(r: Report) {
  const book = new ExcelJS.Workbook();
  for (const s of r.sources) {
    const spec = catalog[s.provider];
    const sheet = book.addWorksheet(spec.title);
    sheet.columns = [28, 26, 26, 22, 22].map((width) => ({ width }));
    sheet.addRow(["INTERA", spec.title, spec.zone]);
    sheet.addRow(["Periodo", r.dates, "Anterior", r.before]);
    sheet.addRow([
      s.note,
      "Última carga",
      s.success ?? "N/D",
      "Hasta",
      s.through ?? "N/D",
    ]);
    sheet.addRow(headers).font = { bold: true };
    for (const m of s.readings) {
      const row = sheet.addRow([
        m.name,
        m.current.value ?? "N/D",
        m.prior.value ?? "N/D",
        m.delta,
        m.current.coverage + " / " + m.prior.coverage,
      ]);
      if (m.rate)
        for (const col of [2, 3]) row.getCell(col).numFmt = '0.00" %"';
    }
    sheet.addRow(["Fecha", ...s.readings.map((m) => m.name)]).font = {
      bold: true,
    };
    r.period.days.forEach((day, i) =>
      sheet.addRow([
        day,
        ...s.readings.map((m) => m.current.daily[i] ?? "N/D"),
      ]),
    );
    if (s.provider === "brevo")
      sheet.addRow(["Acumulados por fecha de envío de campaña (UTC)."]);
    sheet.addRow([
      "N/D indica datos no disponibles. Las cifras parciales incluyen solo días disponibles.",
    ]);
  }
  return book.xlsx.writeBuffer();
}
export async function documentPDF(r: Report) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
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
  line("INTERA  /  Integraciones", 20);
  y -= 32;
  line(r.dates + "   ·   Comparado con " + r.before, 12);
  y -= 42;
  const row = (cells: string[]) => {
    cells.forEach((v, i) => line(v, 10, [30, 165, 270, 375, 465][i]));
    y -= 20;
  };
  for (const s of r.sources) {
    const spec = catalog[s.provider];
    line(spec.title + "   ·   " + spec.zone, 14);
    y -= 22;
    line(
      s.note +
        "   ·   Última carga " +
        (s.success ?? "N/D") +
        "   ·   Hasta " +
        (s.through ?? "N/D"),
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
      line("Acumulados por fecha de envío de campaña (UTC).");
      y -= 20;
    }
    y -= 24;
  }
  line(
    "N/D indica datos no disponibles. Las cifras parciales incluyen solo días disponibles.",
  );
  return doc.save();
}

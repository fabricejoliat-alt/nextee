import type { Cell, ExportFormat, JuniorTable } from "./managerJuniorExport.ts";

function csvCell(value: Cell) {
  // Quoting alone does not stop Excel from interpreting text as a formula.
  const text =
    typeof value === "string" && /^[\s\u0000-\u001f\ufeff]*[=+\-@＝＋－＠]/u.test(value) ? "'" + value : String(value);
  return '"' + text.replaceAll('"', '""') + '"';
}
export function juniorCsv(table: JuniorTable) {
  return (
    "\uFEFF" +
    [table.columns.map((c) => c.title), ...table.rows].map((row) => row.map(csvCell).join(";")).join("\r\n") +
    "\r\n"
  );
}

function excelDate(value: Cell) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(value) ? date : value;
}

export async function juniorExcel(table: JuniorTable, sheetTitle: string) {
  const { default: ExcelJS } = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "ActiviTee";
  const sheet = workbook.addWorksheet(sheetTitle, { views: [{ state: "frozen", ySplit: 1 }] });
  const header = sheet.addRow(table.columns.map((c) => c.title));
  header.height = 30;
  const widths = table.columns.map((c) => Math.max(c.title.length + 5, c.date ? 15 : 12));
  for (const values of table.rows) {
    const row = sheet.addRow(values.map((v, i) => (table.columns[i].date ? excelDate(v) : v)));
    row.eachCell((cell, n) => {
      const v = values[n - 1];
      // Identifiers, phone numbers and postal codes are always strings.
      cell.numFmt = cell.value instanceof Date ? "dd.mm.yyyy" : typeof v === "string" ? "@" : "General";
      widths[n - 1] = Math.max(widths[n - 1], String(v).length + 3);
      cell.alignment = { vertical: "middle", wrapText: true };
      if (row.number % 2 === 0) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F6EF" } };
    });
  }
  header.eachCell((cell, i) => {
    sheet.getColumn(i).width = Math.min(52, widths[i - 1]);
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF35483B" } };
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: table.rows.length + 1, column: table.columns.length } };
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

export function downloadName(club: string, season: string, format: ExportFormat, now = new Date()) {
  const slug = [club, season]
    .filter(Boolean)
    .join("-")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return ["activitee-juniors", slug, now.toLocaleDateString("sv-SE")].filter(Boolean).join("-") + "." + format;
}

export async function juniorFile(table: JuniorTable, format: ExportFormat, sheetTitle: string) {
  if (format === "csv") return new Blob([juniorCsv(table)], { type: "text/csv;charset=utf-8" });
  const bytes = await juniorExcel(table, sheetTitle);
  return new Blob([bytes.buffer as ArrayBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

export function saveJuniorFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.download = name;
  a.href = url;
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

import { jsPDF } from "jspdf";

type MeritReport = {
  title: string;
  club: string;
  period: string;
  mode: string;
  heading: string;
  empty: string;
  logo?: string;
  categories: { portrait?: string; category: string; name?: string; points?: string }[];
};

export function createMeritReport(input: MeritReport | MeritReport[]) {
  const pdf = new jsPDF();
  const reports = Array.isArray(input) ? input : [input];
  reports.forEach((report, index) => {
    if (index) pdf.addPage();
    drawPage(pdf, report, index + 1, reports.length);
  });
  return pdf;
}

function drawPage(pdf: jsPDF, report: MeritReport, page: number, pages: number) {
  const ink = "#243F35";
  const muted = "#506C5E";
  pdf.setProperties({ title: report.title, subject: report.heading, author: "ActiviTee" });

  // Use the browser's font fallback for names outside the built-in PDF font.
  function fittedText(value: string, x: number, y: number, width: number, size: number) {
    if (/[^\x20-\x7e\u00a0-\u00ff\u2010-\u2026]/u.test(value)) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(width * 12);
      canvas.height = Math.ceil(size * 6);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.font = `bold ${size * 4.23}px sans-serif`;
        ctx.fillStyle = ink;
        ctx.fillText(value, 0, size * 4.23, canvas.width);
        pdf.addImage(canvas.toDataURL(), "PNG", x, y - size * 4.23 / 12, width, canvas.height / 12);
        return;
      }
    }
    pdf.setFontSize(size);
    pdf.setFontSize(Math.min(size, size * width / (pdf.getTextWidth(value) || 1)));
    pdf.text(value, x, y);
  }

  pdf.setFillColor("#F8FAF6");
  pdf.rect(0, 0, 210, 297, "F");
  pdf.setFillColor(ink);
  pdf.rect(0, 0, 210, 63, "F");
  if (report.logo) {
    const { width, height } = pdf.getImageProperties(report.logo);
    const scale = Math.min(48 / width, 42 / height);
    pdf.addImage(report.logo, "PNG", 192 - width * scale, (63 - height * scale) / 2, width * scale, height * scale);
  }
  pdf.setFont("helvetica", "bold");
  pdf.setTextColor("#FFFFFF");
  pdf.setFontSize(31);
  pdf.text(report.title, 18, 31);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(12);
  pdf.text(report.period, 18, 44);
  pdf.setTextColor(ink);
  pdf.setFont("helvetica", "bold");
  fittedText(report.club, 18, 80, 174, 18);
  pdf.setFontSize(12);
  pdf.setTextColor(muted);
  pdf.text(report.heading, 18, 91);
  pdf.text(report.mode, 192, 91, { align: "right" });

  report.categories.forEach(({ category, name, points, portrait }, index) => {
    const top = 100 + index * 40;
    pdf.setFillColor("#FFFFFF");
    pdf.setDrawColor("#D8E1D5");
    pdf.roundedRect(18, top, 174, 34, 3, 3, "FD");
    pdf.setFillColor("#E5EEDD");
    pdf.roundedRect(23, top + 7, 24, 20, 2, 2, "F");
    pdf.setTextColor(ink);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(13);
    pdf.text(category, 35, top + 19, { align: "center" });
    if (points) {
      pdf.setFontSize(13);
      pdf.text(points, 186, top + 19, { align: "right" });
    }
    if (portrait) pdf.addImage(portrait, "PNG", 52, top + 5, 24, 24);
    if (name && !portrait) {
      pdf.setFillColor("#E5EEDD");
      pdf.circle(64, top + 17, 12, "F");
      const initials = name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase();
      pdf.setFontSize(13);
      pdf.text(initials, 64, top + 19, { align: "center" });
    }
    const nameX = name ? 81 : 54;
    const available = 184 - nameX - (points ? pdf.getTextWidth(points) + 5 : 0);
    pdf.setFont("helvetica", name ? "bold" : "normal");
    fittedText(name || report.empty, nameX, top + 19, available, name ? 16 : 12);
  });
  pdf.setDrawColor("#CAD6C6");
  pdf.line(18, 274, 192, 274);
  pdf.setFont("helvetica", "normal");
  pdf.setTextColor(muted);
  pdf.setFontSize(10);
  pdf.text("powered by ActiviTee", 18, 282);
  pdf.text(`${page} / ${pages}`, 192, 282, { align: "right" });
}

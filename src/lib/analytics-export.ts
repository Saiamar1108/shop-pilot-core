import { pdfCurrency } from "@/lib/currency";
import { csvCell } from "@/lib/invoice/intelligence";
import type { Report } from "@/lib/report";

const today = () => {
  const now = new Date();
  const two = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
};

export function reportCsv(report: Report, when: string) {
  const rows: Array<Array<string | number>> = [
    ["Period", when],
    ["Billed", report.billed],
    ["Collected", report.collected],
    ["Profit", report.profit],
    ["Bills", report.bills],
    [],
    ["When", "Billed", "Profit"],
    ...report.bars.map((bar) => [bar.name, bar.billed, bar.profit]),
    [],
    ["Product", "Sold", "Billed", "Profit"],
    ...report.products.map((item) => [item.name, item.qty, item.billed, item.profit]),
    [],
    ["Customer", "Bills", "Billed", "Profit"],
    ...report.customers.map((item) => [item.name, item.qty, item.billed, item.profit]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

export function exportReportCsv(report: Report, when: string) {
  const blob = new Blob(["\uFEFF", reportCsv(report, when)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `report-${today()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export async function exportReportPdf(report: Report, when: string, shopName: string) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "a4" });
  const margin = 48;
  const right = pdf.internal.pageSize.getWidth() - margin;
  const bottom = pdf.internal.pageSize.getHeight() - margin;
  let y = margin + 12;

  const row = (left: string, value: string, bold = false) => {
    if (y > bottom) {
      pdf.addPage();
      y = margin + 12;
    }
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.text(left, margin, y);
    pdf.text(value, right, y, { align: "right" });
    y += 17;
  };
  const section = (title: string) => {
    y += 12;
    pdf.setFontSize(12);
    row(title, "", true);
    pdf.setFontSize(10);
  };

  pdf.setFontSize(18);
  row(shopName, "", true);
  pdf.setFontSize(10);
  row(when, `Made ${today()}`);
  section("In this time");
  row("Billed", pdfCurrency(report.billed));
  row("Collected", pdfCurrency(report.collected));
  row("Profit", pdfCurrency(report.profit));
  row("Bills", String(report.bills));
  section("What earns the most");
  for (const item of report.products.slice(0, 15)) {
    row(`${item.name}, ${item.qty} sold`, pdfCurrency(item.profit));
  }
  section("Best customers");
  for (const item of report.customers.slice(0, 15)) {
    row(`${item.name}, ${item.qty} bills`, pdfCurrency(item.billed));
  }
  pdf.save(`report-${today()}.pdf`);
}

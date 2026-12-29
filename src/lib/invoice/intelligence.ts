import type { Invoice } from "@/lib/api";
import { getInvoiceOutstanding } from "@/lib/invoice/messages";

const TWICE_WITHIN_MS = 10 * 60 * 1000;

/** Null when a product had no cost price, because the answer would be a guess. */
export function calculateInvoiceProfit(invoice: Invoice): number | null {
  if (invoice.lineItems.some((item) => !(Number(item.costPrice) > 0))) return null;
  return invoice.lineItems.reduce(
    (sum, item) => sum + (item.unitPrice - (item.costPrice ?? 0)) * item.quantity,
    0,
  );
}

/**
 * Bills that look like they were made twice by mistake, with the bill each one repeats.
 * The same order on another day is a regular customer, not a mistake.
 */
export function detectDuplicateInvoices(invoices: Invoice[]) {
  const repeats = new Map<string, string>();
  const latest = new Map<string, Invoice>();
  for (const invoice of [...invoices].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const products = invoice.lineItems
      .map((item) => `${item.productId}:${item.quantity}:${item.unitPrice}`)
      .sort()
      .join("|");
    const signature = `${invoice.customerId}|${products}`;
    const before = latest.get(signature);
    const gap = before
      ? new Date(invoice.createdAt).getTime() - new Date(before.createdAt).getTime()
      : Infinity;
    if (before && gap <= TWICE_WITHIN_MS) repeats.set(invoice.id, before.id);
    latest.set(signature, invoice);
  }
  return repeats;
}

const two = (value: number) => String(value).padStart(2, "0");
const sheetDate = (iso: string) => {
  const date = new Date(iso);
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())} ${two(date.getHours())}:${two(date.getMinutes())}`;
};

/** A name like "=1+1" must arrive in a spreadsheet as text, not as a formula. */
export const csvCell = (value: string | number) => {
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${String(text).replace(/"/g, '""')}"`;
};

export function invoicesCsv(invoices: Invoice[]) {
  const header = ["Bill", "Customer", "Date", "Status", "Total", "Paid", "To collect", "Profit"];
  const rows = invoices.map((invoice) => {
    const due = getInvoiceOutstanding(invoice);
    const profit = calculateInvoiceProfit(invoice);
    return [
      invoice.id,
      invoice.customer,
      sheetDate(invoice.createdAt),
      due <= 0 ? "Paid" : due < invoice.amount ? "Paid in part" : "Not paid",
      invoice.amount,
      invoice.paidAmount,
      due,
      profit === null ? "" : Number(profit.toFixed(2)),
    ];
  });
  return [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
}

export function exportInvoicesCsv(invoices: Invoice[]) {
  // The mark at the start makes Excel read Indian scripts correctly.
  const blob = new Blob(["\uFEFF", invoicesCsv(invoices)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `bills-${sheetDate(new Date().toISOString()).slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

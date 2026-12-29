import type { Invoice } from "@/lib/api";
import { getInvoiceOutstanding } from "@/lib/invoice/messages";

export type Period = "any" | "today" | "week" | "month" | "custom";
export type Range = { from?: Date; before?: Date };
export type Day = { key: string; label: string; total: number; bills: Invoice[] };

const dayStart = (date: Date, shift = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + shift);

// new Date("2026-06-16") means midnight in London. A shop means its own midnight.
function localDay(typed: string, shift = 0) {
  const [year, month, day] = typed.split("-").map(Number);
  return year && month && day ? new Date(year, month - 1, day + shift) : undefined;
}

export function rangeOf(period: Period, now: Date, custom?: { from: string; to: string }): Range {
  if (period === "today") return { from: dayStart(now) };
  if (period === "week") return { from: dayStart(now, -6) };
  if (period === "month") return { from: new Date(now.getFullYear(), now.getMonth(), 1) };
  if (period === "custom" && custom) {
    return { from: localDay(custom.from), before: localDay(custom.to, 1) };
  }
  return {};
}

export function findBills(
  invoices: Invoice[],
  { query = "", unpaidOnly = false, range = {} as Range },
) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return invoices.filter((invoice) => {
    const at = new Date(invoice.createdAt);
    if (range.from && at < range.from) return false;
    if (range.before && at >= range.before) return false;
    if (unpaidOnly && getInvoiceOutstanding(invoice) <= 0) return false;
    if (words.length === 0) return true;
    const text = [
      invoice.id,
      invoice.customer,
      ...invoice.lineItems.map((item) => item.productName),
    ]
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

function labelOf(date: Date, now: Date) {
  const day = dayStart(date).getTime();
  if (day === dayStart(now).getTime()) return "Today";
  if (day === dayStart(now, -1).getTime()) return "Yesterday";
  const part = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-IN", options).format(date);
  const year = date.getFullYear() === now.getFullYear() ? "" : ` ${date.getFullYear()}`;
  return `${part({ weekday: "long" })}, ${date.getDate()} ${part({ month: "long" })}${year}`;
}

/** The pages of the bill book: one per day, newest first. */
export function byDay(
  invoices: Invoice[],
  now: Date,
  amountOf = (invoice: Invoice) => invoice.amount,
): Day[] {
  const days = new Map<string, Day>();
  for (const invoice of [...invoices].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    const date = new Date(invoice.createdAt);
    const key = dayStart(date).toDateString();
    const day = days.get(key) ?? { key, label: labelOf(date, now), total: 0, bills: [] };
    day.total = Number((day.total + amountOf(invoice)).toFixed(2));
    day.bills.push(invoice);
    days.set(key, day);
  }
  return [...days.values()];
}

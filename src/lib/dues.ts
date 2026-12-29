import type { Invoice } from "@/lib/api";
import { formatCurrency } from "@/lib/currency";
import { getInvoiceOutstanding } from "@/lib/invoice/messages";

/** One bill to update. The body holds totals so far, so sending it twice is harmless. */
export type PaymentStep = {
  invoiceId: string;
  recordId: string;
  received: number;
  body: { status: "paid" } | { status: "partial"; paidAmount: number };
};

const paise = (amount: number) => Math.round(amount * 100);

export const unpaidBills = (invoices: Invoice[]) =>
  invoices
    .filter((invoice) => getInvoiceOutstanding(invoice) > 0)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

/** Settles the oldest bills first, the way a shop's dues book works. */
export function spreadPayment(invoices: Invoice[], amount: number): PaymentStep[] {
  let left = paise(amount);
  const steps: PaymentStep[] = [];
  for (const invoice of unpaidBills(invoices)) {
    if (left <= 0) break;
    const owed = paise(getInvoiceOutstanding(invoice));
    const received = Math.min(left, owed);
    left -= received;
    steps.push({
      invoiceId: invoice.id,
      recordId: invoice._id ?? invoice.id,
      received: received / 100,
      body:
        received === owed
          ? { status: "paid" }
          : { status: "partial", paidAmount: (paise(invoice.paidAmount) + received) / 100 },
    });
  }
  return steps;
}

export function amountProblem(typed: string, owed: number) {
  const amount = Number(typed);
  if (!typed.trim() || !(amount > 0)) return "Enter the amount you received.";
  if (paise(amount) > paise(owed)) return `They owe ${formatCurrency(owed)}. Enter that or less.`;
  return null;
}

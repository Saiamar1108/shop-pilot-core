import type { Invoice, Product } from "@/lib/api";
import { getInvoiceOutstanding } from "@/lib/invoice/messages";

const DAY_MS = 24 * 60 * 60 * 1000;
const SALES_WINDOW_DAYS = 14;
const OVERDUE_DAYS = 7;

export type Payment = { invoiceId: string; customer: string; amount: number; at: string };
export type Debt = {
  customerId: string;
  customer: string;
  amount: number;
  days: number;
  invoiceIds: string[];
};
export type LowItem = {
  productId: string;
  name: string;
  stock: number;
  /** Null when it sells too rarely to say. */
  daysLeft: number | null;
};

export type NextStep =
  | { kind: "remind"; name: string; customerId: string; amount: number; days: number }
  | { kind: "restock"; name: string; productId: string; stock: number; daysLeft: number | null }
  | { kind: "bill"; name?: undefined };

export const sum = (items: Array<{ amount: number }>) =>
  Number(items.reduce((total, item) => total + item.amount, 0).toFixed(2));

const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const daysBetween = (from: string, now: Date) =>
  Math.round((midnight(now).getTime() - midnight(new Date(from)).getTime()) / DAY_MS);

/** One entry per saved payment, in order, each with the money that arrived that time. */
export function paymentsFor(invoice: Invoice): Payment[] {
  const base = { invoiceId: invoice.id, customer: invoice.customer };
  const history = invoice.paymentHistory ?? [];
  if (history.length === 0) {
    return invoice.paidAmount > 0
      ? [{ ...base, amount: invoice.paidAmount, at: invoice.paidAt || invoice.createdAt }]
      : [];
  }

  let received = 0;
  return history.map((entry) => {
    // Older part payments were saved as the total so far, not as the new money.
    const isRunningTotal = entry.note === "Partial payment received";
    const amount = isRunningTotal ? entry.amount - received : entry.amount;
    received += amount;
    return { ...base, amount, at: entry.paidAt ?? entry.date ?? invoice.createdAt };
  });
}

/** Money that arrived on this day, newest first, whenever the bill itself was made. */
export function paymentsOn(invoices: Invoice[], day: Date): Payment[] {
  return invoices
    .flatMap(paymentsFor)
    .filter(
      (payment) => payment.amount > 0 && new Date(payment.at).toDateString() === day.toDateString(),
    )
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** Money received on each of the last `count` days, oldest first, today last. */
export function lastDays(invoices: Invoice[], now: Date, count: number) {
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (count - 1 - index));
    return { date, amount: sum(paymentsOn(invoices, date)) };
  });
}

export function whoOwes(invoices: Invoice[], now: Date): Debt[] {
  const debts = new Map<string, Debt>();
  for (const invoice of invoices) {
    const amount = getInvoiceOutstanding(invoice);
    if (amount <= 0) continue;
    const days = daysBetween(invoice.createdAt, now);
    const debt = debts.get(invoice.customerId);
    if (debt) {
      debt.amount += amount;
      debt.days = Math.max(debt.days, days);
      debt.invoiceIds.push(invoice.id);
    } else {
      debts.set(invoice.customerId, {
        customerId: invoice.customerId,
        customer: invoice.customer,
        amount,
        days,
        invoiceIds: [invoice.id],
      });
    }
  }
  return [...debts.values()].sort((a, b) => b.amount - a.amount);
}

/** How many of each product sold in the last two weeks. */
export function soldLately(invoices: Invoice[], now: Date) {
  const since = now.getTime() - SALES_WINDOW_DAYS * DAY_MS;
  const sold = new Map<string, number>();
  for (const invoice of invoices) {
    if (new Date(invoice.createdAt).getTime() < since) continue;
    for (const item of invoice.lineItems) {
      sold.set(item.productId, (sold.get(item.productId) ?? 0) + item.quantity);
    }
  }

  return sold;
}

/** Days of stock left at the recent pace. Null when it sells too rarely to say. */
export function daysLeft(stock: number, recentlySold: number) {
  if (stock <= 0) return 0;
  if (recentlySold < 3) return null;
  return Math.max(1, Math.round(stock / (recentlySold / SALES_WINDOW_DAYS)));
}

export function runningLow(products: Product[], invoices: Invoice[], now: Date): LowItem[] {
  const sold = soldLately(invoices, now);
  const soonest = (item: LowItem) => item.daysLeft ?? Number.MAX_SAFE_INTEGER;
  return products
    .filter((product) => product.stock <= (product.minStock ?? 10))
    .map((product) => ({
      productId: product.id,
      name: product.name,
      stock: product.stock,
      daysLeft: daysLeft(product.stock, sold.get(product.id) ?? 0),
    }))
    .sort((a, b) => soonest(a) - soonest(b) || a.stock - b.stock);
}

/** What is most worth doing now. The first one gets the big key. */
export function nextSteps({
  invoices,
  products,
  now,
  remindedToday,
  onOrder,
}: {
  invoices: Invoice[];
  products: Product[];
  now: Date;
  remindedToday: Set<string>;
  /** Products that are ordered and on their way. */
  onOrder?: Set<string>;
}): NextStep[] {
  const debts = whoOwes(invoices, now).filter((debt) => !remindedToday.has(debt.customerId));
  const remind = (debt: Debt): NextStep => ({
    kind: "remind",
    name: debt.customer,
    customerId: debt.customerId,
    amount: debt.amount,
    days: debt.days,
  });
  const low = runningLow(products, invoices, now);
  const urgent = low.filter(
    (item) => item.daysLeft !== null && item.daysLeft <= 3 && !onOrder?.has(item.productId),
  );

  const steps: NextStep[] = [
    ...debts.filter((debt) => debt.days >= OVERDUE_DAYS).map(remind),
    ...urgent.map((item): NextStep => ({
      kind: "restock",
      name: item.name,
      productId: item.productId,
      stock: item.stock,
      daysLeft: item.daysLeft,
    })),
    ...debts.filter((debt) => debt.days > 0 && debt.days < OVERDUE_DAYS).map(remind),
  ];
  return steps.length > 0 ? steps : [{ kind: "bill" }];
}

import type { Invoice, Product, PurchaseOrder } from "@/lib/api";
import { rangeOf } from "@/lib/bill-book";
import { formatCurrency } from "@/lib/currency";
import { runningLow, sum, whoOwes } from "@/lib/day-book";
import { onOrder } from "@/lib/reorder";
import { buildReport, changeText } from "@/lib/report";

export type AnswerRow = { id: string; name: string; detail: string; value: string };
export type Answer = {
  kind: "owed" | "order" | "today" | "sellers" | "profit";
  text: string;
  rows: AnswerRow[];
};
export type AskShop = { invoices: Invoice[]; products: Product[]; orders: PurchaseOrder[] };

const ROWS = 5;
const LONGEST = 9; // a longer question is about something particular, so leave it to the server
const days = (count: number) => (count === 1 ? "1 day" : `${count} days`);
const bills = (count: number) => (count === 1 ? "1 bill" : `${count} bills`);

const TOPICS: Array<[Answer["kind"], RegExp]> = [
  [
    "owed",
    /\b(who (hasn'?t|has not|didn'?t|did not) pa(y|id)|(who|how much).*\bowes?\b|not paid|unpaid|dues|pending payments?|udhaar|udhar|baki|paise? nahi)\b/,
  ],
  [
    "order",
    /\b(re-?order|re-?stock|running low|low (in|on) stock|low stock|(what|which).*\border\b)/,
  ],
  ["sellers", /\b(sells? (the )?(best|most)|best[- ]?sell\w*|top (selling )?products?)\b/],
  ["profit", /\b(profit|munafa|how much (did|do) (i|we) (make|earn))\b/],
  [
    "today",
    /\b(how is (my |the )?(business|shop)|how (are|were) (my |the )?sales|sales today|today'?s sales|aaj)\b/,
  ],
];

/**
 * Answers the everyday questions from the shop's own figures, so they are exact and
 * work without internet. Returns null for anything else, and never guesses.
 */
export function answerFor(question: string, shop: AskShop, now: Date): Answer | null {
  const asked = question.toLowerCase().replace(/[’]/g, "'").trim();
  if (asked.split(/\s+/).length > LONGEST) return null;
  const kind = TOPICS.find(([, words]) => words.test(asked))?.[0];

  if (kind === "owed") {
    const debts = whoOwes(shop.invoices, now);
    return {
      kind,
      text:
        debts.length === 0
          ? "Everyone has paid."
          : `${debts.length === 1 ? "1 customer owes" : `${debts.length} customers owe`} you ${formatCurrency(sum(debts))}.`,
      rows: debts.slice(0, ROWS).map((debt) => ({
        id: debt.customerId,
        name: debt.customer,
        detail: debt.days === 0 ? "Since today" : `For ${days(debt.days)}`,
        value: formatCurrency(debt.amount),
      })),
    };
  }

  if (kind === "order") {
    const low = runningLow(shop.products, shop.invoices, now);
    const coming = onOrder(shop.orders);
    const needed = low.filter((item) => !coming.has(item.productId));
    return {
      kind,
      text:
        low.length === 0
          ? "Nothing is running low."
          : needed.length === 0
            ? "Everything that is running low is already on order."
            : `${needed.length === 1 ? "1 product needs" : `${needed.length} products need`} ordering, the most urgent first.`,
      rows: needed.slice(0, ROWS).map((item) => ({
        id: item.productId,
        name: item.name,
        detail:
          item.stock <= 0
            ? "Sold out"
            : item.daysLeft === null
              ? "Sells slowly"
              : `About ${days(item.daysLeft)} left`,
        value: `${item.stock} left`,
      })),
    };
  }

  if (kind === "today") {
    const report = buildReport({ ...shop, period: "today", now });
    const owed = sum(whoOwes(shop.invoices, now));
    return {
      kind,
      text: [
        `You billed ${formatCurrency(report.billed)} today from ${bills(report.bills)}.`,
        report.before &&
          `That is ${lower(changeText(report.billed, report.before.billed, report.before.label))}.`,
        `${formatCurrency(report.collected)} came in, and ${formatCurrency(owed)} is still to collect.`,
      ]
        .filter(Boolean)
        .join(" "),
      rows: [],
    };
  }

  if (kind === "sellers" || kind === "profit") {
    const report = buildReport({ ...shop, period: "month", now });
    if (report.bills === 0) return { kind, text: "There are no bills this month yet.", rows: [] };
    const from = rangeOf("month", now).from ?? now;
    const month = new Intl.DateTimeFormat("en-IN", { month: "long" }).format(from);
    const list =
      kind === "profit" ? report.products : [...report.products].sort((a, b) => b.qty - a.qty);
    return {
      kind,
      text:
        kind === "profit"
          ? `You made ${formatCurrency(report.profit)} in ${month} on sales of ${formatCurrency(report.billed)}. These earned the most.`
          : `These sold the most in ${month}.`,
      rows: list.slice(0, ROWS).map((item) => ({
        id: item.id,
        name: item.name,
        detail: `${item.qty} sold`,
        value: formatCurrency(kind === "profit" ? item.profit : item.billed),
      })),
    };
  }
  return null;
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

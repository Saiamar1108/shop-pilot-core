import type { Invoice, Product } from "@/lib/api";
import { findBills, rangeOf, type Period, type Range } from "@/lib/bill-book";
import { formatCurrency } from "@/lib/currency";
import { paymentsFor } from "@/lib/day-book";

const SHELF_DAYS = 30;
const ENOUGH_BILLS = 10;

export type Bar = { key: string; label: string; name: string; billed: number; profit: number };
export type Earner = { id: string; name: string; qty: number; billed: number; profit: number };
export type Report = {
  billed: number;
  profit: number;
  collected: number;
  bills: number;
  /** Sales left out of profit, because the product had no cost price then. */
  noCost: number;
  bars: Bar[];
  products: Earner[];
  categories: Earner[];
  customers: Earner[];
  /** The same stretch of time before this one, or nothing to compare with. */
  before: { billed: number; profit: number; label: string } | null;
};

const round = (value: number) => Number(value.toFixed(2));
const day = (date: Date, shift = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + shift);
const format = (date: Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-IN", options).format(date);

function earned(invoice: Invoice) {
  let profit = 0;
  let noCost = 0;
  for (const item of invoice.lineItems) {
    const cost = Number(item.costPrice);
    if (cost > 0) profit += (item.unitPrice - cost) * item.quantity;
    else noCost += item.lineTotal;
  }
  return { profit, noCost };
}

function totals(invoices: Invoice[]) {
  return {
    billed: round(invoices.reduce((sum, invoice) => sum + invoice.amount, 0)),
    profit: round(invoices.reduce((sum, invoice) => sum + earned(invoice).profit, 0)),
  };
}

/** The same length of time before, ending at the same time of day. */
function rangeBefore(period: Period, now: Date): { range: Range; label: string } | null {
  const shifted = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  if (period === "today")
    return { range: { from: day(now, -1), before: shifted(1) }, label: "yesterday by this time" };
  if (period === "week")
    return { range: { from: day(now, -13), before: shifted(7) }, label: "the 7 days before" };
  if (period === "month") {
    const lastDay = new Date(now.getFullYear(), now.getMonth(), 0).getDate();
    const sameTime = new Date(now);
    sameTime.setDate(1);
    sameTime.setMonth(now.getMonth() - 1);
    sameTime.setDate(Math.min(now.getDate(), lastDay));
    return {
      range: { from: new Date(now.getFullYear(), now.getMonth() - 1, 1), before: sameTime },
      label: "last month by this day",
    };
  }
  return null;
}

/** Hours for one day, days for up to two months, months beyond that. */
function emptyBars(from: Date, to: Date): { bars: Bar[]; keyOf: (date: Date) => string } {
  const days = Math.round((day(to).getTime() - day(from).getTime()) / 86_400_000) + 1;
  const blank = { billed: 0, profit: 0 };
  if (days <= 1) {
    const keyOf = (date: Date) => String(date.getHours());
    const bars = Array.from({ length: 24 }, (_, hour) => {
      const name = format(new Date(2000, 0, 1, hour), { hour: "numeric" });
      return { key: String(hour), label: hour % 6 === 0 ? name : "", name, ...blank };
    });
    return { bars, keyOf };
  }
  if (days <= 62) {
    const keyOf = (date: Date) => day(date).toDateString();
    const every = days <= 7 ? 1 : Math.ceil(days / 5);
    const bars = Array.from({ length: days }, (_, index) => {
      const date = day(from, index);
      const label =
        days <= 7
          ? format(date, { weekday: "short" })
          : (days - 1 - index) % every === 0
            ? `${date.getDate()} ${format(date, { month: "short" })}`
            : "";
      const name = `${format(date, { weekday: "long" })}, ${date.getDate()} ${format(date, { month: "short" })}`;
      return { key: keyOf(date), label, name, ...blank };
    });
    return { bars, keyOf };
  }
  const keyOf = (date: Date) => `${date.getFullYear()}-${date.getMonth()}`;
  const months = (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth() + 1;
  const every = Math.ceil(months / 12);
  const bars = Array.from({ length: months }, (_, index) => {
    const date = new Date(from.getFullYear(), from.getMonth() + index, 1);
    return {
      key: keyOf(date),
      label: (months - 1 - index) % every === 0 ? format(date, { month: "short" }) : "",
      name: `${format(date, { month: "long" })} ${date.getFullYear()}`,
      ...blank,
    };
  });
  return { bars, keyOf };
}

function addTo(
  list: Map<string, Earner>,
  id: string,
  name: string,
  add: Omit<Earner, "id" | "name">,
) {
  const item = list.get(id) ?? { id, name, qty: 0, billed: 0, profit: 0 };
  item.qty += add.qty;
  item.billed = round(item.billed + add.billed);
  item.profit = round(item.profit + add.profit);
  list.set(id, item);
}

export function buildReport({
  invoices,
  products,
  period,
  now,
  custom,
}: {
  invoices: Invoice[];
  products: Product[];
  period: Period;
  now: Date;
  custom?: { from: string; to: string };
}): Report {
  const range = rangeOf(period, now, custom);
  const bills = findBills(invoices, { range });
  const oldest = bills.reduce(
    (first, invoice) => (invoice.createdAt < first ? invoice.createdAt : first),
    now.toISOString(),
  );
  const last = range.before ? day(range.before, -1) : now;
  const { bars, keyOf } = emptyBars(range.from ?? new Date(oldest), last < now ? last : now);
  const barOf = new Map(bars.map((bar) => [bar.key, bar]));
  const category = new Map(products.map((product) => [product.id, product.category]));
  const byProduct = new Map<string, Earner>();
  const byCategory = new Map<string, Earner>();
  const byCustomer = new Map<string, Earner>();
  let noCost = 0;

  for (const invoice of bills) {
    const gain = earned(invoice);
    noCost += gain.noCost;
    const bar = barOf.get(keyOf(new Date(invoice.createdAt)));
    if (bar) {
      bar.billed = round(bar.billed + invoice.amount);
      bar.profit = round(bar.profit + gain.profit);
    }
    addTo(byCustomer, invoice.customerId, invoice.customer, {
      qty: 1,
      billed: invoice.amount,
      profit: gain.profit,
    });
    for (const item of invoice.lineItems) {
      const cost = Number(item.costPrice);
      const add = {
        qty: item.quantity,
        billed: item.lineTotal,
        profit: cost > 0 ? (item.unitPrice - cost) * item.quantity : 0,
      };
      addTo(byProduct, item.productId, item.productName, add);
      const group = category.get(item.productId) ?? "No longer sold";
      addTo(byCategory, group, group, add);
    }
  }

  const earlier = rangeBefore(period, now);
  return {
    ...totals(bills),
    collected: round(
      invoices
        .flatMap(paymentsFor)
        .filter((payment) => {
          const when = new Date(payment.at);
          return (!range.from || when >= range.from) && (!range.before || when < range.before);
        })
        .reduce((sum, payment) => sum + payment.amount, 0),
    ),
    bills: bills.length,
    noCost: round(noCost),
    bars,
    products: [...byProduct.values()].sort((a, b) => b.profit - a.profit || b.billed - a.billed),
    categories: [...byCategory.values()].sort((a, b) => b.billed - a.billed),
    customers: [...byCustomer.values()].sort((a, b) => b.billed - a.billed),
    before: earlier && {
      ...totals(findBills(invoices, { range: earlier.range })),
      label: earlier.label,
    },
  };
}

/** Stock that nobody has bought for a month, and the money tied up in it. */
export function notSelling(products: Product[], invoices: Invoice[], now: Date) {
  const sold = new Set(
    findBills(invoices, { range: { from: day(now, -SHELF_DAYS) } }).flatMap((invoice) =>
      invoice.lineItems.map((item) => item.productId),
    ),
  );
  return products
    .filter((product) => product.stock > 0 && !sold.has(product.id))
    .map((product) => ({
      id: product.id,
      name: product.name,
      stock: product.stock,
      value: round(product.stock * (product.costPrice ?? 0)),
    }))
    .sort((a, b) => b.value - a.value);
}

/** The hour with the most bills. Too few bills say nothing about a habit. */
export function busiestHour(invoices: Invoice[]) {
  if (invoices.length < ENOUGH_BILLS) return null;
  const hours = new Array<number>(24).fill(0);
  for (const invoice of invoices) hours[new Date(invoice.createdAt).getHours()] += 1;
  return hours.indexOf(Math.max(...hours));
}

export function changeText(value: number, before: number, label: string) {
  const change = Math.round(value) - Math.round(before);
  if (change === 0) return `The same as ${label}`;
  return `${formatCurrency(Math.abs(change))} ${change > 0 ? "more" : "less"} than ${label}`;
}

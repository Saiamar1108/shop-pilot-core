import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let book;
let extras;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  book = await app.load("/src/lib/bill-book.ts");
  extras = await app.load("/src/lib/invoice/intelligence.ts");
});
after(() => app?.close());

const now = new Date(2026, 5, 17, 18, 0); // a Wednesday
const bill = (id, when, fields = {}) => ({
  id,
  customerId: "asha",
  customer: "Asha Rao",
  createdAt: when.toISOString(),
  status: "paid",
  amount: 100,
  paidAmount: 100,
  pendingAmount: 0,
  lineItems: [{ productId: "salt", productName: "Tata Salt 1kg", quantity: 1, unitPrice: 100 }],
  ...fields,
});
const unpaid = { status: "pending", paidAmount: 0, pendingAmount: 100 };
const ids = (bills) => bills.map((item) => item.id);

test("bills are grouped by day, newest first, with each day's total", () => {
  const days = book.byDay(
    [
      bill("old", new Date(2026, 5, 3, 9)),
      bill("morning", new Date(2026, 5, 17, 9)),
      bill("yesterday", new Date(2026, 5, 16, 23, 59)),
      bill("evening", new Date(2026, 5, 17, 17), { amount: 50 }),
    ],
    now,
  );
  assert.deepEqual(
    days.map((day) => [day.label, day.total, ids(day.bills)]),
    [
      ["Today", 150, ["evening", "morning"]],
      ["Yesterday", 100, ["yesterday"]],
      ["Wednesday, 3 June", 100, ["old"]],
    ],
  );
});

test("a bill from another year says which year", () => {
  const [day] = book.byDay([bill("old", new Date(2025, 11, 31, 9))], now);
  assert.equal(day.label, "Wednesday, 31 December 2025");
});

test("a period covers whole local days, from midnight to midnight", () => {
  const bills = [
    bill("just-after-midnight", new Date(2026, 5, 17, 0, 1)),
    bill("late-last-night", new Date(2026, 5, 16, 23, 59)),
    bill("six-days-ago", new Date(2026, 5, 11, 0, 0)),
    bill("a-week-ago", new Date(2026, 5, 10, 23, 59)),
    bill("last-month", new Date(2026, 4, 31, 12)),
  ];
  const during = (period, custom) =>
    ids(book.findBills(bills, { range: book.rangeOf(period, now, custom) }));
  assert.deepEqual(during("today"), ["just-after-midnight"]);
  assert.deepEqual(during("week"), ["just-after-midnight", "late-last-night", "six-days-ago"]);
  assert.equal(during("month").length, 4);
  assert.equal(during("any").length, 5);
  assert.deepEqual(during("custom", { from: "2026-06-16", to: "2026-06-16" }), ["late-last-night"]);
  assert.equal(during("custom", { from: "2026-06-16", to: "" }).length, 2);
});

test("a bill is found by customer, number or product, in any order of words", () => {
  const bills = [
    bill("FM-2026-0007", now),
    bill("FM-2026-0008", now, { customer: "Ravi Kumar", lineItems: [] }),
  ];
  const find = (query) => ids(book.findBills(bills, { query }));
  assert.deepEqual(find("rao asha"), ["FM-2026-0007"]);
  assert.deepEqual(find("0008"), ["FM-2026-0008"]);
  assert.deepEqual(find("SALT"), ["FM-2026-0007"]);
  assert.deepEqual(find("("), []);
});

test("not paid includes bills paid in part", () => {
  const bills = [
    bill("paid", now),
    bill("part", now, { status: "partial", paidAmount: 40, pendingAmount: 60 }),
    bill("none", now, unpaid),
  ];
  assert.deepEqual(ids(book.findBills(bills, { unpaidOnly: true })), ["part", "none"]);
});

test("a regular's weekly order is not a duplicate, the same bill minutes apart is", () => {
  const same = extras.detectDuplicateInvoices([
    bill("last-week", new Date(2026, 5, 10, 10, 0)),
    bill("this-week", new Date(2026, 5, 17, 10, 0)),
    bill("again", new Date(2026, 5, 17, 10, 4)),
    bill("other", new Date(2026, 5, 17, 10, 5), { customerId: "ravi" }),
  ]);
  assert.deepEqual([...same.entries()], [["again", "this-week"]]);
});

test("the exported file has real dates and cannot run formulas", () => {
  const csv = extras.invoicesCsv([
    bill("FM-1", new Date(2026, 5, 17, 9, 5), { customer: '=HYPERLINK("x")', ...unpaid }),
  ]);
  const [, row] = csv.split("\n");
  assert.equal(row, `"FM-1","'=HYPERLINK(""x"")","2026-06-17 09:05","Not paid","100","0","100",""`);
});

test("a day can add up what is still owed instead of what was billed", () => {
  const part = { status: "partial", paidAmount: 40, pendingAmount: 60 };
  const [day] = book.byDay(
    [bill("part", now, part), bill("none", now, unpaid)],
    now,
    (item) => item.pendingAmount,
  );
  assert.equal(day.total, 160);
});

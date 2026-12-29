import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let report;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  report = await app.load("/src/lib/report.ts");
});
after(() => app?.close());

const now = new Date(2026, 5, 17, 18, 0); // Wednesday 17 June, 6pm
const at = (month, day, hour = 11) => new Date(2026, month, day, hour).toISOString();
let next = 0;
const bill = (when, items, fields = {}) => {
  const amount = items.reduce((sum, [, qty, price]) => sum + qty * price, 0);
  return {
    id: `B${(next += 1)}`,
    customerId: "asha",
    customer: "Asha",
    createdAt: when,
    status: "paid",
    amount,
    paidAmount: amount,
    paidAt: when,
    pendingAmount: 0,
    paymentHistory: [],
    lineItems: items.map(([productId, quantity, unitPrice, costPrice = unitPrice / 2]) => ({
      productId,
      productName: productId,
      quantity,
      unitPrice,
      costPrice,
      lineTotal: quantity * unitPrice,
    })),
    ...fields,
  };
};
const products = [
  { id: "salt", name: "Salt", category: "Grocery", stock: 5, costPrice: 10 },
  { id: "soap", name: "Soap", category: "Care", stock: 20, costPrice: 30 },
  { id: "tea", name: "Tea", category: "Grocery", stock: 0, costPrice: 100 },
];

test("seven days are whole local days with empty ones kept, and add up", () => {
  const made = report.buildReport({
    invoices: [
      bill(at(5, 17), [["salt", 2, 20]]),
      bill(at(5, 11, 0), [["soap", 1, 60]]),
      bill(at(5, 10, 23), [["soap", 9, 60]]),
    ],
    products,
    period: "week",
    now,
  });
  assert.equal(made.bars.length, 7);
  assert.deepEqual(
    made.bars.map((bar) => bar.billed),
    [60, 0, 0, 0, 0, 0, 40],
  );
  assert.equal(made.billed, 100);
  assert.equal(made.profit, 50);
  assert.equal(made.bills, 2);
});

test("it is compared with the same stretch of time before, not a longer one", () => {
  const made = report.buildReport({
    invoices: [
      bill(at(5, 17), [["salt", 1, 100]]),
      bill(at(5, 10, 17), [["salt", 1, 70]]), // a week ago, earlier in the day than now
      bill(at(5, 10, 19), [["salt", 1, 500]]), // a week ago, but later than now
    ],
    products,
    period: "week",
    now,
  });
  assert.equal(made.before.billed, 70);
});

test("all time is shown by month and compared with nothing", () => {
  const made = report.buildReport({
    invoices: [bill(at(3, 2), [["salt", 1, 10]]), bill(at(5, 1), [["salt", 1, 30]])],
    products,
    period: "any",
    now,
  });
  assert.deepEqual(
    made.bars.map((bar) => [bar.label, bar.billed]),
    [
      ["Apr", 10],
      ["May", 0],
      ["Jun", 30],
    ],
  );
  assert.equal(made.before, null);
});

test("products are ranked by what they earn, and categories add them up", () => {
  const made = report.buildReport({
    invoices: [
      bill(at(5, 17), [
        ["salt", 10, 20, 19],
        ["soap", 1, 60, 30],
        ["tea", 1, 200, 150],
      ]),
    ],
    products,
    period: "week",
    now,
  });
  assert.deepEqual(
    made.products.map((item) => [item.name, item.profit]),
    [
      ["tea", 50],
      ["soap", 30],
      ["salt", 10],
    ],
  );
  assert.deepEqual(
    made.categories.map((item) => [item.name, item.billed]),
    [
      ["Grocery", 400],
      ["Care", 60],
    ],
  );
});

test("a sale without a cost price is left out of profit and said so", () => {
  const made = report.buildReport({
    invoices: [
      bill(at(5, 17), [
        ["salt", 1, 100, 0],
        ["soap", 1, 60, 30],
      ]),
    ],
    products,
    period: "week",
    now,
  });
  assert.equal(made.profit, 30);
  assert.equal(made.noCost, 100);
});

test("money sitting on the shelf is stock that has not sold for a month", () => {
  const stuck = report.notSelling(
    products,
    [bill(at(5, 1), [["salt", 1, 20]]), bill(at(3, 1), [["soap", 1, 60]])],
    now,
  );
  assert.deepEqual(
    stuck.map((item) => [item.name, item.value]),
    [["Soap", 600]],
  );
});

test("the busiest hour is found, and only claimed when there are enough bills", () => {
  const many = Array.from({ length: 12 }, (_, i) =>
    bill(at(5, 17, i < 9 ? 17 : 9), [["salt", 1, 10]]),
  );
  assert.equal(report.busiestHour(many), 17);
  assert.equal(report.busiestHour(many.slice(0, 3)), null);
});

test("the change is described in money, up or down", () => {
  assert.equal(report.changeText(120, 100, "the 7 days before"), "₹20 more than the 7 days before");
  assert.equal(report.changeText(80, 100, "last month"), "₹20 less than last month");
  assert.equal(report.changeText(100, 100, "last month"), "The same as last month");
});

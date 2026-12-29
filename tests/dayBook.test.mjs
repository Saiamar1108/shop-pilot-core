import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let book;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  book = await app.load("/src/lib/day-book.ts");
});
after(() => app?.close());

const now = new Date(2026, 5, 15, 18, 0);
const at = (daysAgo, hour = 11) => new Date(2026, 5, 15 - daysAgo, hour).toISOString();
const bill = (id, fields) => ({
  id,
  customerId: fields.customer,
  createdAt: at(0),
  dueDate: null,
  status: "paid",
  total: 100,
  paidAmount: 100,
  pendingAmount: 0,
  paymentHistory: [],
  lineItems: [],
  ...fields,
});
const paid = (amount, when, note = "Full payment received") => ({ amount, paidAt: when, note });
const owes = (id, customer, amount, daysAgo) =>
  bill(id, {
    customer,
    status: "pending",
    total: amount,
    paidAmount: 0,
    pendingAmount: amount,
    amount,
    createdAt: at(daysAgo),
  });

test("money counts on the day it arrives, not the day of the bill", () => {
  const invoices = [
    bill("old-paid-today", {
      customer: "Asha",
      createdAt: at(9),
      paymentHistory: [paid(100, at(0, 12))],
    }),
    bill("paid-yesterday", {
      customer: "Ravi",
      createdAt: at(1),
      paymentHistory: [paid(100, at(1))],
    }),
    bill("today", { customer: "Imran", paymentHistory: [paid(100, at(0, 15))] }),
  ];

  const payments = book.paymentsOn(invoices, now);

  assert.deepEqual(
    payments.map((p) => p.invoiceId),
    ["today", "old-paid-today"],
  );
  assert.equal(book.sum(payments), 200);
});

test("part payments are not counted twice", () => {
  // The server stores each part payment as the running total, and the last as the rest.
  const invoice = bill("parts", {
    customer: "Asha",
    total: 1000,
    paidAmount: 1000,
    paymentHistory: [
      paid(300, at(1), "Partial payment received"),
      paid(500, at(0, 10), "Partial payment received"),
      paid(500, at(0, 16)),
    ],
  });

  assert.equal(book.sum(book.paymentsOn([invoice], now)), 700);
});

test("older bills without a payment list still count", () => {
  const invoice = bill("legacy", { customer: "Asha", createdAt: at(5), paidAt: at(0) });

  assert.equal(book.sum(book.paymentsOn([invoice], now)), 100);
});

test("adds up what each person owes, largest first, with the oldest date", () => {
  const debts = book.whoOwes(
    [owes("1", "Asha", 200, 2), owes("2", "Ravi", 500, 3), owes("3", "Asha", 400, 8)],
    now,
  );

  assert.deepEqual(
    debts.map(({ customer, amount, days }) => [customer, amount, days]),
    [
      ["Asha", 600, 8],
      ["Ravi", 500, 3],
    ],
  );
});

const product = (id, stock, fields) => ({
  id,
  name: id,
  stock,
  minStock: 10,
  price: 10,
  ...fields,
});
const sold = (id, quantity, daysAgo) =>
  bill(`${id}-${daysAgo}`, {
    customer: "x",
    createdAt: at(daysAgo),
    lineItems: [{ productId: id, quantity }],
  });

test("lists what runs out soonest, using real sales", () => {
  const low = book.runningLow(
    [product("slow", 4), product("fast", 6), product("plenty", 80), product("gone", 0)],
    [sold("fast", 14, 1), sold("fast", 14, 5), sold("slow", 2, 3)],
    now,
  );

  assert.deepEqual(
    low.map(({ name, daysLeft }) => [name, daysLeft]),
    [
      ["gone", 0],
      ["fast", 3],
      ["slow", null],
    ],
  );
});

const steps = (invoices, products, reminded = []) =>
  book
    .nextSteps({ invoices, products, now, remindedToday: new Set(reminded) })
    .map((s) => [s.kind, s.name]);

test("an overdue debt comes first, then an empty shelf that sells, then newer debts", () => {
  const invoices = [
    owes("1", "Sneha", 3500, 9),
    owes("2", "Imran", 500, 2),
    sold("tea", 14, 1),
    sold("tea", 14, 3),
  ];

  assert.deepEqual(steps(invoices, [product("tea", 0)]), [
    ["remind", "Sneha"],
    ["restock", "tea"],
    ["remind", "Imran"],
  ]);
});

test("does not nag about someone already reminded today", () => {
  assert.deepEqual(steps([owes("1", "Sneha", 3500, 9)], [], ["Sneha"]), [["bill", undefined]]);
});

test("a quiet day suggests making a bill", () => {
  assert.deepEqual(steps([], [product("tea", 50)]), [["bill", undefined]]);
});

test("remembers what changed since the Overview was last open, once", async () => {
  const changes = await app.load("/src/lib/shop-changes.ts");
  changes.noteSale({
    invoiceId: "A",
    amount: 1268,
    stock: [{ productId: "maggi", name: "Maggi", before: 11, after: 6 }],
  });
  changes.notePayment("A", 1268);
  changes.noteSale({
    invoiceId: "B",
    amount: 300,
    stock: [{ productId: "maggi", name: "Maggi", before: 6, after: 4 }],
  });

  assert.deepEqual(changes.takeChanges(), {
    paid: 1268,
    paidIds: ["A"],
    billed: 1568,
    stock: [{ productId: "maggi", name: "Maggi", before: 11, after: 4 }],
  });
  assert.equal(changes.takeChanges(), null);
});

test("the last days run oldest to newest, with empty days as zero", async () => {
  const { lastDays } = await app.load("/src/lib/day-book.ts");
  const at = (day, hour) => new Date(2026, 5, day, hour).toISOString();
  const bill = (id, day, amount) => ({
    id,
    customer: "Asha",
    customerId: "c1",
    paidAmount: amount,
    createdAt: at(day, 10),
    paidAt: at(day, 11),
    paymentHistory: [{ amount, paidAt: at(day, 11), note: "Full payment received" }],
    lineItems: [],
  });
  const days = lastDays(
    [bill("a", 20, 100), bill("b", 20, 50), bill("c", 18, 30), bill("d", 10, 999)],
    new Date(2026, 5, 20, 18),
    3,
  );
  assert.deepEqual(
    days.map((day) => [day.date.getDate(), day.amount]),
    [
      [18, 30],
      [19, 0],
      [20, 150],
    ],
  );
});

test("old and new part payments on one bill both count only the new money", () => {
  const amounts = book
    .paymentsFor(
      bill("mixed", {
        customer: "Asha",
        total: 1000,
        paymentHistory: [
          paid(300, at(3), "Partial payment received"),
          paid(500, at(2), "Partial payment received"),
          paid(100, at(1), "Part payment received"),
          paid(400, at(0)),
        ],
      }),
    )
    .map((payment) => payment.amount);
  assert.deepEqual(amounts, [300, 200, 100, 400]);
});

test("a product already on order is not suggested for ordering again", () => {
  const shop = {
    invoices: [],
    products: [
      { id: "eggs", name: "Eggs", stock: 0, minStock: 10 },
      { id: "milk", name: "Milk", stock: 0, minStock: 10 },
    ],
    now,
    remindedToday: new Set(),
  };
  const names = (onOrder) =>
    book.nextSteps({ ...shop, onOrder }).map((step) => step.name ?? step.kind);
  assert.deepEqual(names(new Set(["eggs"])), ["Milk"]);
  assert.deepEqual(names(new Set(["eggs", "milk"])), ["bill"]);
});

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let dues;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  dues = await app.load("/src/lib/dues.ts");
});
after(() => app?.close());

const bill = (id, day, total, paidAmount = 0, customerId = "sneha") => ({
  id,
  _id: `db-${id}`,
  customerId,
  createdAt: new Date(2026, 5, day).toISOString(),
  status: paidAmount === total ? "paid" : paidAmount > 0 ? "partial" : "pending",
  amount: total,
  total,
  paidAmount,
  pendingAmount: total - paidAmount,
});

test("a payment settles the oldest bills first", () => {
  const plan = dues.spreadPayment([bill("new", 9, 500), bill("old", 1, 300)], 450);
  assert.deepEqual(plan, [
    { invoiceId: "old", recordId: "db-old", received: 300, body: { status: "paid" } },
    {
      invoiceId: "new",
      recordId: "db-new",
      received: 150,
      body: { status: "partial", paidAmount: 150 },
    },
  ]);
});

test("a part-paid bill is told the total so far, not just the new money", () => {
  const [step] = dues.spreadPayment([bill("a", 1, 1000, 300)], 200);
  assert.equal(step.received, 200);
  assert.deepEqual(step.body, { status: "partial", paidAmount: 500 });
});

test("paying everything leaves no bill partly paid, paise included", () => {
  const plan = dues.spreadPayment([bill("a", 1, 0.1), bill("b", 2, 0.2)], 0.3);
  assert.deepEqual(
    plan.map((step) => step.body.status),
    ["paid", "paid"],
  );
});

test("paid bills are skipped and extra money is not invented a home", () => {
  const plan = dues.spreadPayment([bill("done", 1, 100, 100), bill("due", 2, 50)], 80);
  assert.deepEqual(
    plan.map((step) => [step.invoiceId, step.received]),
    [["due", 50]],
  );
});

test("an amount is only accepted if it can be saved as typed", () => {
  assert.equal(dues.amountProblem("", 500), "Enter the amount you received.");
  assert.equal(dues.amountProblem("0", 500), "Enter the amount you received.");
  assert.equal(dues.amountProblem("600", 500), "They owe ₹500. Enter that or less.");
  assert.equal(dues.amountProblem("500", 500), null);
  assert.equal(dues.amountProblem("49.50", 500), null);
});

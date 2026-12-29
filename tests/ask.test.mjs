import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let ask;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  ask = await app.load("/src/lib/ask.ts");
});
after(() => app?.close());

const now = new Date(2026, 5, 17, 18, 0);
const at = (day, hour = 11) => new Date(2026, 5, day, hour).toISOString();
const line = {
  productId: "salt",
  productName: "Salt",
  quantity: 4,
  unitPrice: 25,
  costPrice: 20,
  lineTotal: 100,
};
const shop = {
  invoices: [
    {
      id: "B1",
      customerId: "asha",
      customer: "Asha Rao",
      createdAt: at(17),
      status: "paid",
      amount: 100,
      paidAmount: 100,
      paidAt: at(17),
      pendingAmount: 0,
      paymentHistory: [],
      lineItems: [line],
    },
    {
      id: "B2",
      customerId: "ravi",
      customer: "Ravi",
      createdAt: at(8),
      status: "pending",
      amount: 300,
      paidAmount: 0,
      pendingAmount: 300,
      paymentHistory: [],
      lineItems: [{ ...line, quantity: 12, lineTotal: 300 }],
    },
  ],
  products: [
    {
      id: "salt",
      name: "Salt",
      category: "Grocery",
      stock: 2,
      minStock: 10,
      price: 25,
      costPrice: 20,
    },
    {
      id: "soap",
      name: "Soap",
      category: "Care",
      stock: 40,
      minStock: 10,
      price: 60,
      costPrice: 30,
    },
  ],
  orders: [],
};
const answer = (question, over = {}) => ask.answerFor(question, { ...shop, ...over }, now);

test("who owes money is answered with names, amounts and a reminder", () => {
  for (const question of [
    "Who hasn't paid yet?",
    "who owes me money",
    "kisne paise nahi diye",
    "udhaar",
  ]) {
    const reply = answer(question);
    assert.equal(reply.kind, "owed", question);
    assert.match(reply.text, /₹300/);
    assert.deepEqual(
      reply.rows.map((row) => [row.id, row.name, row.value]),
      [["ravi", "Ravi", "₹300"]],
    );
  }
});

test("what to order leaves out what is already on its way", () => {
  assert.deepEqual(
    answer("What should I reorder?").rows.map((row) => row.id),
    ["salt"],
  );
  const orders = [
    { status: "Sent", items: [{ product: "salt", quantity: 9, receivedQuantity: 0 }] },
  ];
  assert.match(answer("what is running low", { orders }).text, /already on order/);
});

test("today, best sellers and profit are answered from the shop's own bills", () => {
  assert.match(answer("How is my business today?").text, /₹100.*1 bill/);
  assert.deepEqual(answer("What sells best?").rows[0].name, "Salt");
  assert.match(answer("how much profit did I make this month").text, /₹/);
});

test("a question it does not know is passed on, not guessed", () => {
  assert.equal(answer("Should I open a second shop?"), null);
  assert.equal(answer("What is the GST rate on soap?"), null);
  assert.equal(answer("Did Ravi pay for the soap I sold him in May?"), null);
});

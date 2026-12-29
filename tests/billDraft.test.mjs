import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let bill;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  bill = await app.load("/src/lib/bill.ts");
});
after(() => app?.close());

const products = [
  { id: "atta", name: "Atta 5kg", price: 320, stock: 14 },
  { id: "maggi", name: "Maggi", price: 120, stock: 3 },
  { id: "eggs", name: "Eggs", price: 190, stock: 0 },
];
const order = (fields) => ({
  heard: "",
  customerId: null,
  customerName: null,
  customerChoices: [],
  lines: [],
  suggestions: [],
  clarifications: [],
  action: null,
  ...fields,
});
const said = (productId, qty) => ({ productId, productName: productId, qty, price: 0 });

test("adds what was said at today's price", () => {
  const { lines, questions } = bill.addOrder([], order({ lines: [said("atta", 2)] }), products);

  assert.deepEqual(lines, [{ productId: "atta", name: "Atta 5kg", qty: 2, price: 320 }]);
  assert.deepEqual(questions, []);
});

test("saying it again adds to the same line and keeps an edited price", () => {
  const start = [{ productId: "atta", name: "Atta 5kg", qty: 2, price: 300 }];

  const { lines } = bill.addOrder(start, order({ lines: [said("atta", 1)] }), products);

  assert.deepEqual(lines, [{ productId: "atta", name: "Atta 5kg", qty: 3, price: 300 }]);
});

test("asks instead of billing more than there is", () => {
  const start = [{ productId: "maggi", name: "Maggi", qty: 1, price: 120 }];

  const { lines, questions } = bill.addOrder(start, order({ lines: [said("maggi", 5)] }), products);

  assert.deepEqual(lines, start);
  assert.equal(questions[0].kind, "stock");
  assert.equal(questions[0].left, 2);
});

test("says when something is out of stock", () => {
  const { lines, questions } = bill.addOrder([], order({ lines: [said("eggs", 1)] }), products);

  assert.deepEqual(lines, []);
  assert.equal(questions[0].left, 0);
});

test("asks who first, then about products, then about unknown words", () => {
  const { questions } = bill.addOrder(
    [],
    order({
      customerChoices: [
        { id: "1", name: "Rahul A" },
        { id: "2", name: "Rahul B" },
      ],
      suggestions: [{ originalSegment: "two milk", qty: 2, candidates: [] }],
      clarifications: ["zzyzx"],
    }),
    products,
  );

  assert.deepEqual(
    questions.map((question) => question.kind),
    ["customer", "product", "unknown"],
  );
});

test("finds what a customer usually buys, with their latest quantity", () => {
  const invoice = (customerId, day, items) => ({
    customerId,
    createdAt: `2026-01-0${day}T10:00:00Z`,
    lineItems: items.map(([productId, quantity]) => ({ productId, quantity })),
  });
  const invoices = [
    invoice("rahul", 1, [
      ["atta", 1],
      ["maggi", 5],
    ]),
    invoice("rahul", 3, [
      ["atta", 2],
      ["eggs", 1],
    ]),
    invoice("priya", 4, [
      ["eggs", 1],
      ["eggs", 1],
    ]),
    invoice("rahul", 2, [
      ["maggi", 4],
      ["eggs", 1],
    ]),
  ];

  assert.deepEqual(bill.usualItems("rahul", invoices, products), [
    { productId: "atta", name: "Atta 5kg", qty: 2 },
    { productId: "maggi", name: "Maggi", qty: 3 },
  ]);
  assert.deepEqual(bill.usualItems("nobody", invoices, products), []);
});

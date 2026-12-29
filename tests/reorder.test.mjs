import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let reorder;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  reorder = await app.load("/src/lib/reorder.ts");
});
after(() => app?.close());

const product = (id, fields) => ({
  id,
  name: id,
  stock: 5,
  targetStock: 50,
  costPrice: 10,
  price: 15,
  defaultSupplier: "dairy",
  ...fields,
});
const suppliers = [
  { _id: "dairy", supplierName: "Dairy Fresh Co.", mobileNumber: "9876543210", isActive: true },
  { _id: "mills", supplierName: "Flour Mills", mobileNumber: "", isActive: true },
];

test("a suggested order fills the shelf back to its target", () => {
  assert.equal(reorder.suggestedQty(product("milk")), 45);
  assert.equal(reorder.suggestedQty(product("milk", { stock: 60 })), 1);
  assert.equal(reorder.suggestedQty(product("milk", { targetStock: undefined })), 45);
});

test("one order per supplier, and products without one are set aside", () => {
  const { orders, missing } = reorder.groupBySupplier(
    { milk: { qty: 10 }, atta: { qty: 2 }, curd: { qty: 3 }, soap: { qty: 4 } },
    [
      product("milk"),
      product("atta", { defaultSupplier: { _id: "mills" } }),
      product("curd"),
      product("soap", { defaultSupplier: null }),
    ],
    suppliers,
  );
  assert.deepEqual(
    orders.map((order) => [
      order.supplier.supplierName,
      order.lines.map((line) => line.qty),
      order.total,
    ]),
    [
      ["Dairy Fresh Co.", [10, 3], 130],
      ["Flour Mills", [2], 20],
    ],
  );
  assert.deepEqual(
    missing.map((item) => item.id),
    ["soap"],
  );
});

test("a supplier chosen for this order beats the usual one", () => {
  const { orders } = reorder.groupBySupplier(
    { milk: { qty: 1, supplierId: "mills" } },
    [product("milk")],
    suppliers,
  );
  assert.equal(orders[0].supplier._id, "mills");
});

test("the supplier used last time is suggested when there is no usual one", () => {
  const soap = product("soap", {
    defaultSupplier: null,
    purchaseHistory: [
      { supplier: "dairy", purchaseDate: "2026-01-01" },
      { supplier: "mills", purchaseDate: "2026-03-01" },
    ],
  });
  assert.equal(reorder.supplierFor(soap, suppliers)._id, "mills");
});

test("an order that was saved without a reply is recognised, older ones are not", () => {
  const order = {
    supplier: suppliers[0],
    lines: [
      { productId: "milk", qty: 10 },
      { productId: "curd", qty: 3 },
    ],
  };
  const saved = (id, items) => ({
    _id: id,
    supplier: { _id: "dairy" },
    items: items.map(([product, quantity]) => ({ product, quantity })),
  });
  const same = [
    ["curd", 3],
    ["milk", 10],
  ];
  const known = new Set(["old"]);
  assert.equal(reorder.findSaved(order, [saved("old", same)], known), undefined);
  assert.equal(reorder.findSaved(order, [saved("new", [["milk", 9]])], known), undefined);
  assert.equal(
    reorder.findSaved(order, [saved("old", same), saved("new", same)], known)._id,
    "new",
  );
});

test("only what has not arrived yet counts as on order", () => {
  const order = (status, quantity, receivedQuantity) => ({
    status,
    items: [{ product: "milk", quantity, receivedQuantity }],
  });
  const waiting = reorder.onOrder([
    order("Sent", 10, 4),
    order("Draft", 5, 0),
    order("Received", 50, 50),
    order("Cancelled", 20, 0),
  ]);
  assert.equal(waiting.get("milk"), 11);
});

test("the message to a supplier has the shop, the order number and every line", () => {
  const text = reorder.orderMessage(
    {
      number: "PO-2026-0013",
      contact: "Anil Milkwala",
      lines: [
        { name: "Amul Milk 1L", qty: 10 },
        { name: "Curd 500g", qty: 3 },
      ],
    },
    "FreshMart",
  );
  assert.match(text, /^Hello Anil, an order from FreshMart \(PO-2026-0013\):/);
  assert.match(text, /\n10 x Amul Milk 1L\n3 x Curd 500g\n/);
});

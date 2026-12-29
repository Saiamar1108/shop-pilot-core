import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let orders;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  orders = await app.load("/src/lib/orders.ts");
});
after(() => app?.close());

const now = new Date(2026, 5, 17, 18, 0);
const day = (shift, hour = 10) => new Date(2026, 5, 17 + shift, hour).toISOString();
const line = (product, quantity, receivedQuantity = 0, purchasePrice = 10) => ({
  product,
  productName: product,
  quantity,
  receivedQuantity,
  purchasePrice,
});
const order = (fields) => ({
  _id: "po1",
  purchaseOrderNumber: "PO-1",
  supplier: "dairy",
  supplierName: "Dairy",
  status: "Sent",
  createdAt: day(-3),
  items: [line("milk", 10)],
  totalAmount: 100,
  ...fields,
});
const label = (fields) => orders.stateOf(order(fields), now).label;

test("an order says in plain words where it is", () => {
  assert.equal(label({ status: "Draft" }), "Not sent yet");
  assert.equal(label({ sentAt: day(-2) }), "Sent 2 days ago");
  assert.equal(label({ sentAt: day(0, 1) }), "Sent today");
  assert.equal(label({ expectedDeliveryDate: day(0, 1) }), "Due today");
  assert.equal(label({ expectedDeliveryDate: day(1) }), "Due tomorrow");
  assert.equal(label({ expectedDeliveryDate: day(4) }), "Due in 4 days");
  assert.equal(label({ expectedDeliveryDate: day(-1) }), "1 day late");
  assert.equal(
    label({ status: "Partially Received", items: [line("milk", 10, 4)] }),
    "Part arrived",
  );
  assert.equal(label({ status: "Received" }), "Arrived");
  assert.equal(label({ status: "Cancelled" }), "Cancelled");
});

test("late orders come first, then those not sent, then those on the way", () => {
  const sorted = orders.openOrders(
    [
      order({ _id: "way", sentAt: day(-1) }),
      order({ _id: "done", status: "Received" }),
      order({ _id: "draft", status: "Draft" }),
      order({ _id: "late", expectedDeliveryDate: day(-2) }),
      order({ _id: "off", status: "Cancelled" }),
    ],
    now,
  );
  assert.deepEqual(
    sorted.map((item) => item._id),
    ["late", "draft", "way"],
  );
});

test("the value still to come leaves out what has arrived", () => {
  assert.equal(
    orders.stillToCome(order({ items: [line("milk", 10, 4), line("curd", 2, 0, 5.5)] })),
    71,
  );
  assert.equal(orders.stillToCome(order({ status: "Cancelled" })), 0);
});

test("a delivery sends only what arrived, at the price paid", () => {
  const items = [line("milk", 10, 4), line("curd", 5), line("eggs", 3, 3)];
  const sent = orders.deliveryItems(order({ items }), {
    milk: { qty: 6, price: "12" },
    curd: { qty: 0, price: "10" },
  });
  assert.deepEqual(sent, [{ product: "milk", receivedQuantity: 6, purchasePrice: 12 }]);
});

test("a delivery saved without a reply is recognised, so it is not added twice", () => {
  const before = order({ items: [line("milk", 10, 2), line("curd", 5)] });
  const sent = [{ product: "milk", receivedQuantity: 3 }];
  const after = (milk) => order({ items: [line("milk", 10, milk), line("curd", 5)] });
  assert.equal(orders.wasDelivered(before, sent, after(5)), true);
  assert.equal(orders.wasDelivered(before, sent, after(2)), false);
});

test("a supplier's usual delivery time comes from orders that arrived", () => {
  const arrived = (sent, came) =>
    order({ status: "Received", sentAt: day(sent), receivedDate: day(came) });
  assert.equal(orders.usualDays([arrived(-10, -8), arrived(-6, -2), order({})]), 3);
  assert.equal(orders.usualDays([order({})]), null);
});

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let sample;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  sample = await app.load("/src/lib/sample-shop.ts");
});
after(() => app?.close());

const hear = async (words, shop = sample.sampleShop()) => {
  const { parseVoiceInvoice } = await app.load("/src/lib/voice-invoice.ts");
  const { addOrder } = await app.load("/src/lib/bill.ts");
  const order = parseVoiceInvoice(words, shop.customers, shop.products);
  return { order, ...addOrder([], order, shop.products) };
};

test("both examples on the landing page work as they promise", async () => {
  const first = await hear(sample.EXAMPLES[0]);
  assert.equal(first.order.customerName, "Rahul Kumar");
  assert.deepEqual(
    first.lines.map((line) => line.qty),
    [2, 1, 5],
  );
  assert.equal(first.questions.length, 0);

  const second = await hear(sample.EXAMPLES[1]);
  assert.equal(second.order.customerName, "Priya Sharma");
  assert.equal(second.questions.length, 1); // it asks which milk
  assert.equal(second.questions[0].options.length, 2);
});

test("a bill takes stock and is owed, and paying it moves the money across", async () => {
  const shop = sample.sampleShop();
  const { lines } = await hear(sample.EXAMPLES[0], shop);
  const start = sample.moneyOf(shop);

  const { shop: billed, invoice } = sample.makeBill(shop, "rahul", lines);
  assert.equal(invoice.total, 1268);
  assert.equal(billed.products.find((item) => item.id === "maggi").stock, 6);
  assert.equal(shop.products.find((item) => item.id === "maggi").stock, 11); // the old one is untouched
  assert.equal(sample.moneyOf(billed).owed, start.owed + 1268);
  assert.equal(sample.moneyOf(billed).collected, start.collected);

  const paid = sample.payBill(billed, invoice.id, "UPI");
  assert.equal(sample.moneyOf(paid.shop).owed, start.owed);
  assert.equal(sample.moneyOf(paid.shop).collected, start.collected + 1268);
  assert.equal(paid.invoice.status, "paid");
});

test("someone who already owes money has the new bill added to it", async () => {
  const shop = sample.sampleShop();
  const { lines } = await hear("Sneha one salt", shop);
  const before = sample.debtsOf(shop).find((debt) => debt.id === "sneha").amount;
  const { shop: billed } = sample.makeBill(shop, "sneha", lines);
  const debts = sample.debtsOf(billed);
  assert.equal(debts.find((debt) => debt.id === "sneha").amount, before + 28);
  assert.equal(debts.filter((debt) => debt.id === "sneha").length, 1);
});

test("every phrase to tap on the landing page is understood", async () => {
  const expected = [
    [null, { atta: 2, salt: 1 }, null],
    ["Sneha Patel", { oil: 3, maggi: 1 }, null],
    [null, { onion: 4 }, null],
    ["Arjun Reddy", { tea: 1 }, "do doodh"],
  ];
  assert.equal(sample.PHRASES.length, expected.length);
  for (const [index, [who, items, asks]] of expected.entries()) {
    const { order, lines, questions } = await hear(sample.PHRASES[index]);
    assert.equal(order.customerName, who, sample.PHRASES[index]);
    assert.deepEqual(Object.fromEntries(lines.map((line) => [line.productId, line.qty])), items);
    assert.equal(questions[0]?.said ?? null, asks);
  }
});

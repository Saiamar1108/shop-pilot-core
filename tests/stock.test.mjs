import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let stock;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  stock = await app.load("/src/lib/stock.ts");
});
after(() => app?.close());

const sold = { type: "sold", quantity: 2 };
const added = (quantity) => ({ type: "added", quantity });

test("adding builds on the newest count, a recount replaces it", () => {
  assert.equal(stock.nextStock(8, "add", 20), 28);
  assert.equal(stock.nextStock(8, "count", 20), 20);
});

test("a stock change that was saved without a reply is recognised", () => {
  const before = [added(10), sold];
  assert.equal(stock.wasSaved(before.length, [...before, added(20)], 20), true);
  assert.equal(stock.wasSaved(before.length, [...before, sold, added(20)], 20), true);
  assert.equal(stock.wasSaved(before.length, [...before, sold], 20), false);
  assert.equal(stock.wasSaved(before.length, before, 10), false);
});

test("typed amounts are checked before they are sent", () => {
  assert.equal(stock.stockProblem("", "add"), "Enter how many arrived.");
  assert.equal(stock.stockProblem("0", "add"), "Enter how many arrived.");
  assert.equal(stock.stockProblem("", "count"), "Enter how many are on the shelf.");
  assert.equal(stock.stockProblem("0", "count"), null);
  assert.equal(stock.stockProblem("2.5", "add"), "Enter a whole number.");
  assert.equal(stock.stockProblem("-3", "count"), "Enter a whole number.");
});

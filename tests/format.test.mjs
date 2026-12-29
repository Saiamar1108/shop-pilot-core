import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
});
after(() => app?.close());

test("chart axes use the short money forms shopkeepers use", async () => {
  const { shortMoney } = await app.load("/src/lib/chart-theme.ts");

  assert.deepEqual([0, 950, 1500, 12000, 150000].map(shortMoney), [
    "₹0",
    "₹950",
    "₹1.5k",
    "₹12k",
    "₹1.5L",
  ]);
});

test("a missing or broken date shows a placeholder, never raw text", async () => {
  const { formatDate } = await app.load("/src/lib/format-date.ts");

  assert.equal(formatDate(null, "Never"), "Never");
  assert.equal(formatDate("not a date"), "—");
  assert.doesNotMatch(formatDate("2026-11-26T14:38:00.000Z"), /T|Z/);
});

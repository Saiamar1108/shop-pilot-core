import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";
import { exam } from "./voice/exam.mjs";
import { final } from "./voice/final.mjs";
import { fresh } from "./voice/fresh.mjs";
import { manyOrders } from "./voice/many.mjs";
import { practice } from "./voice/practice.mjs";
import { judge, score } from "./voice/score.mjs";
import { customers, products } from "./voice/shop.mjs";

let app;
let voice;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  voice = await app.load("/src/lib/voice-invoice.ts");
});
after(() => app?.close());

test("spoken orders are understood, and nothing wrong is billed in silence", () => {
  for (const [groups, least] of [
    [practice, 0.95],
    [exam, 0.95],
    [fresh, 0.95],
    [final, 0.84],
  ]) {
    const result = score(voice.parseVoiceInvoice, groups);
    assert.equal(result.wrong, 0);
    assert.ok(result.right / result.total >= least, `${result.right} of ${result.total} right`);
  }
});

test("a thousand made-up orders have no silent mistakes", () => {
  const wrong = manyOrders(1000, 42).filter(
    (order) => judge(voice.parseVoiceInvoice, order) === "wrong",
  );
  assert.deepEqual(wrong, []);
});

test("things the shop does not sell are never billed as something similar", () => {
  for (const word of [
    "mustard oil",
    "kela",
    "masoor",
    "lemon",
    "makhana",
    "paan",
    "horlicks",
    "bread",
    "ghee",
  ]) {
    const order = voice.parseVoiceInvoice(`two ${word}`, customers, products);
    assert.deepEqual(order.lines, [], word);
    assert.equal(order.suggestions.length + order.clarifications.length, 1, word);
  }
});

test("of the browser's guesses, the one that makes a proper order is used", () => {
  const best = (...guesses) => voice.bestHearing(guesses, customers, products);
  assert.equal(best("rahul do utter ek gnome", "Rahul do atta ek namak"), "Rahul do atta ek namak");
  assert.equal(best("two atta", "two otter"), "two atta");
  assert.equal(best("hello there", "yellow chair"), "hello there");
});

test("words that a phone sends again and again are heard once", async () => {
  const { joinHeard } = await app.load("/src/lib/heard.ts");
  // Separate phrases, as a computer sends them
  assert.equal(joinHeard(["Rahul two atta", "one salt"]), "Rahul two atta one salt");
  // Some Android phones send everything so far each time
  assert.equal(joinHeard(["Rahul", "Rahul two", "Rahul two atta"]), "Rahul two atta");
  assert.equal(joinHeard(["rahul two", "Rahul two atta", "Rahul two atta"]), "Rahul two atta");
  assert.equal(joinHeard(["", " two Maggi ", ""]), "two Maggi");
  // A word only looks repeated when it is part of another word
  assert.equal(joinHeard(["one", "one atta"]), "one atta");
  assert.equal(joinHeard(["tea", "team"]), "tea team");
});

import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

const products = [
  "Aashirvaad Shudh Atta 5kg",
  "Tata Iodized Salt 1kg",
  "Maggi 2-Min Noodles 560g",
  "Amul Gold Milk Pasteurized 1L",
  "Cadbury Dairy Milk Silk 150g",
  "Amul Butter Salted 500g",
  "Lays Potato Chips Salted 50g",
  "Fresh Red Onion 1kg",
  "Premium Fresh Potato 1kg",
  "Fine Sugar Crystals 1kg",
  "7Up Fizzy Can 330ml",
  "Farm Fresh Large Eggs 30pcs",
  "Fortune Sunflower Oil 1L",
  "Quality Maida Flour 1kg",
].map((name, index) => ({ id: `p${index}`, name, sku: `SKU-${index}`, price: 10, stock: 100 }));
const people = (...names) => names.map((name) => ({ id: name, name, phone: "", email: "" }));

let app;
let parse;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  const { parseVoiceInvoice } = await app.load("/src/lib/voice-invoice.ts");
  parse = (text, customers = people("Rahul Kumar", "Priya Sharma")) =>
    parseVoiceInvoice(text, customers, products);
});
after(() => app?.close());

const items = (result) => result.lines.map((line) => [line.qty, line.productName.split(" ")[0]]);
const THE_ORDER = [
  [2, "Aashirvaad"],
  [1, "Tata"],
  [5, "Maggi"],
];

for (const sentence of [
  "Rahul, two atta, one salt, five Maggi",
  "rahul two atta one salt five maggi",
  "Rahul 2 atta 1 salt 5 maggi",
  "for Rahul Kumar 2 atta and 1 salt and 5 maggi",
  "Rahul atta two salt one maggi five",
  "Rahul do atta ek namak paanch maggi",
]) {
  test(`understands "${sentence}"`, () => {
    const result = parse(sentence);

    assert.equal(result.customerName, "Rahul Kumar");
    assert.deepEqual(items(result), THE_ORDER);
    assert.deepEqual(result.suggestions, []);
    assert.deepEqual(result.clarifications, []);
  });
}

test("asks which Rahul instead of picking one", () => {
  const result = parse("Rahul two atta", people("Rahul Kumar", "Rahul Verma", "Priya Sharma"));

  assert.equal(result.customerId, null);
  assert.deepEqual(
    result.customerChoices.map((c) => c.name),
    ["Rahul Kumar", "Rahul Verma"],
  );
  assert.deepEqual(items(result), [[2, "Aashirvaad"]]);
});

test("a full name settles it", () => {
  const result = parse("Rahul Verma two atta", people("Rahul Kumar", "Rahul Verma"));

  assert.equal(result.customerName, "Rahul Verma");
  assert.deepEqual(result.customerChoices, []);
});

test("a name heard slightly wrong is offered, not assumed", () => {
  const result = parse("Raul, two atta");

  assert.equal(result.customerId, null);
  assert.deepEqual(
    result.customerChoices.map((c) => c.name),
    ["Rahul Kumar"],
  );
  assert.deepEqual(items(result), [[2, "Aashirvaad"]]);
});

test("asks which milk when two products fit", () => {
  const result = parse("two milk");

  assert.deepEqual(result.lines, []);
  assert.equal(result.suggestions[0].qty, 2);
  assert.deepEqual(
    result.suggestions[0].candidates.map((c) => c.productName.split(" ")[0]).sort(),
    ["Amul", "Cadbury"],
  );
});

test("keeps the pack size apart from how many", () => {
  assert.deepEqual(items(parse("two atta 5 kg and three 7up")), [
    [2, "Aashirvaad"],
    [3, "7Up"],
  ]);
});

test("5 kg atta is one 5kg pack, not five", () => {
  assert.deepEqual(items(parse("5 kg atta")), [[1, "Aashirvaad"]]);
});

test("counts dozens and weights", () => {
  assert.deepEqual(items(parse("two kg onion, one dozen maggi")), [
    [2, "Fresh"],
    [12, "Maggi"],
  ]);
});

test("never rounds half a kilo without asking", () => {
  const result = parse("half kg onion");

  assert.deepEqual(result.lines, []);
  assert.equal(result.suggestions[0].qty, 1);
  assert.match(result.suggestions[0].note, /whole packs/i);
});

test("says which words it did not understand", () => {
  const result = parse("Rahul two atta one zzyzx");

  assert.deepEqual(items(result), [[2, "Aashirvaad"]]);
  assert.deepEqual(result.clarifications, ["zzyzx"]);
});

test("an unknown customer name is not mistaken for a product", () => {
  const result = parse("Venkatesh, two atta");

  assert.equal(result.customerId, null);
  assert.deepEqual(items(result), [[2, "Aashirvaad"]]);
  assert.deepEqual(result.clarifications, ["Venkatesh"]);
});

test("adds up a product said twice", () => {
  assert.deepEqual(items(parse("two atta, one salt, one atta")), [
    [3, "Aashirvaad"],
    [1, "Tata"],
  ]);
});

test("still understands spoken commands", () => {
  assert.equal(parse("next customer").action, "next_customer");
  assert.equal(parse("mark as paid").action, "mark_paid");
  assert.equal(parse("create bill").action, "generate_invoice");
});

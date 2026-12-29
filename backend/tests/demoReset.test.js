const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startApi } = require("./helpers");

let api;
let demo;

before(async () => {
  api = await startApi();
  demo = await api.login("demo@shoppilot.ai", "Demo@123");
});

after(() => api?.stop());

const today = new Date().toDateString();

test("a reset undoes what visitors did and brings today's sales back", async () => {
  const [product] = (await demo("GET", "/products")).body.data;
  await demo("DELETE", `/products/${product._id}`);

  const response = await demo("POST", "/demo/reset");
  assert.equal(response.status, 200);

  const products = (await demo("GET", "/products")).body.data;
  const invoices = (await demo("GET", "/invoices")).body.data;
  const customers = (await demo("GET", "/customers")).body.data;
  const todays = invoices.filter((invoice) => new Date(invoice.createdAt).toDateString() === today);

  assert.ok(
    products.some((item) => item.sku === product.sku),
    "deleted product was not restored",
  );
  assert.ok(todays.length >= 5, `only ${todays.length} sales today`);
  assert.ok(todays.reduce((sum, invoice) => sum + invoice.paidAmount, 0) > 0);
  assert.ok(todays.every((invoice) => new Date(invoice.createdAt) <= new Date()));
  assert.ok(
    products.some((item) => item.stock <= 10),
    "nothing is running low",
  );
  assert.equal(customers.filter((customer) => customer.name.startsWith("Rahul")).length, 1);
});

test("two resets in a row leave one copy of the shop", async () => {
  await demo("POST", "/demo/reset");
  const before = (await demo("GET", "/products")).body.count;
  await demo("POST", "/demo/reset");
  assert.equal((await demo("GET", "/products")).body.count, before);
});

test("demo contacts can never reach a stranger", async () => {
  const customers = (await demo("GET", "/customers")).body.data;
  const { business } = (await demo("GET", "/settings")).body.data;

  // No Indian mobile number starts with 0, and no UPI handle is called "example".
  assert.ok(customers.every((customer) => !customer.phone || /^\+91 0/.test(customer.phone)));
  assert.match(business.upiId, /@example$/);
});

test("a real shop cannot be reset", async () => {
  const shop = await api.createShop("Real Shop");
  const product = await shop.addProduct({ sku: "REAL", name: "Rice" });

  const response = await shop.request("POST", "/demo/reset");

  assert.equal(response.status, 403);
  assert.ok(await shop.findProduct(product._id));
});

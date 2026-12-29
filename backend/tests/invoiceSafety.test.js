const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startApi } = require("./helpers");

let api;

before(async () => {
  api = await startApi();
});

after(() => api?.stop());

const bill = (customer, product, quantity, extra) => ({
  customer: customer._id,
  lineItems: [{ product: product._id, quantity }],
  taxRate: 0,
  ...extra,
});

test("retrying the same bill returns the first one instead of making another", async () => {
  const shop = await api.createShop("Retry Shop");
  const customer = await shop.addCustomer();
  const product = await shop.addProduct({ sku: "RETRY", name: "Atta", stock: 50 });
  const body = bill(customer, product, 2, { requestId: "bill-1" });

  const first = await shop.request("POST", "/invoices", body);
  const retry = await shop.request("POST", "/invoices", body);

  assert.equal(first.status, 201);
  assert.equal(retry.body.data._id, first.body.data._id);
  assert.equal((await shop.request("GET", "/invoices")).body.count, 1);
  assert.equal((await shop.findProduct(product._id)).stock, 48);
});

test("a double tap sends two requests at once but makes one bill", async () => {
  const shop = await api.createShop("Double Tap Shop");
  const customer = await shop.addCustomer();
  const product = await shop.addProduct({ sku: "TAP", name: "Salt", stock: 50 });
  const body = bill(customer, product, 3, { requestId: "bill-1" });

  const responses = await Promise.all(
    Array.from({ length: 4 }, () => shop.request("POST", "/invoices", body)),
  );

  assert.equal(new Set(responses.map((response) => response.body.data?._id)).size, 1);
  assert.equal((await shop.request("GET", "/invoices")).body.count, 1);
  assert.equal((await shop.findProduct(product._id)).stock, 47);
});

test("two shops may use the same request id", async () => {
  const ids = [];
  for (const name of ["Shop One", "Shop Two"]) {
    const shop = await api.createShop(name);
    const customer = await shop.addCustomer();
    const product = await shop.addProduct({ sku: "SAME", name: "Tea" });
    const response = await shop.request(
      "POST",
      "/invoices",
      bill(customer, product, 1, { requestId: "bill-1" }),
    );
    assert.equal(response.status, 201);
    ids.push(response.body.data._id);
  }
  assert.notEqual(ids[0], ids[1]);
});

test("simultaneous sales never take stock below zero", async () => {
  const shop = await api.createShop("Last Packs Shop");
  const customer = await shop.addCustomer();
  const product = await shop.addProduct({ sku: "LAST", name: "Maggi", stock: 5 });

  const responses = await Promise.all(
    Array.from({ length: 6 }, (_, index) =>
      shop.request("POST", "/invoices", bill(customer, product, 2, { requestId: `sale-${index}` })),
    ),
  );

  const sold = responses.filter((response) => response.status === 201);
  const refused = responses.filter((response) => response.status === 400);
  assert.equal(sold.length, 2);
  assert.equal(refused.length, 4);
  assert.ok(refused.every((response) => response.body.code === "INSUFFICIENT_STOCK"));
  assert.equal((await shop.findProduct(product._id)).stock, 1);
  assert.equal((await shop.request("GET", "/invoices")).body.count, 2);
});

test("a bill refused for one product leaves the others in stock", async () => {
  const shop = await api.createShop("Mixed Shop");
  const customer = await shop.addCustomer();
  const plenty = await shop.addProduct({ sku: "PLENTY", name: "Rice", stock: 20 });
  const scarce = await shop.addProduct({ sku: "SCARCE", name: "Oil", stock: 1 });
  const both = () =>
    shop.request("POST", "/invoices", {
      customer: customer._id,
      taxRate: 0,
      lineItems: [
        { product: plenty._id, quantity: 1 },
        { product: scarce._id, quantity: 1 },
      ],
    });

  const statuses = (await Promise.all([both(), both(), both()])).map((response) => response.status);

  assert.deepEqual(statuses.sort(), [201, 400, 400]);
  assert.equal((await shop.findProduct(plenty._id)).stock, 19);
  assert.equal((await shop.findProduct(scarce._id)).stock, 0);
});

test("no tax is added unless the bill asks for it", async () => {
  const shop = await api.createShop("MRP Shop");
  const customer = await shop.addCustomer();
  const product = await shop.addProduct({ sku: "MRP", name: "Soap", price: 45 });

  const { body } = await shop.request("POST", "/invoices", {
    customer: customer._id,
    lineItems: [{ product: product._id, quantity: 2 }],
  });

  assert.equal(body.data.total, 90);
  assert.equal((await shop.request("GET", "/settings")).body.data.taxRate, 0);
});

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startApi } = require("./helpers");

let api;
before(async () => {
  api = await startApi();
});
after(() => api?.stop());

async function shopWithOrder(name) {
  const shop = await api.createShop(name);
  const product = await shop.addProduct({ sku: "RICE", name: "Rice", stock: 5 });
  const supplier = await shop.request("POST", "/suppliers", {
    supplierName: "Rice Traders",
    mobileNumber: "9876543210",
    email: "rice@example.com",
  });
  const made = await shop.request("POST", "/purchase-orders", {
    items: [
      {
        product: product._id,
        quantity: 10,
        purchasePrice: 50,
        supplier: supplier.body.data._id,
      },
    ],
  });
  const order = made.body.data[0];
  const find = async () => (await shop.request("GET", `/purchase-orders/${order._id}`)).body.data;
  return { shop, product, order, find };
}

test("a delivery cannot pass the amount ordered by listing a product twice", async () => {
  const { shop, product, order, find } = await shopWithOrder("Twice Shop");
  const line = { product: product._id, receivedQuantity: 10 };
  const response = await shop.request("POST", `/purchase-orders/${order._id}/receive`, {
    receivedItems: [line, line],
  });

  assert.equal(response.status, 400);
  assert.equal((await shop.findProduct(product._id)).stock, 5);
  assert.equal((await find()).items[0].receivedQuantity, 0);
});

test("a product listed twice within the amount ordered is added up", async () => {
  const { shop, product, order, find } = await shopWithOrder("Split Shop");
  const response = await shop.request("POST", `/purchase-orders/${order._id}/receive`, {
    receivedItems: [
      { product: product._id, receivedQuantity: 4 },
      { product: product._id, receivedQuantity: 6 },
    ],
  });

  assert.equal(response.status, 200);
  assert.equal((await shop.findProduct(product._id)).stock, 15);
  assert.equal((await find()).status, "Received");
});

test("supplier names and searches may contain any character", async () => {
  const shop = await api.createShop("Bracket Shop");
  const add = (supplierName) =>
    shop.request("POST", "/suppliers", { supplierName, mobileNumber: "9876543210" });

  const first = await add("Sharma (Wholesale");
  assert.equal(first.status, 201);
  assert.equal((await add("sharma (wholesale")).status, 400); // still the same name
  assert.equal((await add("Sharma .Wholesale")).status, 201); // "." is not a wildcard
  const renamed = await shop.request("PUT", `/suppliers/${first.body.data._id}`, {
    supplierName: "Sharma [Retail",
  });
  assert.equal(renamed.status, 200);

  await shop.addProduct({ sku: "S1", name: "Soap (blue" });
  for (const url of [
    "/suppliers?q=(",
    "/products?search=(",
    "/customers?search=(",
    "/purchase-orders?product=(",
  ]) {
    assert.equal((await shop.request("GET", url)).status, 200, url);
  }
  assert.equal((await shop.request("GET", "/products?search=(blue")).body.count, 1);
});

test("an order is never marked as emailed, because no email is sent", async () => {
  const { shop, order, find } = await shopWithOrder("Email Shop");
  const response = await shop.request("POST", `/purchase-orders/${order._id}/email`);

  assert.equal(response.body.success, false);
  const after = await find();
  assert.equal(after.status, "Draft");
  assert.equal(after.emailSentCount, 0);
});

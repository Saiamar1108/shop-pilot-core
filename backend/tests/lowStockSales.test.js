const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startApi } = require("./helpers");

let api;

before(async () => {
  api = await startApi();
});

after(() => api?.stop());

test("every sale of a low-stock product succeeds and is recorded once", async () => {
  const shop = await api.createShop("Corner Shop");
  const customer = await shop.addCustomer();
  const product = await shop.addProduct({ sku: "LOW", name: "Biscuits", stock: 8 });

  for (let sale = 1; sale <= 3; sale += 1) {
    const response = await shop.request("POST", "/invoices", {
      customer: customer._id,
      lineItems: [{ product: product._id, quantity: 1 }],
    });
    assert.equal(response.status, 201, `sale ${sale}: ${response.body.message}`);
  }

  assert.equal((await shop.request("GET", "/invoices")).body.count, 3);
  assert.equal((await shop.findProduct(product._id)).stock, 5);

  const [savedCustomer] = (await shop.request("GET", "/customers")).body.data;
  assert.equal(savedCustomer.orderHistory.length, 3);

  const { notifications } = (await shop.request("GET", "/notifications")).body.data;
  const alerts = notifications.filter((item) => item.relatedId === product._id);
  assert.deepEqual(
    alerts.map((item) => item.message),
    ["Low stock: Biscuits only 5 left"],
  );
});

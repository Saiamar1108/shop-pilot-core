const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startApi } = require("./helpers");

let api;
let mine;
let theirs;
let myCustomer;
let theirCustomer;

before(async () => {
  api = await startApi();
  mine = await api.createShop("My Shop");
  theirs = await api.createShop("Their Shop");
  myCustomer = await mine.addCustomer();
  theirCustomer = await theirs.addCustomer();
});

after(() => api?.stop());

test("a shop cannot update another shop's product", async () => {
  const product = await theirs.addProduct({ sku: "T-UPDATE", name: "Rice" });

  const response = await mine.request("PUT", `/products/${product._id}`, {
    name: "Hacked",
    price: 1,
  });

  assert.equal(response.status, 404);
  const unchanged = await theirs.findProduct(product._id);
  assert.equal(unchanged.name, "Rice");
  assert.equal(unchanged.price, 100);
});

test("a shop cannot delete another shop's product", async () => {
  const product = await theirs.addProduct({ sku: "T-DELETE", name: "Dal" });

  const response = await mine.request("DELETE", `/products/${product._id}`);

  assert.equal(response.status, 404);
  assert.ok(await theirs.findProduct(product._id));
});

test("a product cannot be moved into another shop", async () => {
  for (const [sku, body] of [
    ["M-MOVE-1", { shopId: theirs.id }],
    ["M-MOVE-2", { $set: { shopId: theirs.id } }],
  ]) {
    const product = await mine.addProduct({ sku, name: "Salt" });

    await mine.request("PUT", `/products/${product._id}`, body);

    assert.ok(await mine.findProduct(product._id), `${sku} left my shop`);
    assert.equal(await theirs.findProduct(product._id), undefined);
  }
});

test("a shop can still update and delete its own product", async () => {
  const product = await mine.addProduct({ sku: "M-OWN", name: "Tea" });

  const updated = await mine.request("PUT", `/products/${product._id}`, {
    name: "Green Tea",
    stock: 120,
    barcode: "890100",
    expiryDate: "2030-01-31",
  });

  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.name, "Green Tea");
  assert.equal(updated.body.data.stock, 120);
  assert.equal(updated.body.data.barcode, "890100");
  assert.match(updated.body.data.expiryDate, /^2030-01-31/);
  assert.equal(updated.body.data.stockMovements.at(-1).quantity, 20);

  assert.equal((await mine.request("DELETE", `/products/${product._id}`)).status, 200);
  assert.equal(await mine.findProduct(product._id), undefined);
});

test("an invoice cannot include another shop's product", async () => {
  const product = await theirs.addProduct({ sku: "T-INVOICE", name: "Oil" });

  const response = await mine.request("POST", "/invoices", {
    customer: myCustomer._id,
    lineItems: [{ product: product._id, quantity: 1 }],
  });

  assert.equal(response.status, 404);
});

test("payments only ever reach the shop's own invoice", async () => {
  // Every shop numbers its invoices from 0001, so both shops share this number.
  const myInvoice = await mine.addInvoice(
    myCustomer,
    await mine.addProduct({ sku: "M-PAY", name: "Soap" }),
  );
  const theirInvoice = await theirs.addInvoice(
    theirCustomer,
    await theirs.addProduct({ sku: "T-PAY", name: "Soap" }),
  );
  assert.equal(myInvoice.invoiceNumber, theirInvoice.invoiceNumber);

  const byId = await mine.request("PUT", `/invoices/${theirInvoice._id}/payment`, {
    status: "paid",
  });
  assert.equal(byId.status, 404);
  assert.equal((await theirs.findInvoice(theirInvoice._id)).status, "pending");

  const byNumber = await theirs.request("PUT", `/invoices/${theirInvoice.invoiceNumber}/payment`, {
    status: "paid",
  });
  assert.equal(byNumber.status, 200);
  assert.equal(byNumber.body.data._id, theirInvoice._id);
  assert.equal((await mine.findInvoice(myInvoice._id)).status, "pending");
});

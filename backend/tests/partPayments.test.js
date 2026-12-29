const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startApi } = require("./helpers");

let api;
before(async () => {
  api = await startApi();
});
after(() => api?.stop());

async function unpaidBill(name) {
  const shop = await api.createShop(name);
  const customer = await shop.addCustomer();
  const product = await shop.addProduct({ sku: "RICE", name: "Rice", price: 1000 });
  const invoice = await shop.addInvoice(customer, product);
  const pay = (body) => shop.request("PUT", `/invoices/${invoice._id}/payment`, body);
  const history = async () => (await shop.findInvoice(invoice._id)).paymentHistory;
  return { shop, invoice, pay, history };
}

test("each part payment is saved as the money received that time", async () => {
  const { invoice, pay, history } = await unpaidBill("Part Payment Shop");
  assert.equal(invoice.total, 1000);

  await pay({ status: "partial", paidAmount: 300 }); // paid so far
  await pay({ status: "partial", paidAmount: 700 });
  await pay({ status: "paid" });

  assert.deepEqual(
    (await history()).map((entry) => entry.amount),
    [300, 400, 300],
  );
});

test("saving the same part payment again does not add it twice", async () => {
  const { pay, history } = await unpaidBill("Repeat Part Payment Shop");
  await pay({ status: "partial", paidAmount: 300 });
  const again = await pay({ status: "partial", paidAmount: 300 });

  assert.equal(again.status, 200);
  assert.deepEqual((await history()).map((entry) => entry.amount), [300]);
});

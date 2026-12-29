const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { startApi } = require("./helpers");

let api;
before(async () => {
  api = await startApi({
    // The rule older versions created: every customer needs their own email.
    prepare: async (uri) => {
      const db = await mongoose.createConnection(uri).asPromise();
      await db
        .collection("customers")
        .createIndex({ email: 1, shopId: 1 }, { unique: true, name: "email_1_shopId_1" });
      await db.close();
    },
  });
});
after(() => api?.stop());

test("several customers can be saved without an email", async () => {
  const shop = await api.createShop("No Email Shop");
  const add = (body) => shop.request("POST", "/customers", body);

  assert.equal((await add({ name: "Asha", phone: "9876543210" })).status, 201);
  assert.equal((await add({ name: "Ravi", phone: "9876543211", email: "" })).status, 201);
  assert.equal((await shop.request("GET", "/customers")).body.count, 2);
});

test("an email can be removed from a customer", async () => {
  const shop = await api.createShop("Remove Email Shop");
  const customer = await shop.addCustomer();
  const saved = await shop.request("PUT", `/customers/${customer._id}`, {
    name: "Asha",
    phone: "9876543210",
    email: "",
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.data.email, "");
});

test("the same email still cannot be used twice in one shop", async () => {
  const shop = await api.createShop("Same Email Shop");
  await shop.addCustomer();
  const again = await shop.request("POST", "/customers", {
    name: "Someone Else",
    phone: "9876543219",
    email: "asha@example.com",
  });
  assert.equal(again.status, 409);
});

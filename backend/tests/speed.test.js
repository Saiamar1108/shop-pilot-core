const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const { startApi } = require("./helpers");

let api;
let db;
let demo;
before(async () => {
  api = await startApi();
  db = await mongoose.createConnection(api.mongoUri).asPromise();
  demo = await api.login("demo@shoppilot.ai", "Demo@123");
});
after(async () => {
  await db?.close();
  await api?.stop();
});

// How many times the database is asked for something while `work` runs. On a small
// server, each of these is a trip to a database in another city.
async function trips(work) {
  await db.db.command({ profile: 0 });
  await db.db
    .collection("system.profile")
    .drop()
    .catch(() => {});
  await db.db.command({ profile: 2 });
  await work();
  await db.db.command({ profile: 0 });
  return db.db.collection("system.profile").countDocuments({ ns: { $not: /system\.profile/ } });
}

test("opening Customers takes a few trips to the database, not some for each customer", async () => {
  // The first time may save new totals. That is one trip, but is logged line by line.
  await demo("GET", "/customers");
  const count = await trips(async () => {
    const reply = await demo("GET", "/customers");
    assert.equal(reply.status, 200);
    assert.ok(reply.body.data.length > 10);
  });
  assert.ok(count <= 8, `${count} trips`);
});

test("opening Customers leaves other shops alone", async () => {
  const mine = await api.createShop("My Shop");
  const customers = db.collection("customers");
  const theirs = await customers.findOne({ name: "Sneha Patel" });
  await customers.updateOne({ _id: theirs._id }, { $set: { pendingAmount: 1 } });
  await mine.request("GET", "/customers");
  assert.equal((await customers.findOne({ _id: theirs._id })).pendingAmount, 1);
});

test("a customer's totals are still worked out from their bills", async () => {
  const sneha = (await demo("GET", "/customers")).body.data.find((c) => c.name === "Sneha Patel");
  const bills = (await demo("GET", "/invoices")).body.data.filter(
    (bill) => bill.customer?._id === sneha._id,
  );
  const sum = (of) => Math.round(bills.reduce((total, bill) => total + of(bill), 0) * 100) / 100;
  assert.equal(sneha.totalPurchases, bills.length);
  assert.equal(
    sneha.totalSpent,
    sum((bill) => bill.paidAmount || 0),
  );
  assert.equal(
    sneha.pendingAmount,
    sum((bill) => bill.total - (bill.paidAmount || 0)),
  );
  assert.ok(sneha.pendingAmount > 0);
});

test("checking for alerts takes a few trips to the database", async () => {
  await demo("GET", "/notifications");
  const count = await trips(() => demo("GET", "/notifications"));
  assert.ok(count <= 12, `${count} trips`);
});

test("an alert that was read stays read until something changes", async () => {
  const list = async () => (await demo("GET", "/notifications")).body.data;
  assert.ok((await list()).unreadCount > 0);
  await demo("PUT", "/notifications/read-all");
  assert.equal((await list()).unreadCount, 0);

  const alert = (await list()).notifications.find((item) => item.type === "low_stock");
  const id = new mongoose.Types.ObjectId(alert.relatedId);
  await db.collection("products").updateOne({ _id: id }, { $set: { stock: 1 } });
  const after = await list();
  assert.equal(after.unreadCount, 1);
  assert.match(
    after.notifications.find((item) => item.relatedId === alert.relatedId && !item.read).message,
    /only 1 left/,
  );
});

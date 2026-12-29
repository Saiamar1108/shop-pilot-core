const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const { startApi } = require("./helpers");

let api;
before(async () => {
  api = await startApi({
    // A demo shop that an earlier visitor locked with a PIN and with wrong passwords.
    prepare: async (uri) => {
      const db = await mongoose.createConnection(uri).asPromise();
      const { insertedId } = await db
        .collection("shops")
        .insertOne({ name: "FreshMart Grocery", slug: "freshmart-grocery" });
      await db.collection("users").insertOne({
        name: "Demo Store Owner",
        email: "demo@shoppilot.ai",
        passwordHash: await bcrypt.hash("Demo@123", 4),
        role: "owner",
        shopId: insertedId,
        isVerified: true,
        dashboardLockEnabled: true,
        pinHash: "left-behind",
        failedLoginAttempts: 4,
        lockUntil: new Date(Date.now() + 30 * 60 * 1000),
      });
      await db.close();
    },
  });
});
after(() => api?.stop());

test("starting the server opens a demo shop that a visitor had locked", async () => {
  const demo = await api.login("demo@shoppilot.ai", "Demo@123");
  const { user } = (await demo("GET", "/auth/me")).body.data;
  assert.equal(user.dashboardLockEnabled, false);
});

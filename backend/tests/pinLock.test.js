const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startApi } = require("./helpers");

let api;
before(async () => {
  api = await startApi();
});
after(() => api?.stop());

async function lockedShop(name) {
  const shop = await api.createShop(name);
  const lock = (path, body) => shop.request("POST", `/auth/lock/${path}`, body);
  const made = await lock("setup", { pin: "1234", confirmPin: "1234" });
  assert.equal(made.status, 200);
  return { shop, lock };
}

test("every device is told that the lock is on", async () => {
  const { shop } = await lockedShop("Told Shop");
  await shop.request("PUT", "/auth/lock/settings", { autoLockTimeout: "10" });

  const { user } = (await shop.request("GET", "/auth/me")).body.data;
  assert.equal(user.dashboardLockEnabled, true);
  assert.equal(user.autoLockTimeout, "10");
  assert.equal(user.pinHash, undefined);
});

test("signing in says whether the lock is on", async () => {
  const shop = await api.createShop("Sign In Shop");
  const before = (await shop.request("GET", "/auth/me")).body.data.user;
  assert.equal(before.dashboardLockEnabled, false);
});

test("wrong PINs are limited when turning the lock off", async () => {
  const { shop, lock } = await lockedShop("Off Shop");
  for (let guess = 0; guess < 4; guess += 1) {
    assert.equal((await lock("remove", { pin: "0000" })).status, 401);
  }
  assert.equal((await lock("remove", { pin: "0000" })).status, 429);
  assert.equal((await lock("remove", { pin: "1234" })).status, 429); // even the right one waits
  assert.equal((await shop.request("GET", "/auth/me")).body.data.user.dashboardLockEnabled, true);
});

test("wrong PINs are limited when changing it", async () => {
  const { lock } = await lockedShop("Change Shop");
  const change = (oldPin) => lock("setup", { oldPin, pin: "9999", confirmPin: "9999" });
  for (let guess = 0; guess < 4; guess += 1) assert.equal((await change("0000")).status, 401);
  assert.equal((await change("0000")).status, 429);
  assert.equal((await change("1234")).status, 429);
});

test("the limit is shared, so guesses cannot be spread over three doors", async () => {
  const { lock } = await lockedShop("Shared Shop");
  await lock("verify", { pin: "0000" });
  await lock("verify", { pin: "0000" });
  await lock("remove", { pin: "0000" });
  await lock("setup", { oldPin: "0000", pin: "9999", confirmPin: "9999" });
  assert.equal((await lock("remove", { pin: "0000" })).status, 429);
  assert.equal((await lock("verify", { pin: "1234" })).status, 429);
});

test("guesses sent all at once are still counted", async () => {
  const { lock } = await lockedShop("Burst Shop");
  const replies = await Promise.all(
    Array.from({ length: 12 }, () => lock("verify", { pin: "0000" })),
  );
  assert.ok(replies.filter((reply) => reply.status === 401).length <= 4);
  assert.equal((await lock("verify", { pin: "1234" })).status, 429);
});

test("the right PIN still works, and clears earlier mistakes", async () => {
  const { shop, lock } = await lockedShop("Right Shop");
  for (let round = 0; round < 2; round += 1) {
    await lock("verify", { pin: "0000" });
    await lock("verify", { pin: "0000" });
    await lock("verify", { pin: "0000" });
    assert.equal((await lock("verify", { pin: "1234" })).status, 200);
  }
  const changed = await lock("setup", { oldPin: "1234", pin: "5678", confirmPin: "5678" });
  assert.equal(changed.status, 200);
  assert.equal((await lock("remove", { pin: "5678" })).status, 200);
  assert.equal((await shop.request("GET", "/auth/me")).body.data.user.dashboardLockEnabled, false);
});

test("the lock cannot be switched off without the PIN", async () => {
  const { shop } = await lockedShop("Side Door Shop");
  const reply = await shop.request("PUT", "/auth/lock/settings", { dashboardLockEnabled: false });
  assert.equal(reply.status, 400);
  assert.equal((await shop.request("GET", "/auth/me")).body.data.user.dashboardLockEnabled, true);
});

import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let lock;
const kept = new Map();
before(async () => {
  globalThis.localStorage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, String(value)),
    removeItem: (key) => kept.delete(key),
  };
  app = await loadApp("http://127.0.0.1:1");
  lock = await app.load("/src/lib/device-lock.ts");
});
after(() => app?.close());
beforeEach(() => kept.clear());

const owner = { id: "u1", dashboardLockEnabled: true, autoLockTimeout: "5" };

test("a refresh remembers the lock when the server leaves it out", () => {
  lock.rememberLock(owner);
  assert.deepEqual(lock.withLock({ id: "u1" }), owner);
});

test("the server's own answer wins when it gives one", () => {
  lock.rememberLock(owner);
  assert.equal(
    lock.withLock({ id: "u1", dashboardLockEnabled: false }).dashboardLockEnabled,
    false,
  );
});

test("someone else on the same phone is not locked by it", () => {
  lock.rememberLock(owner);
  assert.equal(lock.withLock({ id: "u2" }).dashboardLockEnabled, undefined);
});

test("it starts locked until this phone was unlocked, and off means off", () => {
  assert.equal(lock.startsLocked(), false);
  lock.rememberLock(owner);
  assert.equal(lock.startsLocked(), true);
  kept.set("sp_dashboard_unlocked", "true");
  assert.equal(lock.startsLocked(), false);
  kept.delete("sp_dashboard_unlocked");
  lock.rememberLock({ ...owner, dashboardLockEnabled: false });
  assert.equal(lock.startsLocked(), false);
});

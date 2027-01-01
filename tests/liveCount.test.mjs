import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp, startStubApi } from "./helpers.mjs";

let app;
let api;
let reply = { data: { shops: 12, activeNow: 3 } };
before(async () => {
  api = await startStubApi(() => reply);
  app = await loadApp(api.url);
});
after(async () => {
  await app?.close();
  await api?.close();
});

test("the live count is read from the server", async () => {
  const { readLiveCount } = await app.load("/src/lib/live-count.ts");
  reply = { data: { shops: 12, activeNow: 3 } };
  assert.deepEqual(await readLiveCount(), { shops: 12, activeNow: 3 });
});

test("a number is never made up when the server cannot give one", async () => {
  const { readLiveCount } = await app.load("/src/lib/live-count.ts");
  for (const bad of [{ status: 503, data: null }, { data: {} }, { data: { shops: "many" } }]) {
    reply = bad;
    assert.equal(await readLiveCount(), null);
  }
});

test("the words fit the number", async () => {
  const { shopsText, activeText } = await app.load("/src/lib/live-count.ts");
  assert.equal(shopsText(1), "shop has joined");
  assert.equal(shopsText(12), "shops have joined");
  assert.equal(activeText(1), "1 person used it in the last 20 minutes");
  assert.equal(activeText(4), "4 people used it in the last 20 minutes");
});

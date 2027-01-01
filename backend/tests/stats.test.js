const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startApi } = require("./helpers");

let api;
before(async () => {
  api = await startApi({ env: { STATS_CACHE_MS: "0" } });
});
after(() => api?.stop());

const stats = async () => (await api.request("GET", "/stats")).body.data;

test("the landing page counts real shops, and never the demo shop", async () => {
  assert.deepEqual(await stats(), { shops: 0 });
  await api.login("demo@shoppilot.ai", "Demo@123");
  assert.equal((await stats()).shops, 0);

  await api.createShop("First Shop");
  await api.createShop("Second Shop");
  assert.equal((await stats()).shops, 2);
});

test("anyone can read the count, and nothing else", async () => {
  const reply = await api.request("GET", "/stats");
  assert.equal(reply.status, 200);
  assert.deepEqual(Object.keys(reply.body.data), ["shops"]);
});

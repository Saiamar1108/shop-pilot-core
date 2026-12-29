const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const { startApi } = require("./helpers");

let api;
before(async () => {
  api = await startApi();
});
after(() => api?.stop());

test("many people can sign in to the demo shop at the same moment", async () => {
  // login() throws if any of them is refused
  const visitors = await Promise.all(
    Array.from({ length: 5 }, () => api.login("demo@shoppilot.ai", "Demo@123")),
  );
  const replies = await Promise.all(visitors.map((visitor) => visitor("GET", "/products")));
  assert.deepEqual([...new Set(replies.map((reply) => reply.status))], [200]);
});

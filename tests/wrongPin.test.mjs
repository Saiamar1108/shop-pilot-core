import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { loadApp } from "./helpers.mjs";

let app;
let server;
let url;
const kept = new Map();
const asked = [];
let answer = () => ({ status: 200, body: {} });

before(async () => {
  globalThis.window ??= globalThis;
  globalThis.localStorage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, String(value)),
    removeItem: (key) => kept.delete(key),
  };
  server = createServer((req, res) => {
    asked.push(req.url);
    const { status, body } = answer(req);
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  url = `http://127.0.0.1:${server.address().port}`;
  app = await loadApp(url);
});
after(async () => {
  await app?.close();
  server?.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const refused = (message) => ({ status: 401, body: { success: false, message } });

test("a wrong PIN or password is sent once and does not end the session", async () => {
  const { api } = await app.load("/src/lib/api.ts");
  const { getAccessToken, setAccessToken } = await app.load("/src/lib/auth-store.ts");
  for (const [path, message] of [
    ["/auth/lock/verify", "Incorrect PIN. 4 attempts remaining."],
    ["/auth/lock/recover/verify", "Incorrect password. Please try again."],
    ["/auth/change-password", "Current password is incorrect"],
  ]) {
    setAccessToken("good");
    asked.length = 0;
    answer = (req) => (req.url === "/auth/refresh" ? refused("No session") : refused(message));

    await assert.rejects(api.post(path, {}), (error) => {
      assert.equal(error.response?.data.message, message);
      return true;
    });
    assert.deepEqual(asked, [path]);
    assert.equal(getAccessToken(), "good");
  }
});

test("an expired session on the lock screen is still renewed", async () => {
  const { api } = await app.load("/src/lib/api.ts");
  const { setAccessToken } = await app.load("/src/lib/auth-store.ts");
  setAccessToken("old");
  asked.length = 0;
  answer = (req) => {
    if (req.url === "/auth/refresh") return { status: 200, body: { data: { accessToken: "new" } } };
    return req.headers.authorization === "Bearer new"
      ? { status: 200, body: { success: true } }
      : refused("Authentication required");
  };
  const reply = await api.post("/auth/lock/verify", { pin: "1234" });
  assert.equal(reply.data.success, true);
  assert.deepEqual(asked, ["/auth/lock/verify", "/auth/refresh", "/auth/lock/verify"]);
});

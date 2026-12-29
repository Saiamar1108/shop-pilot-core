import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp, startStubApi } from "./helpers.mjs";

let app;
let api;
let reply = { status: 200 };
const kept = new Map();

before(async () => {
  globalThis.window ??= globalThis;
  globalThis.localStorage = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => kept.set(key, String(value)),
    removeItem: (key) => kept.delete(key),
  };
  api = await startStubApi(() => reply);
  app = await loadApp(api.url);
});
after(async () => {
  await app?.close();
  await api?.close();
});

test("a server hiccup does not sign anyone out", async () => {
  const store = await app.load("/src/lib/auth-store.ts");
  store.setAccessToken("good");

  reply = { status: 503 };
  assert.equal(await store.refreshAccessToken(api.url), null);
  assert.equal(store.getAccessToken(), "good");
  assert.equal(await store.refreshAccessToken("http://127.0.0.1:1"), null); // no connection
  assert.equal(store.getAccessToken(), "good");

  reply = { status: 200, data: { accessToken: "newer" } };
  assert.equal(await store.refreshAccessToken(api.url), "newer");
});

test("a session the server has ended is really over", async () => {
  const store = await app.load("/src/lib/auth-store.ts");
  store.setAccessToken("old");
  reply = { status: 401 };
  assert.equal(await store.refreshAccessToken(api.url), null);
  assert.equal(store.getAccessToken(), null);
});

test("only a refusal ends a session, not a failure", async () => {
  const { sessionIsOver } = await app.load("/src/lib/auth-store.ts");
  assert.equal(sessionIsOver({ response: { status: 401 } }), true);
  assert.equal(sessionIsOver({ response: { status: 503 } }), false);
  assert.equal(sessionIsOver(new Error("Network Error")), false);
});

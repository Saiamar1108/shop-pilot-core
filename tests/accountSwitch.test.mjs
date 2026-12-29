import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp, startStubApi } from "./helpers.mjs";

let stub;
let app;
let auth;
let api;
let holdNextCustomers = null;

// Logging in as "a@shop" returns the token "a@shop", and each token sees only its own customer.
before(async () => {
  stub = await startStubApi(async (req, body) => {
    if (req.url === "/auth/login" || req.url === "/auth/register") {
      return { data: { accessToken: body.email, user: {}, shop: null } };
    }
    if (req.url === "/customers") {
      const owner = req.headers.authorization.replace("Bearer ", "");
      if (holdNextCustomers) {
        const held = holdNextCustomers;
        holdNextCustomers = null;
        held.arrived();
        await held.release;
      }
      return { data: [{ _id: "1", name: `customer of ${owner}` }] };
    }
    return { data: null };
  });
  app = await loadApp(stub.url);
  auth = await app.load("/src/lib/auth-api.ts");
  api = await app.load("/src/lib/api.ts");
});

after(async () => {
  await app?.close();
  await stub?.close();
});

const customerNames = async () => (await api.getCustomers()).map((customer) => customer.name);

test("logging in after a logout never shows the previous shop's data", async () => {
  await auth.loginAccount({ email: "a@shop", password: "x" });
  assert.deepEqual(await customerNames(), ["customer of a@shop"]);

  await auth.logoutAccount();
  await auth.loginAccount({ email: "b@shop", password: "x" });

  assert.deepEqual(await customerNames(), ["customer of b@shop"]);
});

test("switching account without a logout, as after an expired session, starts clean", async () => {
  await auth.loginAccount({ email: "c@shop", password: "x" });
  await customerNames();

  await auth.registerAccount({ name: "D", email: "d@shop", password: "x" });

  assert.deepEqual(await customerNames(), ["customer of d@shop"]);
});

test(
  "a request still running at logout cannot fill the next shop's cache",
  { timeout: 10000 },
  async () => {
    await auth.loginAccount({ email: "e@shop", password: "x" });
    let release;
    let arrived;
    const requestArrived = new Promise((resolve) => (arrived = resolve));
    holdNextCustomers = { arrived, release: new Promise((resolve) => (release = resolve)) };
    const slowRequest = api.getCustomers();
    await requestArrived;

    await auth.logoutAccount();
    await auth.loginAccount({ email: "f@shop", password: "x" });
    release();
    await slowRequest;

    assert.deepEqual(await customerNames(), ["customer of f@shop"]);
  },
);

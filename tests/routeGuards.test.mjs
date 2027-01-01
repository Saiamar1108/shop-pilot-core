import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp, startStubApi } from "./helpers.mjs";

const PUBLIC_PAGES = [
  "/",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/install",
];
const REDIRECT_ONLY = ["/ai-assistant"];

let stub;
let app;
let privateRoutes;

before(async () => {
  stub = await startStubApi(() => ({ status: 401 }));
  app = await loadApp(stub.url);
  const { routeTree } = await app.load("/src/routeTree.gen.ts");
  privateRoutes = Object.values(routeTree.children).filter(
    (route) => ![...PUBLIC_PAGES, ...REDIRECT_ONLY].includes(route.options.path),
  );
});

after(async () => {
  await app?.close();
  await stub?.close();
});

test("every private page sends signed-out visitors to the login page", async () => {
  assert.ok(privateRoutes.length >= 10);
  for (const { options } of privateRoutes) {
    assert.ok(options.beforeLoad, `${options.path} has no login guard`);
    await assert.rejects(
      async () => options.beforeLoad({}),
      (thrown) => thrown.options?.to === "/login",
      `${options.path} let a signed-out visitor in`,
    );
  }
});

test("login is only checked in the browser, where the session is stored", () => {
  for (const { options } of privateRoutes) {
    assert.equal(options.ssr, false, `${options.path} checks login on the server`);
  }
});

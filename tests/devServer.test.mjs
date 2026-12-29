import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { rootDir } from "./helpers.mjs";

let vite;
let baseUrl;

// Uses the project's real vite.config.ts, exactly like `npm run dev`.
before(async () => {
  vite = await createServer({
    root: rootDir,
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0 },
  });
  await vite.listen();
  baseUrl = `http://127.0.0.1:${vite.httpServer.address().port}`;
});

after(() => vite?.close());

test("npm run dev serves the home page", async () => {
  const response = await fetch(baseUrl);

  assert.equal(response.status, 200);
  assert.match(await response.text(), /ShopPilot AI/);
});

test("refreshing a private page does not redirect to login on the server", async () => {
  for (const page of ["/dashboard", "/invoices", "/customers", "/settings", "/assistant"]) {
    const response = await fetch(baseUrl + page, { redirect: "manual" });

    assert.equal(response.status, 200, page);
  }
});

test("a password can never end up in the page address", async () => {
  // Before React is running, the browser submits forms by itself. A form without
  // method="post" would then put the email and password into the URL.
  for (const page of ["/login", "/register"]) {
    const html = await (await fetch(baseUrl + page)).text();

    assert.match(html, /<form[^>]*method="post"/, page);
    assert.match(html, /<button[^>]*(type="submit"[^>]*disabled|disabled[^>]*type="submit")/, page);
  }
});

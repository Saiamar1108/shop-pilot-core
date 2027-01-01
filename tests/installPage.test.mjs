import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { rootDir } from "./helpers.mjs";

let vite;
let page;
before(async () => {
  vite = await createServer({
    root: rootDir,
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0 },
  });
  await vite.listen();
  const url = `http://127.0.0.1:${vite.httpServer.address().port}/install`;
  const response = await fetch(url);
  page = await response.text();
});
after(() => vite?.close());

test("the page behind the QR code explains how to install before any script runs", () => {
  assert.match(page, /rel="manifest"/);
  assert.match(page, /Add to Home screen/);
  assert.match(page, /Install ShopPilot AI/);
});

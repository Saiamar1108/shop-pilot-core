import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const file = (name) => readFile(new URL(`../public/${name}`, import.meta.url));
/** Width and height, from the start of a PNG file. */
const sizeOf = (png) => [png.readUInt32BE(16), png.readUInt32BE(20)];

test("a phone has everything it needs to install the app", async () => {
  const app = JSON.parse(await file("manifest.webmanifest"));
  assert.equal(app.name, "ShopPilot AI");
  assert.ok(app.short_name.length <= 12, "fits under the icon");
  assert.equal(app.display, "standalone");
  assert.equal(app.start_url, "/dashboard");
  assert.equal(app.scope, "/");

  for (const size of ["192x192", "512x512"]) {
    assert.ok(
      app.icons.some((icon) => icon.sizes === size && icon.purpose === "any"),
      size,
    );
  }
  assert.ok(app.icons.some((icon) => icon.purpose === "maskable"));
  for (const icon of app.icons) {
    const [width, height] = sizeOf(await file(icon.src.slice(1)));
    assert.equal(`${width}x${height}`, icon.sizes, icon.src);
  }
});

test("without internet the app says so, and it never serves old pages", async () => {
  const worker = String(await file("sw.js"));
  assert.match(worker, /offline\.html/);
  assert.match(worker, /mode !== "navigate"/);
  assert.match(String(await file("offline.html")), /No internet/);
});

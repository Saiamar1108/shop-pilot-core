import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { loadApp } from "./helpers.mjs";

let app;
let phone;
before(async () => {
  app = await loadApp("http://127.0.0.1:1");
  phone = await app.load("/src/lib/phone.ts");
});
after(() => app?.close());

test("numbers read the same however they were saved", () => {
  for (const saved of ["9876543210", "+91 98765 43210", "919876543210", "09876543210"]) {
    assert.equal(phone.localNumber(saved), "9876543210");
    assert.equal(phone.formatPhone(saved), "+91 98765 43210");
  }
});

test("something that is not a full number is shown as it is", () => {
  assert.equal(phone.formatPhone("12345"), "12345");
  assert.equal(phone.formatPhone(""), "");
});

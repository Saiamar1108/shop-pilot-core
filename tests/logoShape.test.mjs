import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../src/${path}`, import.meta.url), "utf8");
const numbers = (text) => text.match(/-?[\d.]+/g).map(Number);

test("the entrance draws the same logo as the rest of the app", async () => {
  const [shape, css] = await Promise.all([read("lib/logo-shape.ts"), read("arrival.css")]);
  for (const name of ["plane", "bill"]) {
    for (const half of ["left", "right"]) {
      const drawn = shape.match(new RegExp(`${name.toUpperCase()} = {[^}]*${half}: "([^"]+)"`))[1];
      const styled = css.match(new RegExp(`--${name}-${half}: polygon\\(([^)]+)\\)`))[1];
      const [a, b] = [numbers(drawn), numbers(styled)];
      assert.equal(a.length, b.length);
      a.forEach((value, index) => assert.ok(Math.abs((value / 48) * 100 - b[index]) < 0.06));
    }
  }
});

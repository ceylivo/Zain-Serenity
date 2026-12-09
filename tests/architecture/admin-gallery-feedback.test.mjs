import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const page = await readFile(new URL("../../src/app/admin/(private)/gallery/page.tsx", import.meta.url), "utf8");

test("gallery management validates API responses and shows failures in the page", () => {
  assert.match(page, /if \(!res\.ok\) throw new Error\(data\.error/);
  assert.match(page, /if \(!Array\.isArray\(data\)\)/);
  assert.match(page, /The image could not be deleted/);
  assert.match(page, /The image category could not be updated/);
  assert.match(page, /role="alert"/);
});

test("gallery upload previews release temporary object URLs when replaced or unmounted", () => {
  assert.match(page, /URL\.createObjectURL\(selected\)/);
  assert.match(page, /URL\.revokeObjectURL\(filePreview\)/);
});

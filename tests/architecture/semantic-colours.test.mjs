import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("indigo remains the brand accent while semantic status colours remain meaningful", async () => {
  const css = await readFile(new URL("../../src/app/globals.css", import.meta.url), "utf8");
  assert.match(css, /--accent-strong:\s*#5b5ce2|--accent-strong:\s*#4647c8/i);
  assert.doesNotMatch(css, /Retire legacy green\/emerald utility surfaces/);
  assert.doesNotMatch(css, /\[class~="bg-emerald-500"\][\s\S]*?background-color:\s*var\(--accent-strong\)/);
  assert.match(css, /prefers-reduced-motion/);
});

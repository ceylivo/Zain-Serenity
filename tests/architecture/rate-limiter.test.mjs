import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(
  new URL("../../src/lib/rateLimiter.ts", import.meta.url),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const { rateLimit } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

test("rate limiter enforces a fixed window and reports remaining attempts", () => {
  assert.deepEqual(rateLimit("unit-window", 2, 60_000), { ok: true, remaining: 1 });
  assert.deepEqual(rateLimit("unit-window", 2, 60_000), { ok: true, remaining: 0 });
  assert.deepEqual(rateLimit("unit-window", 2, 60_000), { ok: false, remaining: 0 });
});

test("rate limiter resets expired windows", () => {
  const originalNow = Date.now;
  let now = 1_000_000;
  Date.now = () => now;
  try {
    assert.equal(rateLimit("unit-expiry", 1, 1_000).ok, true);
    assert.equal(rateLimit("unit-expiry", 1, 1_000).ok, false);
    now += 1_001;
    assert.equal(rateLimit("unit-expiry", 1, 1_000).ok, true);
  } finally {
    Date.now = originalNow;
  }
});

test("rate limiter rejects invalid limits, windows and empty keys", () => {
  assert.throws(() => rateLimit("invalid-limit", 0, 60_000), /positive integer/);
  assert.throws(() => rateLimit("invalid-window", 1, 0), /positive finite duration/);
  assert.throws(() => rateLimit("   ", 1, 60_000), /key must not be empty/);
});

test("rate limiter evicts old keys instead of growing without a bound", () => {
  assert.equal(rateLimit("bounded-oldest-key", 1, 60_000).ok, true);
  for (let index = 0; index < 10_001; index++) {
    rateLimit(`bounded-key-${index}`, 1, 60_000);
  }
  assert.equal(rateLimit("bounded-oldest-key", 1, 60_000).ok, true);
});

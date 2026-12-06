import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../../src/lib/dbConnect.ts", import.meta.url), "utf8");

test("MongoDB connection pool sizes are validated and capped per instance", () => {
  assert.match(source, /function readPoolSize\(/);
  assert.match(source, /readPoolSize\(process\.env\.MONGODB_MAX_POOL_SIZE, 10, 1, 20\)/);
  assert.match(source, /readPoolSize\(process\.env\.MONGODB_MIN_POOL_SIZE, 0, 0, maxPoolSize\)/);
  assert.match(source, /maxPoolSize,/);
  assert.match(source, /minPoolSize,/);
  assert.doesNotMatch(source, /Number\(process\.env\.MONGODB_(?:MAX|MIN)_POOL_SIZE/);
});

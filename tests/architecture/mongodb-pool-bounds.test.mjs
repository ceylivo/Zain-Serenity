import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const source = await readFile(new URL("../../src/lib/dbConnect.ts", import.meta.url), "utf8");

test("MongoDB connection pool sizes are validated and capped per instance", () => {
  assert.match(source, /function readPoolSize\(/);
  assert.match(source, /readPoolSize\(process\.env\.MONGODB_MAX_POOL_SIZE, 10, 1, 20\)/);
  assert.match(source, /readPoolSize\(process\.env\.MONGODB_MIN_POOL_SIZE, 0, 0, maxPoolSize\)/);
  assert.match(source, /maxPoolSize,/);
  assert.match(source, /minPoolSize,/);
  assert.doesNotMatch(source, /Number\(process\.env\.MONGODB_(?:MAX|MIN)_POOL_SIZE/);
});

test("deployment preflight rejects MongoDB pool values above the per-instance ceiling", () => {
  const script = fileURLToPath(new URL("../../scripts/check-deployment-env.mjs", import.meta.url));
  const result = spawnSync(process.execPath, [script], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH ?? "",
      MONGODB_URI: "mongodb+srv://cluster.example/zain_serenity",
      NEXTAUTH_SECRET: "ci-only-secret-with-at-least-32-bytes",
      NEXTAUTH_URL: "https://app.example.invalid",
      NEXT_PUBLIC_BASE_URL: "https://app.example.invalid",
      EMAIL_USER: "ci@example.invalid",
      EMAIL_PASS: "ci-only-mail-password",
      MONGODB_MAX_POOL_SIZE: "21",
      MONGODB_MIN_POOL_SIZE: "0",
    },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /MONGODB_MAX_POOL_SIZE must be an integer between 1 and 20/);
});

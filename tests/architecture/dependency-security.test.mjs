import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("cross-spawn lockfile resolves to the patched release", async () => {
  const lock = JSON.parse(await readFile(new URL("../../package-lock.json", import.meta.url), "utf8"));
  assert.equal(lock.packages["node_modules/cross-spawn"]?.version, "7.1.0");
});

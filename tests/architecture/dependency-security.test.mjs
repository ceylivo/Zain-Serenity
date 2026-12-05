import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("cross-spawn lockfile resolves to the patched release", async () => {
  const lock = JSON.parse(await readFile(new URL("../../package-lock.json", import.meta.url), "utf8"));
  assert.equal(lock.packages["node_modules/cross-spawn"]?.version, "7.1.2");
  const pkg = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.overrides?.["cross-spawn"], "7.1.2");
  assert.equal(lock.packages["node_modules/@typescript-eslint/typescript-estree/node_modules/minimatch"]?.version, "11.0.10");
  assert.equal(pkg.overrides?.["@typescript-eslint/typescript-estree"]?.minimatch, "11.0.10");
});

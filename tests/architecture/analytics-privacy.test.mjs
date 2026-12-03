import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const providers = await readFile(new URL("../../src/components/Providers.tsx", import.meta.url), "utf8");

test("analytics events never send account identifiers", () => {
  assert.match(providers, /gtag\("event", "login", \{ method: loginMethod \}\)/);
  assert.doesNotMatch(providers, /session\.user\.id/);
  assert.doesNotMatch(providers, /user_id|user_properties|crm_user_id/);
  assert.doesNotMatch(providers, /session\.user\.email|session\.user\.name/);
});

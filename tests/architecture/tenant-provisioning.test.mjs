import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("tenant provisioning applies an account-scoped daily creation budget", async () => {
  const route = await read("../../src/app/api/tenants/route.ts");
  assert.match(route, /tenant-create:\$\{session\.user\.id\}/);
  assert.match(route, /24 \* 60 \* 60_000/);
  assert.match(route, /TENANT_CREATION_RATE_LIMITED/);
});

test("public property discovery counts and paginates before loading related inventory and rates", async () => {
  const route = await read("../../src/app/api/public/properties/route.ts");
  const queryAt = route.indexOf("Property.aggregate");
  const relatedAt = route.indexOf("RoomType.find");
  assert.ok(queryAt >= 0 && relatedAt > queryAt);
  assert.match(route, /\$facet/);
  assert.match(route, /\$skip:\(page-1\)\*limit/);
  assert.match(route, /\$limit:limit/);
  assert.match(route, /from:Tenant\.collection\.name/);
  assert.doesNotMatch(route, /Tenant\.find\(\{status:"active"\}\)/);
  assert.match(route, /scope:"current_page_candidates"/);
});
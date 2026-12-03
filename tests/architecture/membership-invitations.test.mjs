import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("staff invitations are owner-only, rate-limited and expire", async () => {
  const route = await read("../../src/app/api/tenants/[tenantSlug]/members/invitations/route.ts");
  const model = await read("../../src/models/MembershipInvitation.ts");
  assert.match(route, /permission: "tenant:manage_members"/);
  assert.match(route, /access\.role !== "tenant_owner"/);
  assert.match(route, /rateLimit/);
  assert.match(route, /randomBytes\(32\)/);
  assert.match(route, /createHash\("sha256"\)/);
  assert.match(route, /7 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(route, /sendMail/);
  assert.match(model, /tokenHash: \{ type: String, required: true, unique: true, select: false \}/);
  assert.match(model, /expireAfterSeconds: 0/);
});

test("invitation acceptance requires a verified matching account and consumes the token transactionally", async () => {
  const route = await read("../../src/app/api/membership-invitations/accept/route.ts");
  assert.match(route, /user\.isVerified/);
  assert.match(route, /invitation\.email\.toLowerCase\(\) !== user\.email\.toLowerCase\(\)/);
  assert.match(route, /expiresAt: \{ \$gt: new Date\(\) \}/);
  assert.match(route, /dbSession\.withTransaction/);
  assert.match(route, /invitation\.status = "accepted"/);
  assert.match(route, /Membership\.create/);
});

test("invitation acceptance page preserves the token through safe login callback", async () => {
  const page = await read("../../src/app/workspace/invitations/accept/page.tsx");
  const login = await read("../../src/app/login/LoginContent.tsx");
  assert.match(page, /membership-invitations\/accept/);
  assert.match(page, /callbackUrl/);
  assert.match(page, /Create an account first/);
  assert.match(login, /requested\.startsWith\("\/"\) && !requested\.startsWith\("\/\/"\)/);
});

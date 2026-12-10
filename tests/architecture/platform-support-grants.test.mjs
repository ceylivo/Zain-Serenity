import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("temporary support grants are owner-issued, maintainer-only, bounded and auditable", async () => {
  const model = await read("../../src/models/PlatformSupportGrant.ts");
  const route = await read("../../src/app/api/platform/support-grants/route.ts");
  const revoke = await read("../../src/app/api/platform/support-grants/[grantId]/route.ts");
  assert.match(model, /tenantId:.*required: true, immutable: true/);
  assert.match(model, /grantedToUserId:.*required: true, immutable: true/);
  assert.match(model, /expiresAt:.*required: true/);
  assert.match(model, /unique: true, partialFilterExpression: \{ revokedAt: \{ \$exists: false \} \}/);
  assert.match(route, /canManagePlatform\(session\.user\)/);
  assert.match(route, /target\.platformRole !== "maintainer"/);
  assert.match(route, /target\.isVerified !== true/);
  assert.match(route, /durationMinutes < 15 \|\| durationMinutes > 240/);
  assert.match(route, /expiresAt: \{ \$lte: now \}/);
  assert.match(route, /revocationReason: "expired"/);
  assert.match(route, /dbSession\.withTransaction/);
  assert.match(route, /AuditLog\.create\(\[\{/);
  assert.match(route, /session: dbSession/);
  assert.match(route, /platform\.support_access\.granted/);
  assert.match(revoke, /canManagePlatform\(session\.user\)/);
  assert.match(revoke, /revokedAt: new Date\(\)/);
  assert.match(revoke, /revocationReason: "owner_revoked"/);
  assert.match(revoke, /platform\.support_access\.revoked/);
});

test("maintainer support summary requires a live grant and exposes read-only aggregate data only", async () => {
  const route = await read("../../src/app/api/platform/support/[tenantId]/route.ts");
  assert.match(route, /getPlatformRole\(session\.user\)/);
  assert.match(route, /grantedToUserId: new mongoose\.Types\.ObjectId\(session\.user\.id\)/);
  assert.match(route, /revokedAt: \{ \$exists: false \}/);
  assert.match(route, /expiresAt: \{ \$gt: new Date\(\) \}/);
  assert.match(route, /mode: "read_only"/);
  assert.match(route, /platform\.support_access\.read/);
  assert.doesNotMatch(route, /Booking\.find\(/);
  assert.doesNotMatch(route, /GuestServiceRequest\.find\(/);
  assert.doesNotMatch(route, /ConversationMessage\.find\(/);
});

test("support access UI is owner-only and discloses scope, duration and revocation", async () => {
  const page = await read("../../src/app/platform/support/page.tsx");
  const scopedView = await read("../../src/app/platform/support/[tenantId]/page.tsx");
  const ui = await read("../../src/components/platform/PlatformSupportConsole.tsx");
  const layout = await read("../../src/app/platform/layout.tsx");
  assert.match(page, /getPlatformRole\(session\.user\) !== "owner"/);
  assert.match(ui, /read-only/);
  assert.match(ui, /240/);
  assert.match(ui, /Revoke now/);
  assert.match(layout, /href:"\/platform\/support"/);
  assert.match(scopedView, /PlatformSupportGrant\.findOne/);
  assert.match(scopedView, /Read-only support session/);
  assert.match(scopedView, /platform\.support_access\.read/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = (path) => readFile(new URL(path, import.meta.url), "utf8");

const permissions = await readFile(
  new URL("../../src/lib/permissions.ts", import.meta.url),
  "utf8",
);
const compiledPermissions = ts.transpileModule(permissions, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const permissionApi = await import(`data:text/javascript;base64,${Buffer.from(compiledPermissions).toString("base64")}`);
const tenantAccess = await readFile(
  new URL("../../src/lib/tenantAccess.ts", import.meta.url),
  "utf8",
);

test("unknown runtime tenant roles fail closed for permission checks", () => {
  assert.match(permissions, /return isTenantRole\(role\) && ROLE_PERMISSIONS\[role\]\.includes\(permission\)/);
  assert.match(permissions, /return isTenantRole\(role\) \? ROLE_PERMISSIONS\[role\] : \[\]/);
  assert.match(permissions, /Object\.prototype\.hasOwnProperty\.call\(ROLE_PERMISSIONS, value\)/);
});

test("tenant access requires an active membership scoped to the requested tenant", () => {
  assert.match(tenantAccess, /Tenant\.findOne\(\{ slug: input\.tenantSlug \}\)/);
  assert.match(tenantAccess, /tenant\.status !== "active"/);
  assert.match(tenantAccess, /if \(!isTenantRole\(membership\.role\)\) \{[\s\S]*?reason: "permission_denied"/);
  assert.match(tenantAccess, /role: membership\.role,/);
  assert.doesNotMatch(tenantAccess, /membership\.role as TenantRole/);
  assert.match(tenantAccess, /tenantId: tenant\._id,[\s\S]*?userId: new mongoose\.Types\.ObjectId\(input\.userId\),[\s\S]*?status: "active"/);
});

test("non-owner membership cannot access properties outside its assignment", () => {
  assert.match(tenantAccess, /membership\.role !== "tenant_owner"/);
  assert.match(tenantAccess, /assignedProperties\.some\(\(id\) => id\.equals\(property\._id\)\)/);
  assert.match(tenantAccess, /reason: "permission_denied"/);
});

test("tenant-scoped filters cannot be overwritten by caller filters", () => {
  assert.match(tenantAccess, /return \{ \.\.\.filter, tenantId \}/);
});

test("permission API denies malformed roles at runtime", () => {
  assert.equal(permissionApi.hasPermission("unknown_role", "tenant:read"), false);
  assert.deepEqual(permissionApi.getRolePermissions("unknown_role"), []);
  assert.equal(permissionApi.hasPermission("housekeeping", "payment:refund"), false);
  assert.equal(permissionApi.hasPermission("tenant_owner", "payment:refund"), true);
});


test("staff membership API is owner-only, verified-user-only and property scoped", async () => {
  const collection = await source("../../src/app/api/tenants/[tenantSlug]/members/route.ts");
  const item = await source("../../src/app/api/tenants/[tenantSlug]/members/[membershipId]/route.ts");
  assert.match(collection, /permission: "tenant:manage_members"/);
  assert.match(collection, /access\.role !== "tenant_owner"/);
  assert.match(collection, /User\.findOne\(\{ email \}\)/);
  assert.match(collection, /!user\.isVerified/);
  assert.match(collection, /propertyIds\.length === 0/);
  assert.match(collection, /Property\.find\(\{ tenantId: resolved\.access\.tenantId/);
  assert.match(collection, /withTransaction/);
  assert.match(item, /permission: "tenant:manage_members"/);
  assert.match(item, /membership\.role === "tenant_owner"/);
  assert.match(item, /tenantId: access\.tenantId/);
  assert.match(item, /membership\.updated/);
});

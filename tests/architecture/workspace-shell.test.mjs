import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("workspace routes use a shared responsive navigation shell without the public hotel navbar", async () => {
  const layout = await read("../../src/app/workspace/layout.tsx");
  const shell = await read("../../src/components/WorkspaceShell.tsx");
  const wrapper = await read("../../src/components/PublicLayoutWrapper.tsx");
  assert.ok(layout.includes("WorkspaceShell"));
  for (const href of ["/workspace/bookings", "/workspace/rooms", "/workspace/room-timeline", "/workspace/inventory", "/workspace/housekeeping", "/workspace/maintenance", "/workspace/payments", "/workspace/payment-settings"]) assert.ok(shell.includes(href));
  assert.ok(shell.includes("aria-current"));
  assert.ok(shell.includes("overflow-y-auto"));
  assert.ok(shell.includes("overscroll-contain"));
  assert.ok(shell.includes("aria-label"));
  assert.ok(wrapper.includes("isWorkspaceRoute"));
  assert.ok(wrapper.includes('href="#main-content"'));
  assert.ok(wrapper.includes('id="main-content"'));
  assert.ok(shell.includes('href="#main-content"'));
  assert.ok(shell.includes('id="main-content"'));
});

test("application metadata describes the hospitality SaaS product, not a single resort", async () => {
  const layout = await read("../../src/app/layout.tsx");
  assert.ok(layout.includes("Hospitality, beautifully managed"));
  assert.ok(layout.includes("modern hospitality platform for property discovery"));
  assert.ok(!layout.includes("Luxury Coastal Retreat in Crystal Cove"));
  assert.ok(!layout.includes("luxury eco"));
});

test("workspace navigation exposes an owner onboarding flow backed by tenant and property APIs", async () => {
  const shell = await read("../../src/components/WorkspaceShell.tsx");
  const setup = await read("../../src/app/workspace/setup/page.tsx");
  assert.ok(shell.includes('href: "/workspace/setup"'));
  assert.ok(setup.includes('fetch("/api/tenants"'));
  assert.ok(setup.includes('/api/tenants/${encodeURIComponent(tenant.slug)}/properties'));
  assert.ok(setup.includes("createdTenant"));
  assert.ok(setup.includes("E2E") === false);
});

test("workspace navigation is role-aware and mobile drawer implements dialog keyboard semantics", async () => {
  const shell = await read("../../src/components/WorkspaceShell.tsx");
  assert.match(shell, /const visibleNavigation = navigation\.filter/);
  assert.match(shell, /memberRoles\.includes\(role\)/);
  assert.match(shell, /roles: \["tenant_owner","property_manager","housekeeping"\]/);
  assert.match(shell, /aria-modal="true"/);
  assert.match(shell, /role="dialog"/);
  assert.match(shell, /event\.key === "Escape"/);
  assert.match(shell, /event\.shiftKey/);
  assert.match(shell, /document\.body\.style\.overflow = "hidden"/);
});

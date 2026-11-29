import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workflow = await readFile(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8");
const reconciliation = await readFile(new URL("../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/reconciliation/route.ts", import.meta.url), "utf8");

test("CI starts MongoDB with mongod replica-set arguments, not Docker create options", () => {
  assert.match(workflow, /docker run --detach --name zain-serenity-mongodb/);
  assert.match(workflow, /mongo:7 mongod --replSet rs0 --bind_ip_all/);
  assert.doesNotMatch(workflow, /^\s+services:\s*$/m);
  assert.doesNotMatch(workflow, /^\s+--replSet rs0\s*$/m);
});

test("CI initializes and waits for a writable MongoDB replica-set primary", () => {
  assert.match(workflow, /rs\.initiate\(/);
  assert.match(workflow, /db\.hello\(\)\.isWritablePrimary/);
  assert.match(workflow, /MongoDB replica set did not become PRIMARY/);
  assert.match(workflow, /replicaSet=rs0/);
});

test("CI always removes its isolated MongoDB container", () => {
  assert.match(workflow, /if: always\(\)/);
  assert.match(workflow, /docker rm --force zain-serenity-mongodb/);
});


test("reconciliation never silently assigns a default currency to legacy bookings", () => {
  assert.match(reconciliation, /currency: \{ \$type: "string", \$ne: "" \}/);
  assert.match(reconciliation, /unclassifiedCurrencyBookings/);
  assert.match(reconciliation, /Bookings with missing currency are excluded from monetary outstanding totals/);
  assert.doesNotMatch(reconciliation, /\$ifNull: \["\$currency", "PKR"\]/);
});

const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
const styles = await readFile(new URL("../src/app/globals.css", import.meta.url), "utf8");

test("CI enforces high-severity dependency audit before application validation", () => {
  assert.match(workflow, /npm audit --audit-level=high/);
  assert.match(packageJson.scripts["validate:saas"], /^npm audit --audit-level=high &&/);
});

test("global accessibility styles provide visible focus and reduced-motion support", () => {
  assert.match(styles, /:focus-visible/);
  assert.match(styles, /prefers-reduced-motion: reduce/);
  assert.match(styles, /scroll-behavior: auto/);
  assert.match(styles, /\.skip-link:focus/);
});

const browserWorkflow = workflow;

test("CI runs customer browser smoke tests after production build", () => {
  assert.match(browserWorkflow, /npm install --no-save --package-lock=false @playwright\/test/);
  assert.match(browserWorkflow, /npx playwright install --with-deps chromium/);
  assert.match(browserWorkflow, /npm run test:e2e/);
  assert.match(packageJson.scripts["test:e2e"], /^playwright test$/);
});

test("CI pins the Playwright browser runner to a stable release", () => {
  assert.match(workflow, /@playwright\/test@1\.65\.1/);
});

const tsconfig = JSON.parse(await readFile(new URL("../tsconfig.json", import.meta.url), "utf8"));

test("browser-only Playwright config is excluded from application TypeScript compilation", () => {
  assert.ok(tsconfig.exclude.includes("playwright.config.ts"));
  assert.ok(tsconfig.exclude.includes("tests/e2e"));
});
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const config = await readFile(new URL("../../next.config.ts", import.meta.url), "utf8");
const script = await readFile(new URL("../../scripts/check-deployment-env.mjs", import.meta.url), "utf8");
const pkg = JSON.parse(await readFile(new URL("../../package.json", import.meta.url), "utf8"));

test("application sends baseline browser security headers", () => {
  for (const header of ["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy"]) {
    assert.ok(config.includes(header), `Missing ${header}`);
  }
  assert.match(config, /poweredByHeader: false/);
});

test("production preflight checks required secrets, HTTPS origins and optional integration pairs", () => {
  for (const name of ["MONGODB_URI", "NEXTAUTH_SECRET", "NEXTAUTH_URL", "NEXT_PUBLIC_BASE_URL", "EMAIL_USER", "EMAIL_PASS"]) {
    assert.ok(script.includes(name), `Missing validation for ${name}`);
  }
  assert.match(script, /32 bytes/);
  assert.match(script, /https:/);
  assert.match(script, /Configure all or none/);
  assert.equal(pkg.scripts["check:deployment-env"], "node scripts/check-deployment-env.mjs");
});

test("CI retains browser failure diagnostics as a short-lived artifact", () => {
  assert.match(workflow, /name: Upload browser test diagnostics/);
  assert.match(workflow, /path: test-results\//);
  assert.match(workflow, /retention-days: 14/);
});

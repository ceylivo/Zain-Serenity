import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read = path => readFile(new URL(path, import.meta.url), "utf8");
test("legacy admin role never implies platform owner privileges", async () => {
 const access=await read("../../src/lib/platformAccess.ts");
 const auth=await read("../../src/app/api/auth/[...nextauth]/route.ts");
 assert.doesNotMatch(access,/user\.role\s*===\s*["']admin["']\s*\)\s*return\s*["']owner["']/);
 assert.doesNotMatch(auth,/role\s*===\s*["']admin["']\s*\?\s*["']owner["']/);
 assert.match(access,/user\.platformRole\s*===\s*["']owner["']/);
 assert.match(access,/PLATFORM_OWNER_EMAILS/);
 assert.match(access,/normalizedEmail && ownerEmails\.includes\(normalizedEmail\)/);
});
test("credentials login throttles failed attempts only",async()=>{
 const auth=await read("../../src/app/api/auth/[...nextauth]/route.ts");
 assert.match(auth,/credentials\.email\.trim\(\)\.toLowerCase\(\)/);
 assert.match(auth,/auth-login-account:/);
 assert.match(auth,/if \(!isVerified \|\| !isPasswordValid\)\s*\{[\s\S]*?rateLimit\(/);
});
test("OAuth provider is registered only when both credentials are configured",async()=>{
 const auth=await read("../../src/app/api/auth/[...nextauth]/route.ts");
 assert.match(auth,/process\.env\.GOOGLE_CLIENT_ID\s*&&\s*process\.env\.GOOGLE_CLIENT_SECRET/);
});
test("rate-limit identity comes from Cloudflare canonical client address",async()=>{
 const proxy=await read("../../src/proxy.ts"),ip=await read("../../src/lib/trustedClientIp.ts");
 assert.match(proxy,/getTrustedClientIp\(req\.headers\)/);
 assert.doesNotMatch(proxy,/req\.headers\.get\(["']x-forwarded-for["']\)/i);
 assert.match(ip,/headers\.get\(["']cf-connecting-ip["']\)/i);
 assert.match(ip,/isIP\(value\)/);
 assert.doesNotMatch(ip,/headers\.get\(["']x-forwarded-for["']\)/i);
 assert.doesNotMatch(ip,/headers\.get\(["']x-real-ip["']\)/i);
});
test("public form handlers use trusted ingress identity",async()=>{
 for(const path of ["../../src/app/api/auth/register/route.ts","../../src/app/api/auth/forgot-password/route.ts","../../src/app/api/auth/reset-password/route.ts","../../src/app/api/contact/route.ts"]){
  const source=await read(path);assert.match(source,/getTrustedClientIp\(/,path);
  assert.doesNotMatch(source,/headers\.get\(["']x-forwarded-for["']\)/i,path);
 }
});
test("anonymous analytics enforces source-IP budget independent of visitor IDs",async()=>{
 const events=await read("../../src/app/api/platform/events/route.ts");
 assert.match(events,/platform-event-ip:/);assert.match(events,/platform-event-visitor:/);
 assert.match(events,/getTrustedClientIp\(request\.headers\)/);
});


test("all legacy admin API routes require explicit platform-owner authorization", async () => {
 const routes = [
 "../../src/app/api/admin/bookings/[id]/route.ts",
 "../../src/app/api/admin/dashboard/route.ts",
 "../../src/app/api/admin/gallery/[id]/route.ts",
 "../../src/app/api/admin/gallery/route.ts",
 "../../src/app/api/admin/rooms/[id]/route.ts",
 "../../src/app/api/admin/rooms/route.ts",
 "../../src/app/api/admin/rooms/stats/route.ts",
 "../../src/app/api/admin/stats/route.ts",
 "../../src/app/api/admin/upload/route.ts",
 "../../src/app/api/admin/users/[id]/route.ts",
 "../../src/app/api/admin/users/route.ts",
 "../../src/app/api/admin/verify-user/route.ts"
 ];
 for (const path of routes) {
  const source = await read(path);
  assert.match(source, /canManagePlatform\(session\.user\)/, path);
  assert.doesNotMatch(source, /session\?\.user\?\.role\s*===?\s*["']admin["']/, path);
 }
});

test("legacy user deletion revokes sessions and preserves historical references", async () => {
 const route = await read("../../src/app/api/admin/users/[id]/route.ts");
 assert.match(route, /You cannot delete your own platform-owner account/);
 assert.match(route, /deactivated: true/);
 assert.match(route, /\$inc: \{ tokenVersion: 1 \}/);
 assert.doesNotMatch(route, /User\.findByIdAndDelete/);
});

test("SaaS lint covers the full source, test and script trees", async () => {
 const lint = await read("../../scripts/lint-saas.mjs");
 assert.match(lint, /src\/\*\*\/\*\.\{js,jsx,ts,tsx,mjs,cjs\}/);
 assert.match(lint, /tests\/\*\*\/\*\.\{js,mjs,cjs,ts,tsx\}/);
 assert.match(lint, /scripts\/\*\*\/\*\.\{js,mjs,cjs,ts,tsx\}/);
 assert.doesNotMatch(lint, /const files = \[[\s\S]*?src\/models\/Tenant\.ts/);
});

test("platform announcement links derive their origin from Cloudflare request context", async () => {
 const route = await read("../../src/app/api/platform/communications/route.ts");
 assert.match(route, /new URL\(request\.url\)\.origin/);
 assert.doesNotMatch(route, /vercel\.app/i);
});

test("platform email campaigns are idempotent and persist intent before SMTP delivery", async () => {
 const model = await read("../../src/models/PlatformEmailCampaign.ts");
 const route = await read("../../src/app/api/platform/communications/route.ts");
 const page = await read("../../src/app/platform/communications/page.tsx");
 assert.match(model, /idempotencyKey: \{ type: String, required: true/);
 assert.match(model, /unique: true/);
 assert.match(route, /request\.headers\.get\("idempotency-key"\)/);
 assert.match(route, /status: "sending", idempotencyKey, sentBy/);
 assert.ok(route.indexOf("PlatformEmailCampaign.create") < route.indexOf("transporter.sendMail"));
 assert.ok(route.indexOf("PlatformEmailCampaign.findOneAndUpdate") < route.indexOf("AuditLog.create"));
 assert.match(page, /"Idempotency-Key":idempotencyKey/);
 assert.match(page, /requestKey\|\|createIdempotencyKey\(\)/);
});

test("platform communications UI requires explicit owner role", async () => {
 const page = await read("../../src/app/platform/communications/page.tsx");
 assert.match(page, /session\?\.user\?\.platformRole==="owner"/);
 assert.doesNotMatch(page, /session\?\.user\?\.role==="admin"/);
});

test("email owner bootstrap role is propagated into the signed-in session", async () => {
 const auth = await read("../../src/app/api/auth/[...nextauth]/route.ts");
 assert.match(auth, /getPlatformRole\(currentUser\)/);
});

test("legacy dashboard and stats endpoints cannot report booking value as revenue", async () => {
 for (const path of ["../../src/app/api/admin/dashboard/route.ts","../../src/app/api/admin/stats/route.ts","../../src/app/api/admin/rooms/stats/route.ts"]) {
  const source = await read(path);
  assert.match(source, /status: 410/);
  assert.match(source, /LEGACY_PLATFORM_REPORT_RETIRED/);
  assert.match(source, /booking value|booking totals|financial reports/i);
 }
});

test("legacy public review endpoint cannot create unverified room reviews", async () => {
 const source = await read("../../src/app/api/reviews/route.ts");
 assert.match(source, /LEGACY_REVIEW_FLOW_RETIRED/);
 assert.match(source, /status: 410/);
 assert.doesNotMatch(source, /Review\.create/);
});

test("verification resend is privacy-preserving, hashed and rate-limited", async () => {
 const route = await read("../../src/app/api/auth/resend-verification/route.ts");
 assert.match(route, /verify-resend-ip:/);
 assert.match(route, /verify-resend-account:/);
 assert.match(route, /createHash\("sha256"\)/);
 assert.match(route, /verificationTokenExpiry/);
 assert.match(route, /isVerified: false/);
 assert.match(route, /genericResponse/);
});

test("Google sign-in UI follows configured NextAuth providers", async () => {
 for (const path of ["../../src/app/login/LoginContent.tsx","../../src/app/register/RegisterContent.tsx"]) {
  const page = await read(path);
  assert.match(page, /googleEnabled\s*&&/);
  assert.match(page, /signIn\("google"/);
 }
 for (const path of ["../../src/app/login/page.tsx","../../src/app/register/page.tsx"]) {
  const page = await read(path);
  assert.match(page, /GOOGLE_CLIENT_ID\s*&&\s*process\.env\.GOOGLE_CLIENT_SECRET/);
  assert.match(page, /googleEnabled/);
 }
});

test("email templates do not fall back to a Vercel origin", async () => {
 const template = await read("../../src/lib/emailTemplates.ts");
 assert.doesNotMatch(template, /vercel\.app/i);
 assert.match(template, /verificationEmail/);
});

test("upload handlers enforce multipart request size before formData parsing", async () => {
 const helper = await read("../../src/lib/readLimitedFormData.ts");
 const receipt = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/payments/[paymentId]/receipt/route.ts");
 const images = await read("../../src/app/api/tenants/[tenantSlug]/properties/[propertySlug]/room-images/route.ts");
 assert.match(helper, /content-length/);
 assert.match(helper, /request\.body\.getReader\(\)/);
 assert.match(helper, /total > maxBytes/);
 assert.doesNotMatch(receipt, /request\.formData\(\)/);
 assert.doesNotMatch(images, /request\.formData\(\)/);
 assert.match(receipt, /readLimitedFormData\(request/);
 assert.match(images, /readLimitedFormData\(request/);
 const legacyUpload = await read("../../src/app/api/admin/upload/route.ts");
 const legacyGallery = await read("../../src/app/api/admin/gallery/route.ts");
 for (const source of [legacyUpload, legacyGallery]) {
  assert.match(source, /readLimitedFormData\(/);
  assert.doesNotMatch(source, /req\.formData\(\)/);
  assert.match(source, /RequestBodyTooLargeError/);
 }
});

test("React and React DOM versions and lockfile metadata are aligned", async () => {
 const packageJson = JSON.parse(await read("../../package.json"));
 const lock = JSON.parse(await read("../../package-lock.json"));
 assert.equal(packageJson.dependencies.react, packageJson.dependencies["react-dom"]);
 assert.equal(lock.packages[""].dependencies.react, packageJson.dependencies.react);
 assert.equal(lock.packages["node_modules/react"].version, packageJson.dependencies.react);
 assert.equal(lock.packages["node_modules/react-dom"].version, packageJson.dependencies["react-dom"]);
 assert.equal(lock.packages["node_modules/scheduler"].version, "0.27.0");
 assert.equal(lock.packages["node_modules/react-dom/node_modules/scheduler"].version, "0.28.0");
 assert.equal(packageJson.name, "zain-serenity");
 assert.equal(lock.name, packageJson.name);
});

test("platform owners land in the platform workspace after sign-in", async () => {
 const login = await read("../../src/app/login/LoginContent.tsx");
 assert.match(login, /platformRole === "owner"\) router\.push\("\/platform"\)/);
 assert.doesNotMatch(login, /else if \(role === "admin"\) router\.push\("\/admin"\)/);
});

test("email wrapper has no undefined or hard-coded deployment origin", async () => {
 const template = await read("../../src/lib/emailTemplates.ts");
 assert.doesNotMatch(template, /vercel\.app/i);
 assert.doesNotMatch(template, /baseUrl/);
});

test("platform team UI and API never promote legacy admin role to owner", async () => {
 const page = await read("../../src/app/platform/team/page.tsx");
 const route = await read("../../src/app/api/platform/team/route.ts");
 assert.match(page, /session\?\.user\?\.platformRole==="owner"/);
 assert.doesNotMatch(page, /session\?\.user\?\.role==="admin"/);
 assert.match(route, /platformRole:getPlatformRole\(user\)/);
 assert.doesNotMatch(route, /user\.role==="admin"\?"owner"/);
});

test("platform operations page enforces server-side platform access", async () => {
 const page = await read("../../src/app/platform/operations/page.tsx");
 assert.match(page, /getServerSession\(authOptions\)/);
 assert.match(page, /getPlatformRole\(session\.user\)/);
});

test("platform communication request keys are generated outside render", async () => {
 const page = await read("../../src/app/platform/communications/page.tsx");
 assert.match(page, /function createIdempotencyKey\(\)/);
 assert.match(page, /requestKey\|\|createIdempotencyKey\(\)/);
});

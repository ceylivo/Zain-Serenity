# Security Review and Hardening Register

**Review snapshot:** 2026-12-07  
**Repository / branch:** `ceylivo/Zain-Serenity` / `main`  
**Reviewed commit:** `8ecdfdaab57a72efabfb3a337a435da2444f78bf`  
**Method:** GitHub source inspection of selected authentication, tenant access, booking, rate-limit, audit, Stripe, database, Next.js configuration and CI files. This is a focused source review, not a complete penetration test or proof of production configuration.

## Executive assessment

The codebase has meaningful security foundations: tenant membership and property assignment checks, fail-closed role validation, server-calculated booking flows, shared MongoDB rate-limit buckets, hashed reset/verification tokens, signed test-mode Stripe webhooks, bounded platform audit queries, CSV formula-injection mitigation, and a CI pipeline that includes dependency audit, lint, typecheck, tests, build and Playwright smoke tests.

These controls do **not** establish production security by themselves. The review identified the following items that should be closed or explicitly accepted before real customer traffic.

## Findings

### SEC-01 — Rate-limit identity trusts the first forwarded IP value

**Severity:** High if the public ingress does not sanitize forwarding headers; otherwise an infrastructure-dependent risk.  
**Evidence:** Registration, forgot-password and reset-password handlers read the first value of `x-forwarded-for` directly and use it as the rate-limit identity. The shared limiter hashes the key and atomically increments a MongoDB counter, but hashing does not make an attacker-controlled identity trustworthy. The operations runbook already requires the ingress to strip untrusted inbound forwarding headers and set a canonical client IP.

**Required remediation:**
1. Configure the production ingress/CDN to remove client-supplied forwarding headers and set one canonical trusted client address.
2. Verify this behavior with an external staging request that supplies a forged `X-Forwarded-For` header.
3. Prefer a single trusted-proxy client-IP resolver used by every rate-limited route; do not blindly trust arbitrary forwarded chains.
4. Add tests proving that spoofed headers cannot rotate a caller's rate-limit identity.

**Release gate:** Do not claim IP-based abuse protection is effective until the actual production proxy behavior is verified.

### SEC-02 — New passwords accept only six characters minimum

**Severity:** Medium.  
**Evidence:** Registration and password-reset handlers accept passwords from six characters, subject to bcrypt's 72-byte limit and an uppercase/lowercase/digit composition check. The reset error text says “6–128 characters” while the implementation actually caps UTF-8 input at 72 bytes.

**Required remediation:**
1. Set a stronger minimum for new passwords (recommended baseline: 12 characters), while preserving the 72-byte bcrypt boundary or migrating to a password-hashing scheme with a suitable input strategy.
2. Keep existing accounts able to sign in; apply the stronger rule when users set or change passwords.
3. Make user-facing validation text match the actual byte/character policy.
4. Add tests for ASCII and multibyte UTF-8 boundary cases, minimum length, maximum byte length, and reset/register parity.

**Release gate:** Password policy and UI/API validation must agree.

### SEC-03 — Audit writes are best-effort and can be lost

**Severity:** Medium to High for financial, access-control and destructive operations.  
**Evidence:** `writeAuditLog` catches persistence errors, logs a server-side error and returns normally. This avoids reporting a committed business operation as failed, but it also means a sensitive operation can succeed without a durable audit record.

**Required remediation:**
1. Classify events into mandatory and best-effort audit categories.
2. For mandatory events, persist the audit event in the same MongoDB transaction as the business mutation, or use a transactional outbox with retry and dead-letter handling.
3. Alert on audit persistence failures and expose an operational health signal.
4. Add fault-injection tests proving that critical events cannot silently disappear.
5. Never place credentials, reset tokens, payment secrets, full receipt content or unnecessary guest personal data in audit metadata.

**Release gate:** Do not describe the audit system as complete or tamper-proof until mandatory-event durability, retention, access controls and failure alerts are verified.

### SEC-04 — Content Security Policy and HSTS are not set in the application header configuration

**Severity:** Medium; deployment-dependent because an edge proxy may add them.  
**Evidence:** `next.config.ts` sets `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy`, but the inspected configuration does not set `Content-Security-Policy` or `Strict-Transport-Security`.

**Required remediation:**
1. Define a CSP compatible with the application's Next.js scripts, fonts, analytics (when enabled), Cloudinary and Stripe test checkout flows.
2. Roll CSP out in report-only mode first, review violations, then enforce it.
3. Set HSTS at the HTTPS edge after confirming every production subdomain is HTTPS-ready; include subdomains only when that is operationally true.
4. Add response-header integration checks for production and staging.

**Release gate:** Verify effective response headers at the public edge, not only in source configuration.

### SEC-05 — Database pool settings are configurable but require deployment guardrails

**Severity:** Medium operational resilience risk.  
**Evidence:** `dbConnect` converts `MONGODB_MAX_POOL_SIZE` and `MONGODB_MIN_POOL_SIZE` directly to numbers and passes them to Mongoose. The deployment preflight checks integer shape and min/max ordering, but does not enforce a workload-specific upper ceiling.

**Required remediation:**
1. Define a documented per-instance connection budget based on the database provider's connection ceiling and maximum application instance count.
2. Enforce sensible upper bounds in deployment configuration and alert on pool saturation, wait queues and connection churn.
3. Load-test the actual hosting topology before increasing pool size.
4. Verify that autoscaling cannot multiply per-instance pools beyond the database connection budget.

**Release gate:** Pool settings must be capacity-planned for the real hosting topology.

### SEC-06 — Sensitive action audit coverage is not uniform across inspected routes

**Severity:** Medium; exact impact depends on the event coverage requirements and any separate analytics instrumentation.  
**Evidence:** The inspected booking and payment receipt/verification/refund/cash-collection routes call the audit persistence helper. The inspected property messaging API route does not call that helper or directly write an audit record. Staff invitation handlers use direct `AuditLog` model access rather than the shared helper, so behavior and failure handling can diverge between routes.

**Required remediation:**
1. Define a canonical event catalogue for authentication, membership/invitation lifecycle, permission denials, booking lifecycle, inventory corrections, payment/refund operations, staff actions, guest messaging, notification delivery and platform administration.
2. Map every event to its route/service and classify it as mandatory, security telemetry or product analytics.
3. Route event writes through one typed audit service; remove ad-hoc direct model writes after parity is proven.
4. Add contract tests that fail when a mandatory route mutation lacks an audit event.
5. Keep guest message content and private payment evidence out of event metadata.

**Release gate:** Publish a route-to-event coverage report and test denied as well as successful actions.

## Verified positive controls in the inspected source

- Tenant access resolution checks active tenant, active membership, runtime role validity, property ownership and property assignment before returning access.
- The inspected tenant booking route resolves the public property, validates input, creates bookings through the inventory reservation service, and scopes booking reads by tenant and property.
- The MongoDB rate limiter uses a SHA-256 digest for stored keys, a unique key/window index, atomic increments and a TTL index; it fails through database errors rather than silently switching to per-process memory.
- Password reset tokens are generated with cryptographic randomness, hashed for storage, time-limited and consumed through one conditional database update that increments the session token version. A legacy plaintext-token compatibility path remains in the query and should be removed after a verified migration window.
- The platform audit endpoint requires a platform role, applies a shared rate limit, bounds pagination/date windows, returns a minimal selected field set, marks responses no-store, and mitigates spreadsheet formula injection in CSV cells.
- Stripe webhook handling verifies the signature and timestamp, rejects live-mode events, validates metadata/amount/currency presence and delegates settlement to the payment lifecycle service. Checkout creation has a timeout and validates the returned Stripe Checkout URL.
- The inspected Next.js configuration disables the powered-by header and sets frame, MIME-sniffing, referrer and permissions policy headers.

These are source-level observations, not substitutes for endpoint-by-endpoint authorization tests, infrastructure checks or a penetration test.

## Security test requirements

The QA strategy in [Quality Assurance and Resilience Test Strategy](QUALITY_ASSURANCE_AND_RESILIENCE_TEST_STRATEGY.md) defines the required tenant-isolation, authentication, rate-limit, audit-failure, payment-webhook, concurrency, privacy and abuse tests.

## Production security checklist

- [ ] Verify trusted proxy/IP header behavior at the real ingress.
- [ ] Enforce and test the new-password policy consistently.
- [ ] Make mandatory audit events durable and observable under database failure.
- [ ] Enforce CSP and HSTS at the public edge.
- [ ] Capacity-plan database pools against the maximum instance count.
- [ ] Verify secrets are environment-scoped, rotated and absent from logs and browser bundles.
- [ ] Complete two-tenant and restricted-role negative authorization tests.
- [ ] Verify private receipt access, signed URL expiry and cross-tenant denial.
- [ ] Complete dependency, SAST, secret and container/image scans in the release pipeline.
- [ ] Complete an independent staging penetration test and record findings.
- [ ] Complete backup restore and incident-response exercises.

**Status:** This document records confirmed source observations and remediation requirements. It does not claim the listed findings have been fixed or that production deployment is approved.

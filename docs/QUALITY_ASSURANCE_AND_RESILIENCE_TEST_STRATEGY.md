# Quality Assurance and Resilience Test Strategy

**Review snapshot:** 2026-12-07  
**Repository / branch:** `ceylivo/Zain-Serenity` / `main`  
**Reviewed commit:** `8ecdfdaab57a72efabfb3a337a435da2444f78bf`

## Purpose and honest limits

No finite test suite can prove that a system is “110% tested,” bug-free or incapable of crashing. This strategy defines layered evidence to reduce escaped defects and make failures detectable, recoverable and diagnosable.

The existing CI workflow on the reviewed main commit completed successfully. Its recorded steps include MongoDB replica-set startup, `npm ci`, `npm audit --audit-level=high`, SaaS lint, TypeScript typecheck, Node unit/integration tests, production build and Playwright customer-facing smoke tests. A green run is useful evidence for that exact SHA; it is not proof of production readiness, full feature correctness, load capacity or real-world security.

## Existing local commands

Run from the repository root with the supported Node.js version (CI currently uses Node 22):

```bash
npm ci
npm audit --audit-level=high
npm run lint:saas
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run check:deployment-env
```

MongoDB integration and browser tests require an isolated MongoDB replica set and disposable test data. Never point tests, destructive fixtures or migration rehearsals at production.

## Required test layers

### 1. Static and supply-chain checks

- TypeScript strict typecheck and ESLint on all application and test files.
- Dependency audit with high/critical failure threshold and a reviewed exception process.
- Secret scanning for committed credentials, tokens, private keys and connection strings.
- Static application security analysis for injection, unsafe redirects, path traversal, SSRF, insecure deserialization, unsafe HTML and accidental server-secret exposure.
- License and dependency provenance review for production dependencies.
- Lockfile reproducibility: clean install from the committed lockfile.

### 2. Authentication and account security

- Registration: malformed JSON, invalid email, duplicate email, Unicode name, long input, password policy boundaries and email delivery failure.
- Verification: valid, expired, replayed, malformed and concurrent token consumption.
- Password reset: generic forgot-password response, valid/invalid/expired token, concurrent replay, token version/session invalidation and UTF-8 bcrypt byte boundaries.
- Session: missing, expired, malformed and revoked session; account disablement; role changes; cookie security and CSRF behavior.
- Abuse protection: distributed rate-limit correctness across independent application instances; forged forwarding headers; burst traffic; limiter database outage; TTL cleanup.
- Enumeration: compare status, response body and practical timing for existing/non-existing accounts.

### 3. Tenant isolation and authorization

Create at least two synthetic tenants, each with multiple properties and users with different roles. For every tenant-owned resource and API operation, test:

- Tenant A user cannot read, update, delete, export or infer Tenant B records.
- A property-assigned employee cannot access an unassigned property in the same tenant.
- A booking manager cannot verify payments, approve refunds or manage staff unless explicitly granted.
- A payment verifier cannot change booking inventory or staff permissions.
- Inactive tenant, inactive membership, suspended user and unknown role fail closed.
- Resource IDs copied from another tenant are rejected even when syntactically valid.
- API, server actions, background jobs, webhooks, exports, uploaded objects and generated links apply equivalent scope checks.
- UI hiding is never treated as authorization.

Use a table-driven permission matrix and mutation tests that deliberately remove or invert tenant/property predicates. Any surviving mutation in a critical authorization path is a release blocker.

### 4. Booking, inventory and promotions

- Date-only parsing, timezone boundaries, daylight-saving transitions and invalid date ranges.
- Availability for every night, checkout-day semantics, room capacity and guest limits.
- Concurrent requests for the final available room; assert no oversell.
- Duplicate submission, retries, idempotency-key reuse and client disconnect after commit.
- Booking cancellation racing with payment submission, check-in and inventory correction.
- Inventory block create, partial release, repeated release, invalid counters and reason/actor attribution.
- Promotion expiry, timezone, usage caps, per-guest limits, stacking rules, rounding, currency precision and concurrent final coupon redemption.
- Walk-in, phone, offline-channel and direct web bookings must preserve source and actor attribution.

### 5. Payments, refunds and financial integrity

- Server-calculated price; tampered client amount, currency, property, booking and payment identifiers.
- Decimal precision for PKR, USD, JPY, KWD and every supported currency's minor-unit rules.
- Receipt upload type/size/content validation, private storage, authorization, expiry and cross-tenant access denial.
- Duplicate payment attempts, idempotency races and one-active-attempt invariants.
- Staff verify/reject, cash collection, cancellation and payment state-machine transition matrix.
- Stripe test webhook valid signature, invalid signature, stale timestamp, replay, duplicate event, wrong mode, wrong amount, wrong currency, wrong metadata and transient settlement failure.
- Refund reservation, partial/full refund, concurrent refund attempts, external settlement reference, reconciliation and inventory release semantics.
- Assert booking state and payment state remain independent and no unverified transfer is shown as collected.

Use property-based tests for money arithmetic and state-machine transitions, plus deterministic race tests with barriers rather than timing-only sleeps.

### 6. Messaging, notifications and guest data

- Guest can access only conversations linked to their own booking/property.
- Staff can access only assigned property conversations.
- Message length, malformed payloads, HTML/script injection and rate-limit boundaries.
- Read receipts update only the correct side and never expose the other party's private state.
- Notification deduplication, recipient isolation, unread count correctness, mark-read races and notification links that re-check authorization.
- Analytics and audit metadata never include message text, receipt content, passwords, tokens or unnecessary guest personal data.
- Retention, deletion and export behavior must be tested against documented privacy obligations.

### 7. Audit, observability and incident handling

- Every security-sensitive action records actor, tenant/property, action, resource, outcome and request correlation where applicable.
- Denied actions and suspicious patterns are observable without logging secrets or raw sensitive payloads.
- Inject audit-store failure during mandatory financial/access mutations; verify durable retry/outbox behavior and alerting.
- Verify audit export bounds, CSV formula injection, no-store headers, access control and export-of-export audit event.
- Confirm operators can trace a request across API, database and external provider without exposing private guest data.
- Verify logs remain useful when external monitoring/email providers are unavailable.

### 8. API contract and fault-injection tests

For every route, cover:
- Valid request and response schema.
- Missing/invalid authentication.
- Wrong role, tenant, property and resource ownership.
- Invalid JSON, wrong types, unknown fields, oversized input and boundary values.
- Database timeout, transaction abort, duplicate key, unavailable primary and connection-pool exhaustion.
- External email, image, analytics and payment provider timeout, malformed response and rate limiting.
- Safe error codes and messages with no stack trace, credentials or internal database details.
- Retry safety and idempotency for mutations.

### 9. Frontend, accessibility and visual regression

Run browser coverage on desktop, tablet and mobile viewports for all three audiences:

1. Travellers/guests: discovery, property details, booking, payment guidance, bookings, wishlist, messages, reviews and help.
2. Property teams: onboarding, staff permissions, bookings, room assignment, inventory, housekeeping, maintenance, payments, refunds, reconciliation and reports.
3. Platform operators: tenant lifecycle, support/operations, audit search, access review and incident workflows.

Verify:
- No horizontal overflow, clipped dialogs, inaccessible menus or broken responsive tables.
- Keyboard-only operation, visible focus, semantic headings, labels, error announcements and accessible names.
- WCAG contrast, reduced motion, zoom to 200%, screen-reader labels and touch target sizing.
- Light/dark theme contrast and no unintended legacy green/teal surfaces.
- English and Urdu copy, document direction, mixed RTL/LTR content, numbers, dates, forms, tables and navigation.
- Loading, empty, success, validation, permission-denied, offline, timeout and retry states.
- Screenshot baselines at fixed viewport, font and browser versions; review visual diffs rather than blindly updating snapshots.

### 10. Performance, load and resilience

Do not invent a capacity target. Establish one from the expected property count, peak concurrent guests, staff concurrency, booking burst rate, hosting limits and database tier.

Then test:
- Load ramp, sustained load, burst/spike, soak and recovery after traffic drops.
- Search/list endpoints with worst-case filters, pagination and realistic data volume.
- Booking contention for a single remaining room and high-demand inventory.
- Database pool saturation, slow queries, index regressions, transaction conflicts and replica-set failover.
- External provider latency and outage; ensure bounded timeouts, retry budgets, circuit breaking where appropriate and no unbounded retry storms.
- Memory/CPU growth, event-loop delay, request latency percentiles, error rate and saturation.
- Graceful degradation for non-critical analytics/notifications without corrupting booking/payment workflows.
- Restart/redeploy during traffic and idempotent recovery after interrupted requests.

Track p50/p95/p99 latency, throughput, error rate, database pool wait time, transaction abort rate and resource saturation. Define SLOs and alert thresholds before claiming “high load ready.”

### 11. Backup, restore and disaster recovery

- Automated encrypted backup and retention policy.
- Restore into an isolated environment, not over production.
- Verify indexes, tenant ownership, booking/inventory consistency and financial reconciliation after restore.
- Measure actual RPO and RTO.
- Rehearse application rollback and schema compatibility.
- Exercise lost email/provider credentials, database outage, compromised staff account and suspicious payment activity.

## Release acceptance evidence

A release candidate is accepted only when all applicable items are attached to the exact immutable commit SHA:

- CI and dependency audit green.
- Security and tenant-isolation test results.
- Unit, integration, concurrency and browser E2E results.
- Accessibility and responsive/RTL review evidence.
- Performance/load report with workload assumptions and SLO results.
- Production response-header and trusted-proxy verification.
- Backup restore and rollback evidence.
- Staging workflow sign-off from traveller, property team and platform operator perspectives.
- Known limitations, rollback owner and explicit release approval.

## Known current review follow-ups

The focused source review recorded in [Security Review and Hardening Register](SECURITY_REVIEW_AND_HARDENING.md) identifies the current password minimum, trusted-proxy dependency for IP rate limiting, best-effort audit persistence, CSP/HSTS response-header gap in the inspected app config, and database-pool capacity guardrails. These require code or infrastructure remediation and verification; this strategy does not mark them complete.

**Status:** Test strategy added. It is a specification for stronger evidence, not a claim that every test above already exists or has passed.

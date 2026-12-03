# SaaS Operations and Recovery Runbook

This runbook is a deployment checklist for the SaaS foundation. It does not assert that production infrastructure, backups, payment-provider webhooks, or disaster-recovery drills are already configured. Record evidence for each gate before enabling customer traffic.

## 1. Release gates

Before deploying a release:

1. Run `npm run check:deployment-env` in the production deployment environment and resolve every reported configuration error.
2. Confirm the exact commit SHA and review its diff.
3. Require the CI workflow to pass on that exact SHA: npm audit --audit-level=high, npm run lint:saas, npm run typecheck, npm test, and npm run build.
4. Confirm MongoDB runs as a replica set or sharded cluster. Booking, cancellation, room assignment, payment, refund, and inventory correction flows rely on transactions.
5. Confirm the deployment environment has the required secrets and valid URLs; never copy CI-only secrets into production.
6. Verify tenant/property access with at least two separate tenants and a restricted property-level membership.
7. Verify a customer booking from availability through cancellation, and an operations booking through assignment, check-in, check-out, and turnover housekeeping.
8. Verify payment collection and refund procedures against the configured provider or manual payment workflow. Do not treat a database status transition as proof that an external bank/provider transfer occurred.
9. Complete browser-based customer booking E2E tests and review public/workspace interfaces at mobile breakpoints. Record keyboard navigation, focus visibility, form labels/errors, contrast, reduced-motion behavior, and Urdu RTL results; static architecture tests are not substitutes.
10. Obtain an explicit release approval and a rollback owner.

## 2. Environment configuration

Required application configuration is documented in .env.example. Validate values in the deployment secret manager:

- MONGODB_URI: production MongoDB connection string; use TLS and least-privilege database credentials.
- NEXTAUTH_SECRET: high-entropy secret unique to the environment.
- NEXT_PUBLIC_GA_ID: optional GA4 measurement ID; analytics scripts remain disabled when it is unset.
- NEXTAUTH_URL and NEXT_PUBLIC_BASE_URL: canonical HTTPS origins for the environment.
- EMAIL_USER and EMAIL_PASS: dedicated mail credentials; rotate after suspected exposure.
- GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET: only when Google OAuth is enabled.
- CLOUDINARY_*: only when image upload integration is enabled.
- MONGODB_MAX_POOL_SIZE and MONGODB_MIN_POOL_SIZE: tune against deployment concurrency and MongoDB connection limits.

Do not commit .env files, real credentials, production database dumps, or customer data. The environment preflight validates required secrets and HTTPS origins; it does not prove that credentials work or that external services are reachable. Keep staging and production credentials separate.

## 3. Database and transaction requirements

- Use a replica set or sharded cluster; a standalone MongoDB server is not sufficient for transactional workflows.
- Monitor connection pool saturation, transaction aborts, write conflicts, primary elections, replication lag, disk pressure, and slow queries.
- Ensure indexes are created and verified before traffic is routed. In particular, preserve the unique inventory-day key, tenant/property membership keys, and payment/refund idempotency constraints.
- Inventory reservations atomically decrement available capacity only when the sum of available, reserved and blocked counters does not exceed total capacity. Missing rows, negative/non-integer counters, and over-capacity rows are rejected as inconsistent rather than sold through.
- Do not manually edit availableRooms, reservedRooms, or blockedRooms in production. Use the inventory correction workflow with its review/approval and audit trail.
- Before any schema/index migration, take a verified backup and test the migration against a recent staging restore.
- Avoid deleting legacy booking records or changing financial precision in place without an approved migration and reconciliation plan.

## 4. Backup and restore readiness

For local browser tests, install the pinned CI runner with `npm install --no-save --package-lock=false @playwright/test@1.65.1`, then install Chromium with `npx playwright install chromium` before running `npm run test:e2e`.

The deployment owner must confirm the selected MongoDB provider's backup schedule, retention, encryption, access controls, and point-in-time recovery capability. These are infrastructure requirements, not capabilities inferred from this repository.

For every release that changes booking or financial persistence:

1. Record the latest successful backup timestamp and retention window.
2. Restore a backup into an isolated, access-restricted environment.
3. Verify database consistency and required indexes.
4. Run read-only reconciliation checks for booking/inventory counts, payment totals, completed refunds, and tenant ownership.
5. Exercise a sample booking create/cancel and payment/refund lifecycle using test accounts only.
6. Record restore duration, data-loss window, operator, and outcome.

Never test restore procedures against the production database. Never copy production personal or payment data into a broadly accessible test environment.

## 5. Incident response

### Inventory mismatch or oversell report

1. Stop inventory corrections and avoid manual counter edits.
2. Capture the affected tenant, property, room type, date range, booking IDs, and audit events.
3. Compare active bookings against inventory-day reserved and blocked counters.
4. Use the reconciliation workflow to create a reviewed correction; require the designated approver.
5. Confirm the correction and audit log before reopening inventory sales.

### Payment or refund discrepancy

1. Do not mark an external payment as collected or refunded solely to make the UI balance.
2. Preserve provider/bank references and the internal payment/refund IDs.
3. Reconcile captured amounts, reserved refund amounts, completed refunds, and booking payment status.
4. Escalate uncertain transfers to the finance owner; use the refund lifecycle with independent review.
5. Record the external transaction reference before recording a completed refund.

### Authentication or tenant-isolation incident

1. Disable the affected account or membership using the approved access process.
2. Rotate compromised secrets and invalidate sessions where appropriate.
3. Preserve audit and application logs with restricted access.
4. Identify affected tenant/property scopes and review access events.
5. Do not disclose another tenant's data while investigating.

## 6. Rate limiting and edge protection

Authentication registration, password-reset, and forgot-password endpoints now use an atomic MongoDB-backed fixed-window counter. Counters are shared across application instances, keys are SHA-256 hashed before storage, and expired buckets are removed by a MongoDB TTL index. The limiter fails closed when the shared database cannot enforce the limit.

The limiter currently derives its client identity from `x-forwarded-for`. In production, configure the ingress/reverse proxy to strip untrusted inbound forwarding headers and set a canonical client IP. Never allow a public client to choose the identity used for rate-limit keys. Contact, registration, password-reset and forgot-password endpoints share the database-backed fixed-window mechanism but use independent action prefixes. Monitor database latency, TTL index health, and rate-limit storage failures.

## 7. Monitoring and alerting

At minimum, alert on:

- CI failures and deployment rollback events.
- MongoDB unavailability, replica-set elections, replication lag, pool saturation, and transaction failures.
- Repeated inventory reservation/cancellation conflicts and reconciliation cases.
- Payment verification backlog, failed provider callbacks, refund failures, and aged pending payments.
- Authentication abuse, password reset spikes, and repeated authorization denials.
- Email delivery failures and upload-provider errors.

Logs should carry request IDs and tenant/property context where appropriate, but must not include passwords, reset tokens, session tokens, payment credentials, or unnecessary guest personal information.

## 8. Rollback procedure

1. Stop the rollout and record the deployed SHA, timestamp, and observed errors.
2. Roll back the application artifact to the last known-good SHA using the deployment platform's approved process.
3. Do not automatically roll back database migrations or restore an old backup as an application rollback.
4. If a schema change is involved, follow its separately reviewed forward-fix or restore plan.
5. Verify authentication, tenant isolation, booking reads, inventory availability, payment records, and audit logging after rollback.
6. Record the incident, customer impact, data reconciliation, and follow-up actions.

## 9. Required operational evidence

Keep these records outside the repository in the organization's approved operations system:

- Production architecture and service ownership.
- Secret inventory and rotation dates (never secret values).
- Backup policy and latest successful restore-drill evidence.
- Database/index migration history.
- Release approvals and deployed commit SHAs.
- Incident reports and reconciliation approvals.
- Payment-provider settlement and refund evidence.

## Public customer journey

The public SaaS discovery and booking surfaces are served by the application:

- `/properties` lists active properties belonging to active tenants. Search is bounded and paginated.
- `/properties/{tenantSlug}/{propertySlug}` displays an active property's public details, active room types, and active rate plans.
- `/book/{tenantSlug}/{propertySlug}` loads public room/rate/payment options, checks selected dates through the public availability endpoint, and submits reservations through the authenticated transactional booking service.
- `/my-bookings` shows the authenticated customer's own reservations and payment history.

Public discovery is not a substitute for publication review: only active tenants, active properties, active room types, and active rate plans should be made visible. Configure accurate property addresses, timezone, currency, room imagery, occupancy, inventory, and rate rules before advertising a listing.

### Customer release verification

Before opening customer traffic, verify on the deployed environment:

1. A published property appears in `/properties` and inactive/suspended tenant data does not.
2. Property details show only that property's active rooms and rates.
3. Availability is correct across check-in/check-out boundaries, blocked inventory, existing bookings, and timezone changes.
4. Two concurrent customer attempts cannot oversell the final available unit.
5. An unauthenticated customer is sent through login and returned to the intended property booking journey.
6. Payment settings expose only the configured customer payment instructions; no provider charge is implied for manual bank/mobile-wallet methods.
7. Booking creation, cancellation, receipt submission, verification, and customer history are verified in a staging environment with test accounts.
8. Keyboard navigation, screen-reader announcements, small-screen layouts, and Urdu RTL are manually reviewed before release.

The directory and booking interfaces are code-complete as application surfaces only after the CI checks pass; real production usability also depends on correctly configured property content and staging verification.


## Owner onboarding and property launch

The owner-facing first-run flow is available at /workspace/setup. It creates an organization through POST /api/tenants, then creates its first property through the tenant-scoped property API. The page deliberately does not create demo room inventory or rates; the owner must configure real room types, rate plans, and physical rooms in the inventory workspace before the property can accept bookings.

See OWNER_GO_LIVE_CHECKLIST.md for owner actions, required environment values, payment setup boundaries, and release approval checklist. The Urdu locale is stored as a preference, but full translated UI and RTL validation remain a release gap.

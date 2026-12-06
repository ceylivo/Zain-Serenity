# Zain Serenity — Hospitality Operations Platform

Zain Serenity is a multi-property hospitality management platform evolving from a single-property guesthouse website into a tenant-aware SaaS product. It brings property setup, reservations, room inventory, payment operations, housekeeping, maintenance and reconciliation into one workspace.

> **Release status:** The SaaS foundation and core application flows are implemented in the development branch. A passing CI run is necessary but not sufficient for production release. Real provider credentials, staging verification, backup/restore evidence, monitoring, accessibility review and explicit release approval are still required.

## Product capabilities

### Public guest experience

- Public property directory with bounded search and pagination.
- Public property details, active room types, images, published rates and a traveller-first search for destination, stay dates and guest count.
- English/Urdu guest experience across discovery, property details, booking, payment guidance, booking history, saved stays, help, messaging, reviews and in-app notifications, with cookie-persisted RTL support.
- Date-specific availability backed by tenant/property-scoped inventory and booking data.
- Authenticated customer booking and personal booking history. Search dates and guest counts are carried into the property booking flow, where live inventory is checked.
- Server-side pricing; the browser does not submit the booking total as authoritative.
- Manual payment instructions for bank transfer, Easypaisa, JazzCash and cash on arrival, subject to each property's configuration.

### Property workspace

- Tenant and property context with property-local timezone.
- Booking management for direct and offline reservations (walk-in, phone, WhatsApp and other booking platforms), including guest contact snapshots and booking-source tracking; room timeline and inventory management.
- Inventory blocks, reconciliation and reviewed corrections.
- Housekeeping tasks and maintenance work orders.
- Payment receipt verification, cash collection, reconciliation and refunds.
- Per-property payment settings and operational dashboard.
- First-run owner setup at /workspace/setup.

#### Public trust and owner pricing

- Public privacy policy and terms of service.
- Core owner workspace currently has no subscription fee; external providers may still charge their own fees.
- Footer credits the product creator and Ceylivo Studio.

See [Promotions and coupon codes](docs/PROMOTIONS.md) for campaign rules, API permissions and redemption semantics. See [In-app notifications](docs/NOTIFICATIONS.md) for inbox behavior and event-delivery boundaries. See [Message and payment notifications](docs/MESSAGE_PAYMENT_NOTIFICATIONS.md) for message/payment alert behavior and delivery boundaries. See [Message read receipts](docs/MESSAGE_READ_RECEIPTS.md) for per-side read markers and unread inbox behavior. See [Localization](docs/LOCALIZATION.md) for the current English/Urdu scope and remaining translation work.

## Platform foundation

- Tenant membership roles and property-scoped authorization.
- Tenant-aware persistence and audit events.
- Transactional booking/inventory/payment lifecycle services.
- Idempotency and database constraints for sensitive operations.
- Password reset and email-verification token hardening.
- MongoDB-backed rate limiting for sensitive authentication/contact endpoints.
- Financial precision helpers and reconciliation tooling.

## Technology

- Next.js App Router and React 19
- TypeScript
- MongoDB and Mongoose
- NextAuth
- Tailwind CSS
- Node.js 22 in CI
- GitHub Actions, Node test runner and Playwright browser tests

## Local validation before main promotion

Follow [Local validation and main release workflow](docs/LOCAL_VALIDATION_AND_MAIN_RELEASE.md) to advance your local `main` to the reviewed candidate, run all checks locally, and push remote `main` only after your approval. Remote `main` is not changed by this workflow.

## Local development

### Prerequisites

- Node.js 22 (match CI)
- npm
- MongoDB replica set for transactional integration tests and full browser E2E
- Email credentials for testing verification/reset email flows
- Optional Google OAuth and Cloudinary credentials when testing those integrations

### Install

```bash
git clone https://github.com/ceylivo/Zain-Serenity.git
cd Zain-Serenity
npm ci
cp .env.example .env.local
```

Fill in the local environment values. Never use production secrets or production guest data in a local environment.

Minimum local application variables:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/zain_serenity?replicaSet=rs0
NEXTAUTH_SECRET=replace-with-a-random-secret-at-least-32-bytes
NEXTAUTH_URL=http://localhost:3000
NEXT_PUBLIC_BASE_URL=http://localhost:3000
EMAIL_USER=
EMAIL_PASS=
```

Optional variables are documented in .env.example. Google OAuth and Cloudinary credentials should be supplied as complete credential pairs/groups only when those integrations are enabled. Stripe test Checkout and signed webhook handling are implemented. Set the test publishable key, secret key and webhook signing secret in encrypted environment settings; Stripe remains disabled until all three are valid and explicitly enabled.

### Start the application

```bash
npm run dev
```

Open http://localhost:3000.

### Validate the code

```bash
npm run lint:saas
npm run typecheck
npm test
npm run build
```

The aggregate validation command is:

```bash
npm run validate:saas
```

It runs the dependency audit, SaaS lint, TypeScript check, Node tests and production build. MongoDB integration tests require a replica-set connection; CI sets CI=true and treats missing MongoDB configuration as a failure.

### Browser E2E

Build the application first, then install the browser test runner and Chromium:

```bash
npm run build
npm install --no-save --package-lock=false @playwright/test@1.65.1
npx playwright install chromium
npm run test:e2e
```

Playwright global setup creates an isolated published tenant/property/room/rate-plan fixture in the configured test database and removes it after the run. Use a disposable test database only. Do not point browser tests at production.

## Owner first-run setup

1. Register and verify the first owner account.
2. Sign in and open /workspace/setup.
3. Create the organization and first property, including the correct country code and IANA timezone.
4. Open /workspace/inventory and create real room types, rate plans and physical rooms.
5. Open /workspace/payment-settings and configure only the payment methods the property can accept.
6. Verify the public property directory, property detail and booking journey in staging before advertising the property.

See [Owner setup and launch checklist](docs/OWNER_GO_LIVE_CHECKLIST.md) for the owner actions and release gates.

## Key routes

| Area | Route |
|---|---|
| Public property directory | /properties |
| Public property detail | /properties/{tenantSlug}/{propertySlug} |
| Guest booking | /book/{tenantSlug}/{propertySlug} |
| Customer bookings | /my-bookings |
| Workspace overview | /workspace |
| Owner onboarding | /workspace/setup |
| Bookings | /workspace/bookings |
| Room timeline | /workspace/room-timeline |
| Inventory | /workspace/inventory |
| Housekeeping | /workspace/housekeeping |
| Maintenance | /workspace/maintenance |
| Payments | /workspace/payments |
| Reconciliation | /workspace/reconciliation |
| Refunds | /workspace/refunds |
| Payment settings | /workspace/payment-settings |
| Team and access | /workspace/staff |

API handlers are organized under src/app/api. Tenant-scoped operations are rooted at /api/tenants/{tenantSlug}/properties/{propertySlug}; public discovery and availability APIs are separate.

## Source visibility and license

This repository uses a proprietary source-visible license. The source may be viewed for inspection and evaluation only. Use, execution, modification, copying, redistribution and commercial exploitation are not permitted without separate written permission. See [LICENSE](LICENSE). Third-party dependencies and assets remain under their own licenses.

## Payment and release boundaries

- Manual bank transfer, Easypaisa, JazzCash and cash-on-arrival flows are not automatic external settlement integrations.
- Cash is only considered collected after authorized staff records the collection.
- Stripe Checkout is test-mode only. It uses a server-calculated booking amount, card-only hosted Checkout, signed webhook verification, metadata/amount/currency checks and transactional settlement. A `whsec_...` signing secret is required before enabling it. Stripe refunds must currently be issued in the Stripe Dashboard and reconciled manually in the workspace; automated refund API/webhook sync and live card payments are not supported by this release.
- SaaS subscription billing is not part of the currently verified scope.
- Full Urdu translation and RTL visual QA are not complete. The locale preference can be stored, but it must not be represented as a fully localized interface.
- Owner-facing staff invitations support seven-day expiring hashed tokens, email delivery, verified-email acceptance, property scoping and transactional membership creation. Email provider credentials must be configured.
- Production backups, restore drills, monitoring, provider credentials, DNS/hosting configuration and deployment are external operational gates.

## Understand the product

Read the [Product guide and route catalogue](docs/PRODUCT_GUIDE.md) for the platform purpose, target audiences, end-to-end workflows, page inventory and current scope/limitations.

## Operational documentation

- [SaaS operations and recovery runbook](docs/SAAS_OPERATIONS_RUNBOOK.md)
- [Owner setup and launch checklist](docs/OWNER_GO_LIVE_CHECKLIST.md)
- [SaaS domain model](docs/architecture/SAAS_DOMAIN_MODEL.md)
- [Security boundaries](docs/architecture/SECURITY_BOUNDARIES.md)
- [Security review and hardening register](docs/SECURITY_REVIEW_AND_HARDENING.md)
- [Quality assurance and resilience test strategy](docs/QUALITY_ASSURANCE_AND_RESILIENCE_TEST_STRATEGY.md)
- [Payments architecture](docs/architecture/PAYMENTS.md)
- [Money and currency handling](docs/architecture/MONEY_AND_CURRENCY.md)
- [Financial field inventory](docs/finance/FINANCIAL_FIELD_INVENTORY.md)
- [Transformation plan](docs/TRANSFORMATION_PLAN.md)

## Deployment

Before a production release:

1. Configure environment variables in the hosting provider's secret manager.
2. Run npm run check:deployment-env in the target environment.
3. Require CI to pass on the exact release SHA.
4. Verify database transactions, email, OAuth (if enabled), image uploads (if enabled) and public HTTPS origins in staging.
5. Complete tenant-isolation, booking, inventory, payment and refund smoke tests.
6. Verify backup/restore and rollback procedures.
7. Obtain explicit release approval.

The deployment preflight validates configuration shape and presence only. It cannot verify credentials, external service connectivity, database backups or production behavior.

## Development branch

Active SaaS work is maintained in:

- Repository: ceylivo/Zain-Serenity
- Branch: feat/hospitality-saas-foundation

Do not deploy this branch or merge it into the production branch without the release approval and operational evidence above.

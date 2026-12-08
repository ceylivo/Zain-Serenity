# Roadmap implementation status

This register distinguishes implemented code from work that still requires implementation or runtime evidence. A feature is not production-complete merely because a route or screen exists.

## Implemented in this delivery branch

### Platform feature rollout manager
- Persistent MongoDB feature-flag model with unique keys and bounded fields.
- Owner-only, rate-limited management API.
- New flags default to disabled and 0% rollout.
- Deterministic tenant rollout cohorts and explicit tenant allowlists.
- Audit records for flag creation and updates.
- Platform-owner management screen and navigation.
- Architecture tests for authorization, bounded input and rollout semantics.

### Stay Companion guest service desk
- Booking-owner-only request creation and retrieval.
- Active reservation status checks and per-account request throttling.
- Tenant/property-bound request records and indexed inbox queries.
- In-app notifications to active property-scoped owner/manager/booking/reception staff.
- Tenant-scoped staff inbox and permission-checked status transitions.
- Closed requests cannot be reopened; optimistic concurrency prevents stale updates.
- Audit trail for staff status changes.
- Stay Passport integration and workspace inbox UI.
- English/Urdu labels and request-form language support.
- Architecture tests for ownership, tenant boundaries and concurrency.

### Visual system
- Preserved the existing purple-indigo brand variables.
- Removed the global CSS override that remapped green/emerald success states to indigo.
- Kept reduced-motion handling and semantic success/error colours.

### Property command centre, finance ledger and shift handover (PR #43)
- Owner/manager command centre with property-scoped operational exception signals and rule-based recommendations.
- Append-only financial entries with idempotency, currency validation and audit records.
- Separate booking values, payment states and manual expenses; no implicit currency conversion.
- Shift handover records with bounded outstanding items and optimistic acknowledge/close transitions.
- English/Urdu command-centre navigation.
- Full lint, typecheck, MongoDB tests, Next build, browser smoke tests and Cloudflare Worker build passed on the merged PR head.

### Guest CRM and financial close (this delivery branch)
- Guest CRM aggregates 24 months of property-scoped booking activity, currency-separated booking value, message conversations and verified-review activity.
- Owner/manager-only guest labels and bounded staff-only internal notes with audit records.
- Property-timezone daily cashier close using currency minor units; includes recorded cash movements and succeeded cash-on-arrival payments.
- Formula-safe, bounded finance CSV export and currency precision validation.
- Dedicated English/Urdu finance and guest CRM workspace pages.

### Printable booking statement, revenue scenario planner and incident register (this delivery branch)
- Booking-owner-only printable reservation statement with booking charges, succeeded payments, completed refunds and outstanding balance, with native print/save-to-PDF.
- Explicit tax-invoice disclaimer until property tax registration and statutory invoice fields are configured.
- Read-only rolling 30-day scenario simulation using active room inventory, observed ADR and bounded occupancy/rate assumptions, with currency-separated output and no live pricing mutation.
- Deterministic daily operations checklist generated from current exception signals.
- Manual platform incident register with severity, service, status and bounded timeline; platform owner can mutate, maintainer can read.

## Still required from the source roadmap

The following work is not represented as complete by this delivery:

- Property-directory minimum rating filters, best-fit/rating/review sorting, heuristic stay-fit score, nearby-date suggestions (±2 days) and side-by-side comparison of up to four properties are implemented in this branch; shareable collections, saved searches and richer budget/amenity filters remain outstanding.
- Full pricing breakdown, rate-plan policy display and property conversion redesign.
- Booking change requests, group booking parent/child lifecycle, quotes, vouchers, signed QR validation and offline-safe passport remain outstanding; printable reservation statements are implemented in PR #45.
- Complete property guide, local guide, arrival/checkout timeline, offline-safe passport and verified review reminders.
- Owner cockpit expansion, room-lane reservation calendar, advanced rate calendar and bulk operations.
- Housekeeping auto-assignment, workload balancing, inspection approvals and delayed-room alerts.
- Maintenance categories, before/after media, cost records, repeat-issue tracking and resolution approvals.
- Statutory/tax-compliant invoice configuration, payment receipt exports, financial period filters, advanced financial statements and accounting integrations. Printable reservation statements are implemented in this branch. Cashbook, cashier close, expense records and bounded CSV ledger export are implemented in this branch.
- Guest CRM booking/conversation/review history, labels and staff notes are implemented in this branch; guest-controlled consent and preference management remain outstanding.
- Conversation assignment, internal notes, templates, closure and response-time reporting.
- Basic shift handover records are implemented in PR #43; handover task completion UI, daily checklists and manual attendance/shift notes remain outstanding.
- Initial deterministic Revenue Coach and Profit Leakage Radar are implemented in PR #43; the daily operations exception checklist and 30-day revenue scenario planner are implemented in PR #45. Persistent task assignment/completion and demand-elasticity-aware forecasting remain outstanding.
- Platform incident register is implemented in PR #45; tenant onboarding/moderation, trust/disputes, support access grants, usage guard, data export/deletion and release status centre remain outstanding.
- Full typography/font asset work, page-by-page guest/owner/platform redesign, animation system and accessibility audit.
- Full Urdu translation/RTL verification across every route.
- Database/index review, asset optimization, cache policy audit, full guest/owner/staff/platform E2E and load testing.
- Real Cloudflare Workerd verification of MongoDB/Mongoose transactions, SMTP, Cloudinary, session/auth and operational recovery.

## Explicit exclusions from the roadmap

Do not implement or enable without a separate product/budget decision:
- Automatic OTA/channel-manager synchronization.
- Paid AI, WhatsApp Business API, paid SMS or paid maps/geocoding.
- Live Stripe/payment processor charging.
- SaaS subscription billing or platform commission collection.
- Paid analytics/marketing services.

## Release gates

- Run lint, typecheck, unit/architecture tests, MongoDB integration tests and both Next.js and Cloudflare builds on the exact merged SHA.
- Exercise all personas with disposable tenant fixtures.
- Verify Workerd integrations and Cloudflare limits in a staging account.
- Complete backup/restore, custom-domain, security, accessibility, performance and rollback evidence.
- Obtain explicit production release approval.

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

## Still required from the source roadmap

The following work is not represented as complete by this delivery:

- Advanced traveller filters, sorting, flexible-date finder, 2–4 property comparison and shareable collections.
- Full pricing breakdown, rate-plan policy display and property conversion redesign.
- Booking change requests, group booking parent/child lifecycle, quotes, vouchers, signed QR validation and printable invoices.
- Complete property guide, local guide, arrival/checkout timeline, offline-safe passport and verified review reminders.
- Owner cockpit expansion, room-lane reservation calendar, advanced rate calendar and bulk operations.
- Housekeeping auto-assignment, workload balancing, inspection approvals and delayed-room alerts.
- Maintenance categories, before/after media, cost records, repeat-issue tracking and resolution approvals.
- Cashbook, cashier close, expense records, invoice/CSV exports and expanded financial ledger.
- Guest CRM and consent-governed preferences.
- Conversation assignment, internal notes, templates, closure and response-time reporting.
- Shift handover, daily checklists and manual attendance/shift notes.
- Revenue Coach, Profit Leakage Radar, deterministic daily operations copilot and revenue scenario planner.
- Platform tenant onboarding/moderation, trust/disputes, support access grants, usage guard, incident management, data export/deletion and release status centre.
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

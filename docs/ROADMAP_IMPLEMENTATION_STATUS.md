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

### Traveller discovery comparison (PR #46)
- Public property directory filters exact published room amenities before pagination.
- Directory exposes bounded room amenity and capacity summaries and explainable guest-count/amenity match reasons.
- Guests can compare 2–4 visible properties across native-currency nightly rates, verified review summaries, room capacity, published amenities and date availability.
- Verified-rating filters, current-page best-fit/rating/review sorting and ±1/±2-day availability suggestions are included. Stay-fit is a disclosed heuristic; flexible dates are suggestions only and are rechecked after selection.
- Cross-currency price conversion or ranking is intentionally not performed.

### Property guide and local stay information (PR #48)
- Owner/property-manager-only property guide editor with bounded Wi-Fi credentials, arrival instructions, house rules, checkout steps, emergency contact, facility hours and owner-curated local recommendations.
- Guide is served only to the authenticated booking owner when the reservation is confirmed or checked in; cancelled, pending and unrelated bookings cannot read it.
- Tenant/property-scoped persistence, private no-store responses and audit logging on guide changes.
- English and Urdu editor labels; guest passport displays the configured guide in the booking locale.

### Group reservation management (PR #49)
- Create a parent group record from 2–20 existing property bookings for the same guest, exact stay dates and currency.
- Enforce tenant/property scope, eligible booking statuses and ungrouped-only selection.
- Atomically create the group, assign the shared group reference to every child booking and write the audit event in one MongoDB transaction.
- Aggregate group totals with currency minor-unit arithmetic; no cross-currency summing or inventory mutation.
- Workspace selection persists across booking pages and displays the group reference on each child booking.

### Guest booking change and cancellation requests (this delivery)
- Booking owners can submit structured date, guest-count, room-preference and cancellation requests from Stay Companion; cancellation from My Bookings now submits a request instead of directly mutating booking/inventory state.
- Requests are tenant/property scoped, rate-limited and validated, then shown in the existing property staff guest-service desk.
- Staff can update request status and add a response note that the guest sees in Stay Companion.
- Requests do not silently alter dates, rates, room allocation, payments or inventory. Staff must verify availability, reprice and use the existing authorized booking lifecycle before making a change.

### Downloadable offline Stay Passport (this delivery)
- Confirmed booking owners can explicitly download a standalone HTML passport that works without a network connection once saved to their device.
- Export includes only essential booking reference, confirmed property address, room type, stay dates/times, timezone and guest counts.
- Private Wi-Fi credentials, property-guide secrets, payment records and account contact data are deliberately excluded from the offline file.
- The export is owner-scoped, available only for confirmed/checked-in/checked-out bookings, HTML-escaped, attachment-only, private/no-store and protected by a restrictive content security policy.

## Still required from the source roadmap

The following work is not represented as complete by this delivery:

- Advanced price/accommodation-type filters, global (cross-page) sorting, cheapest-total-stay flexible-date ranking and shareable collections remain outstanding. Exact published amenity filters, verified-rating filters, current-page sort modes, nearby-date availability suggestions and 2–4 property comparison are implemented in PR #46.
- Full pricing breakdown, rate-plan policy display and property conversion redesign.
- Staff-mediated booking change/cancellation requests are implemented; automated transactional date/occupancy/room changes with re-pricing, group guest checkout/payment/child lifecycle, quotes, vouchers and signed QR validation remain outstanding. Printable reservation statements are implemented.
- User-initiated offline Stay Passport export is implemented; service-worker/IndexedDB offline sync, signed QR voucher validation, arrival/checkout timeline automation and verified review reminders remain outstanding. Property guide, facilities and owner-curated local recommendations are implemented in PR #48.
- Owner cockpit expansion, room-lane reservation calendar, advanced rate calendar and bulk operations.
- Housekeeping auto-assignment, workload balancing, inspection approvals and delayed-room alerts.
- Maintenance categories, before/after media, cost records, repeat-issue tracking and resolution approvals.
- Statutory/tax-compliant invoice configuration, payment receipt exports, financial period filters, advanced financial statements and accounting integrations. Printable reservation statements are implemented in this branch. Cashbook, cashier close, expense records and bounded CSV ledger export are implemented in this branch.
- Guest CRM booking/conversation/review history, labels and staff notes are implemented in this branch; guest-controlled consent and preference management remain outstanding.
- Conversation assignment, internal notes, templates, closure and response-time reporting.
- Basic shift handover records are implemented in PR #43; handover task completion UI, daily checklists and manual attendance/shift notes remain outstanding.
- Initial deterministic Revenue Coach and Profit Leakage Radar are implemented in PR #43; a daily operations copilot and revenue scenario planner remain outstanding.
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

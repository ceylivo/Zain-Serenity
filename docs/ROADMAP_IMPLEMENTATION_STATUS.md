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

### Room turnover least-loaded assignment (this delivery)
- New housekeeping tasks without a manual assignee are assigned to an active housekeeping member explicitly scoped to the property, using the lowest current open/in-progress task count.
- Post-checkout turnover tasks use the same deterministic least-loaded assignment inside the existing booking transaction.
- If no eligible housekeeping member exists, tasks remain visibly unassigned; owner/property-manager accounts are not silently treated as housekeeping staff.
- Assignment choice and source are recorded in the existing audit event.

### Platform workload guardrails (this delivery)
- Platform-owner-only usage dashboard aggregates the latest 200 non-archived tenants by property count, 30-day booking/event activity, open guest requests, housekeeping tasks, maintenance work orders and guest conversations.
- Explicit advisory thresholds highlight unusual application workload without suspending tenants, throttling traffic or deleting data.
- The dashboard clearly states it is not Cloudflare CPU/request/memory telemetry, MongoDB storage measurement, media bandwidth metering or provider billing data; those require real deployment telemetry.

### Operations workflow completion (roadmap finalization batch)
- Shift handover checklists can be created with priority-tagged tasks, manual attendance notes and completed/reopened items using property-scoped optimistic version checks and audit records. Closed handovers are immutable.
- Property messaging now supports scoped staff assignment, staff-only internal notes (never returned to guest callers), first/last staff-response timestamps, loaded-thread average first-response reporting and quick-reply templates. Assignment and note changes are audited.
- Nightly rate calendar supports tenant-scoped bulk overrides for up to 90 nights, audit logging, reset-to-base controls, public date-specific estimates, and booking-time server recalculation with immutable per-night price snapshots.
- Maintenance work orders now include controlled categories, property-currency cost estimates/actuals persisted as integer minor units, normalized repeat-issue fingerprints with links to the latest related records, before/after image evidence with file-signature validation and private property-scoped upload authorization, resolution notes, and owner/property-manager approval before completion.
- Housekeeping tasks are created with a standard room inspection checklist. Each checklist item records the completing staff member and timestamp; a property owner/manager must approve a fully checked inspection before the task can be completed. The approval gate is enforced server-side.

## Still required from the source roadmap

The following work is not represented as complete by this delivery:

- Server-side accommodation-type and nightly price filters, currency-scoped price sorting, global rating/review/newest sorting, global minimum verified-rating filtering and a currency-scoped tax-inclusive lowest-total-stay sort across up to 500 date-available candidates are implemented. Recommended behavioral ranking remains page-level; an unbounded search across every matching property, date-specific rate overrides and promotion-aware ranking remain outstanding. Shareable wishlist collections use 30-day hashed tokens and public pages that do not expose the owner's identity. Exact published amenity filters and 2–4 property comparison are implemented in PR #46. Date availability is now evaluated before pagination across up to 500 candidate properties; the response and UI disclose when the candidate cap is reached. The final booking flow always rechecks live inventory.
- Server-calculated booking subtotal, taxes, discount and total are now displayed after reservation; rate-plan refundability and minimum/maximum stay policies are displayed before booking. Property conversion redesign and a live pre-booking tax/fee estimate remain outstanding.
- Staff-mediated booking change/cancellation requests are implemented; automated transactional date/occupancy/room changes with re-pricing, group guest checkout/payment/child lifecycle, quotes, vouchers and signed QR validation remain outstanding. Printable reservation statements are implemented.
- User-initiated offline Stay Passport HTML export is implemented in PR #52; service-worker/IndexedDB offline sync and signed QR voucher validation remain outstanding. Protected review reminders and 24-hour arrival / 3-hour checkout notifications are implemented; automatic booking status transitions and production scheduler configuration remain outstanding. Property guide, facilities and owner-curated local recommendations are implemented in PR #48.
- Owner cockpit expansion and a full visual room-lane reservation scheduler with drag/drop remain outstanding. The property operations timeline already provides a combined date-range view of stays, housekeeping and maintenance; bulk nightly rate overrides are now implemented.
- Least-loaded housekeeping auto-assignment, room inspection checklist/owner approval, current staff workload snapshots, overdue/due-soon deadline alerts and unassigned-task alerts are implemented. New and reassigned tasks now create deduplicated in-app notifications for the selected housekeeper inside the same MongoDB transaction; Scheduled deadline notifications are implemented through the protected operations-alerts job: it creates idempotent due-soon (within two hours) and overdue alerts for assigned staff and property owners/managers across open housekeeping and maintenance work. Each run is capped at 500 records per category; production scheduler configuration remains outstanding. Predictive workload forecasting remains outstanding.
- Maintenance categories, property-currency cost estimates/actuals, repeat-issue detection/history, before/after media evidence, resolution notes and owner/manager approval are implemented.
- Property owners can configure legal invoice name, tax registration label/number, jurisdiction, invoice prefix and footer note; booking statements display those fields and retain an explicit non-compliance disclaimer. Jurisdiction-specific statutory invoice compliance, e-invoicing, payment receipt exports, advanced financial statements and accounting integrations remain outstanding. The finance ledger now supports property-timezone date ranges, entry-type/currency filters, per-currency/type totals, 50-row pagination and filtered CSV exports capped at 5,000 rows. Printable reservation statements are implemented in this branch. Cashbook, cashier close, expense records and bounded CSV ledger export are implemented in this branch.
- Guest CRM booking/conversation/review history, labels and staff notes are implemented; guests can now manage property-scoped bed/floor/arrival preferences and explicitly grant or withdraw marketing consent. Staff can view the guest-selected preferences and consent status. Preference-based marketing segmentation and campaign automation remain outstanding.
- Conversation assignment, staff-only internal notes, closure/reopen, first/last response timestamps, 30-day average/median first-response metrics and within-one-hour SLA rate are implemented. Property-scoped quick replies are now persistent and owner/manager-editable (create, edit, archive) in PR #66; longer-term cohort/trend analytics remain outstanding.
- Shift handover records, priority-tagged checklist creation, individual task completion/reopening and manual attendance notes are implemented. Basic server-timestamped staff clock-in/clock-out with one-open-shift protection, property-local date/time handling and owner/manager attendance review is implemented in PR #65; payroll approval, timesheet correction, overtime rules and exportable payroll summaries remain outstanding. Recurring daily property checklists remain outstanding.
- Initial deterministic Revenue Coach and Profit Leakage Radar are implemented in PR #43; the daily operations exception checklist and read-only 30-day revenue scenario simulation are implemented in PR #45; advanced coaching, forecasting and automated copilot remain outstanding.
- Platform usage guardrails and incident register are implemented. Temporary support access is owner-issued to named platform maintainers for 15–240 minutes, tenant-scoped, read-only, immediately revocable and audited on grant/revoke/read; it does not impersonate an owner or expose mutation endpoints. Platform trust/dispute case management supports workspace reviews, guest/payment disputes and abuse reports, with tenant/property/booking reference validation, owner-only case mutation, maintainer read-only access, internal notes, assignees, severity, optimistic revisions and audit records. Tenant approval/suspension now requires a reason and stores it in the audit trail. Application-level abuse signals are captured only after rate-limit blocks, keyed by secret-keyed HMAC-SHA256 subject fingerprints, scoped by endpoint category and expired after 30 days; raw IP/email/request payloads are not retained. Tenant owners can download a bounded tenant-wide JSON export covering operational, booking, payment, finance, inventory, guest, staff and scoped audit history records; exports are limited to 5,000 records per collection and 20 MB, rate-limited and audited, with credentials, provider secrets, receipt URLs and Wi-Fi passwords excluded. Tenant owners can submit slug-confirmed deletion review requests and cancel pending requests; platform-owner approval transactionally archives the tenant and deactivates its properties. Physical erasure is not implemented and remains subject to retention/legal review. Automated behavioural abuse detection and Cloudflare provider-level quota telemetry remain outstanding. The owner-only release status centre reports deployment metadata and safe configuration preflight for Cloudflare, HTTPS origins, MongoDB URI presence, authentication, email, optional Cloudinary and Stripe test mode; it never exposes secrets and explicitly does not claim live provider connectivity or Workerd validation. Guest-owned personal JSON export is implemented.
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

# Platform observability and audit operations

## Audit console

The platform operations page exposes an authenticated, server-side audit ledger at `/platform/operations`.

- Only platform owners and maintainers can read the ledger.
- Search supports outcome, action substring, resource type and a date window.
- Results are newest-first and paginated (10–100 rows per page).
- CSV export is capped at 5,000 rows and protects spreadsheet cells from formula injection.
- The general-purpose UI/export deliberately excludes IP addresses, user-agent fingerprints and arbitrary metadata.
- Query windows are capped at 90 days when a date filter is supplied. The MongoDB query is bounded for page and export size.
- Additional compound indexes support outcome/action time-window queries.

## What the audit trail means

The `AuditLog` collection is an application-level event ledger. It is not a tamper-proof external SIEM and does not automatically record every database read, every HTTP request, or infrastructure telemetry. A workflow appears only when its server-side code emits an audit event. Do not describe this as complete platform-wide audit coverage until every security-sensitive mutation and denial path is instrumented and verified.

Current inspected emitters include platform email announcements, platform team role changes, inventory corrections, staff/membership changes, property status changes, housekeeping and maintenance updates, payment settings, public booking creation, manual booking creation, payment-attempt creation, booking cancellation, room assignment/unassignment, stay transitions, housekeeping status changes, payment proof submission, manual payment verification, cash collection and refund request/approval/settlement transitions. Continue auditing the remaining mutation routes and add denied-outcome events for sensitive authorization failures. Never include passwords, tokens, receipt contents, payment credentials or raw guest message bodies in audit metadata.

## Visitor analytics

The public analytics collector stores page/property views, search actions, booking-flow opens and privacy-safe milestones for booking creation, payment-method selection, payment-attempt creation, payment-proof submission, saved-stay actions and review submission. Records contain pseudonymous visitor/session identifiers, a sanitized pathname and optional referrer hostname only. Property-scoped milestones are accepted only when the server resolves an active tenant/property from the route. It does not collect precise geolocation, guest identity, payment details, review text, receipt contents or raw search text. Events expire after 400 days through a MongoDB TTL index. The live pulse is a five-minute view refreshed by the browser every 30 seconds; it is not a guaranteed real-time stream.

Analytics counts are directional first-party signals. They can be affected by browser privacy settings, ad blockers, duplicate/automated traffic and client-side event loss. They are not equivalent to verified bookings, unique people or revenue.

## Production readiness boundaries

Application-level audit search/export and existing first-party visitor analytics require MongoDB connectivity. Availability, backup/restore, queue depth, process CPU/memory, database replica health, delivery latency and error-rate alerting require infrastructure signals and operational credentials. This repository-only change does not claim those infrastructure checks are configured, nor does it add a paid third-party monitoring dependency.

## Follow-up instrumentation checklist

- Emit a success/failure/denied event for every sensitive mutation.
- Add a request correlation ID consistently across API responses and audit records.
- Review audit coverage against every route under `src/app/api`.
- Define a documented retention policy and backup/restore test for audit evidence.
- Add owner-visible alert thresholds only after metrics have reliable denominators and tested delivery.

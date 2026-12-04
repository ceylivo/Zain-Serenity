# Payment Architecture

This document describes the tenant-scoped payment workflow currently implemented in the SaaS foundation.

## Principles

- Booking state and payment state are independent.
- The server derives the payable amount from the persisted booking; clients cannot submit an amount.
- A payment attempt belongs to one tenant, property, booking and customer.
- Idempotency keys protect retries. A partial unique index permits only one active payment attempt per booking.
- Manual transfers are not marked paid until a receipt is submitted and an authorized property staff member verifies it.
- Cash on arrival is not collected until authorized staff explicitly records receipt of cash.
- Payment verification, rejection, settings changes and attempt creation are written to the audit log.
- Refunds are tracked in a separate tenant/property-scoped ledger. Refund completion records staff-confirmed external settlement evidence; it does not initiate a transfer. Paid bookings cannot use the unpaid-booking cancellation path.

## Supported payment methods

| Method | Current behaviour |
|---|---|
| Bank transfer | Customer creates an attempt, uploads a private receipt image, staff verifies or rejects it |
| Easypaisa | Same manual verification workflow |
| JazzCash | Same manual verification workflow |
| Cash on arrival | Customer selects the method; staff explicitly records cash collection |
| Stripe | Hosted Checkout in test mode is implemented; it remains unavailable until valid test keys and a webhook signing secret are configured and `STRIPE_ENABLED=true`. Live mode is not supported by this release |

Stripe test Checkout is implemented but disabled by default. It requires a test publishable key, secret key and webhook signing secret. The signed webhook validates the event and checks booking, tenant, property, amount and currency before transactional settlement. Live card payments are outside this release.

## Tenant and property configuration

PUT /api/tenants/:tenantSlug/properties/:propertySlug/payment-settings

Only a tenant owner can configure payment methods. The request accepts an enabledMethods array and method-specific public payment instructions. Bank transfer requires a bank name, account title, and account number or IBAN. Easypaisa and JazzCash require an account title and account number.

GET /api/tenants/:tenantSlug/properties/:propertySlug/payment-settings

Returns the configured payment methods and payment instructions for an active property. Do not store API secrets, passwords, private keys or bank portal credentials in these public instructions.

## Customer payment flow

1. POST /api/tenants/:tenantSlug/properties/:propertySlug/payments
   - Requires an authenticated customer.
   - JSON: { "bookingId": "...", "method": "bank_transfer" }
   - Requires an Idempotency-Key header (8–128 characters).
   - Amount and currency are loaded from the booking.
2. For bank transfer, Easypaisa or JazzCash:
   - POST /api/tenants/:tenantSlug/properties/:propertySlug/payments/:paymentId/receipt
   - Multipart form with file (JPEG, PNG or WebP, maximum 5 MB) and optional reference.
   - Receipt is uploaded to Cloudinary using authenticated/private delivery.
3. The payment moves to pending_verification.
4. Staff verifies or rejects it:
   - POST /api/tenants/:tenantSlug/properties/:propertySlug/payments/:paymentId/verify
   - JSON: { "outcome": "succeeded" } or { "outcome": "failed" }.
5. For cash on arrival, staff records collection:
   - POST /api/tenants/:tenantSlug/properties/:propertySlug/payments/:paymentId/collect-cash

Customers can list their own payment attempts with GET /api/tenants/:tenantSlug/properties/:propertySlug/payments. Staff with payment:read can list property payment attempts.

## Receipt access

Receipt uploads are restricted to the customer who owns the pending manual payment. The server checks file size and image signatures, stores only a Cloudinary public identifier in MongoDB, and never returns a public delivery URL. Receipt access is authorized for the booking owner or staff with payment:read; the API returns a short-lived private download URL (five minutes).

Cloudinary must be configured with the existing CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET environment variables. Private/authenticated delivery must be enabled for the Cloudinary account.

## Payment state transitions

- pending → pending_verification → succeeded
- pending → pending_verification → failed
- pending → succeeded for cash only after staff records collection
- A failed attempt becomes inactive; a customer may create a new attempt.
- A succeeded attempt is immutable through these endpoints.

Booking paymentStatus is updated independently (unpaid, pending, failed, paid, or partially_paid). Partial collection and refunds are not exposed as customer actions in this phase.

## Operational prerequisites and limitations

- MongoDB must run as a replica set or sharded cluster for transactional payment operations.
- MongoDB indexes must be built before enabling payment traffic; in particular, the unique active-attempt index prevents concurrent duplicate attempts.
- Configure each property's payment instructions before enabling its corresponding method.
- Staff permissions are checked server-side for payment verification and cash collection.
- Manual bank transfer, Easypaisa and JazzCash do not initiate provider charges or import bank statements. Stripe test Checkout can create a hosted test-mode card session and process signed test webhooks when explicitly enabled. Internal refund requests, approvals, settlement evidence and currency-separated ledger reconciliation do not move money; Stripe refunds must be issued in the Stripe Dashboard and reconciled manually.


## Operations workspace

An initial tenant-scoped staff payment review screen is available at `/workspace/payments`.

- It loads the signed-in user's active tenant memberships from `GET /api/tenants`.
- It loads properties only through the tenant-scoped properties endpoint.
- It lists payment attempts through the property payment API; staff access is controlled by the server-side `payment:read` permission.
- Manual receipt verification/rejection and cash collection call the existing permission-protected mutation endpoints.
- Receipt viewing requests the short-lived authorized receipt URL; the page does not store receipt URLs.
- The screen is an initial operations UI, not a complete tenant dashboard. Payment settings, refund operations and internal reconciliation have separate workspace screens; customer-side payment selection and broader role-aware navigation remain follow-up work.


## Customer booking and manual payment UI

The property-scoped customer entry point is `/book/{tenantSlug}/{propertySlug}`. It consumes the public room-type, rate-plan and payment-settings endpoints, then posts the selected room/rate IDs to the inventory booking API. It does not send a price. The server response is the source of truth for the displayed booking total.

After reservation, customers can create an idempotent manual payment attempt and submit a receipt using multipart form data to the protected receipt route. Cash-on-arrival remains pending until staff collection is recorded. Stripe is not offered by this flow because test-mode checkout and webhook verification are not implemented.


## Customer booking history

The `/my-bookings` customer page uses the authenticated `/api/my-bookings` endpoint. The endpoint aggregates each user's bookings across tenant/property boundaries while keeping the query anchored to the session user ID, and includes payment attempts scoped to the same user. Booking state and payment state are displayed independently. Cancellation actions call the corresponding tenant/property cancellation endpoint and therefore retain the server-side payment and inventory lifecycle safeguards.


## Refund ledger and internal financial reconciliation

Refunds are represented by the tenant/property-scoped `Refund` ledger and the refund lifecycle service.

- Refund requests are linked to a payment and booking, require an idempotency key and reason, and reserve refundable balance transactionally.
- Approval requires an authorized owner different from the requester. Rejection/failure requires a reason.
- A refund can be marked completed only with an external settlement reference. This records evidence supplied by staff; the application does not transfer funds or call a bank/provider.
- Booking payment status is recalculated from successful payments and completed refund records.
- `/workspace/refunds` provides the initial owner workflow.
- `/workspace/reconciliation` and the property reconciliation API report internal settled-payment/refund totals grouped by currency and current outstanding booking balances.

Reconciliation is an internal ledger view, not bank-statement reconciliation. It does not convert currencies and its outstanding balance is a current snapshot, not a historical as-of balance. Downloadable statements, historical balance snapshots, provider webhooks, bank feed imports and database-backed concurrency/E2E coverage remain future work.

## Currency precision

The shared `src/lib/money.ts` helper derives minor-unit precision from ISO currency metadata rather than assuming every currency has two decimal places. Booking pricing, payment amount validation, refund arithmetic and reconciliation formatting use the helper for calculation/normalization.

For compatibility, persisted Booking, Payment and Refund amount fields are still legacy major-unit numeric values. This is not yet a minor-unit database migration. Do not reinterpret existing values as minor units. A future migration must include currency-by-currency data inventory, deterministic backfill, dry-run comparison against existing ledgers, idempotent execution, rollback/recovery and production approval. Until that migration is separately designed and verified, legacy major-unit storage remains the source of truth.

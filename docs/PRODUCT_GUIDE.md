# Zain Serenity — Product Guide and Route Catalogue

Last reviewed: 2026-12-10. This guide describes the code currently in this repository, not future roadmap promises.

## What is Zain Serenity?

Zain Serenity is a two-sided hospitality platform:

1. **Guest discovery and direct booking:** travellers discover published guesthouses, boutique hotels, resorts and other accommodation properties, inspect room options and rates, check date-specific availability, and create reservations.
2. **Hospitality operations SaaS:** each hospitality business creates an organization workspace, manages one or more properties, configures rooms and rates, operates reservations, coordinates staff, runs housekeeping and maintenance, and reviews payment activity.

In simple words: **it combines a property-discovery and booking website with the software that a guesthouse or hotel owner uses to run the business.**

It is inspired by the broad guest journey of Booking.com, but it is not currently a Booking.com-scale online travel agency (OTA), nor a full channel manager.

## Who is it for?

| Audience | What they need | What they do |
|---|---|---|
| Travellers / guests | Find a stay and reserve it | Browse properties, inspect rooms/rates, check availability, book, view bookings and payment status |
| Guesthouse / hotel / resort owners | Publish and operate an accommodation business | Create an organization and property, set up inventory/rates, manage bookings, configure payment methods and invite staff |
| Property managers / front desk | Run daily guest operations | Review reservations, assign rooms, coordinate arrivals/departures and review permitted payments |
| Housekeeping staff | Know which rooms need cleaning | Work through cleaning/readiness tasks and update task status |
| Maintenance staff | Track property issues | Manage assigned repair/work orders and their statuses |
| Platform operator | Maintain the application and legacy administration | Use the separate legacy admin area where authorized; this is distinct from tenant ownership |

One person can be a guest in one booking and an owner in a different organization. User identity is global; business access is granted through tenant memberships and property assignments.

## The business structure

```text
Zain Serenity platform
  └── Hospitality business / Tenant
        ├── Owner and staff memberships
        ├── Property A
        │     ├── Room types (what guests can book)
        │     ├── Physical rooms (actual units in the building)
        │     ├── Rate plans and nightly inventory
        │     ├── Reservations and guest stays
        │     ├── Payments, receipts and refund ledger
        │     ├── Housekeeping tasks
        │     └── Maintenance work orders
        └── Property B (optional, with its own operations)
```

- **Tenant / organization:** the hospitality business or group that owns the workspace.
- **Property:** one actual guesthouse, hotel, resort or accommodation location.
- **Room type:** a sellable category, e.g. Standard Double, Deluxe Suite or Family Room. Guests generally reserve a room type.
- **Physical room:** an actual room/unit, e.g. Room 101. Staff can assign it to a booking.
- **Rate plan:** nightly price and stay rules for a room type.
- **Inventory:** the sellable quantity for each date. Booking and block operations update it with concurrency safeguards.
- **Membership:** grants a user a tenant role and optionally access to selected properties.

## How it works, step by step

### 1. Owner creates a business

1. Register and verify an email address.
2. Sign in and open `/workspace/setup`.
3. Create an organization name, workspace URL slug, default currency and locale.
4. Create the first property with its public name, URL slug, city, country and IANA timezone.
5. Open Inventory to create room types, rate plans and nightly availability; add physical rooms where room-level assignment is needed.
6. Add room photography from the Rooms workspace (up to 20 JPEG, PNG or WebP images per room category; 5 MB each).
7. Configure the payment methods the property can actually accept.
8. Check the public listing and property page before advertising the property.

### 2. Guest discovers and books

1. Guest visits the public property directory.
2. Opens a property page and reviews published room types and rates.
3. Selects dates and guest count; the system checks date-specific inventory.
4. Signs in/registers if required and submits a reservation.
5. The server calculates the authoritative total from persisted booking/rate/date data. The browser does not set the final price.
6. Guest checks the reservation and separate payment status in My Bookings.
7. The guest opens the authenticated Stay Passport for arrival dates, property details, booking reference, room/guest summary and payment status.

### 3. Staff deliver the stay

1. Authorized staff review reservations in the workspace.
2. Staff update booking operations, assign physical rooms and group compatible reservations for the same guest/stay/currency without mutating inventory.
3. Room Timeline helps coordinate room use, arrivals and departures.
4. Housekeeping tracks cleaning and room readiness.
5. Maintenance tracks categorized repairs, deadlines, assignments, property-currency cost estimates/actuals, repeat-issue history, staff-only before/after repair photos delivered through authenticated Cloudinary assets and owner-approved resolution notes; open work orders can block a room from returning to ready status.
6. Housekeeping tasks include a standard room inspection checklist. Staff complete each check, then a property owner/manager approves the inspection before the task can be completed.
6. Server-side role and property permissions limit what each staff member can access.

### 4. Payments and finance

- Bank transfer, Easypaisa and JazzCash are manual methods: the guest submits evidence and authorized staff verify or reject it.
- Cash on arrival is not marked collected until authorized staff explicitly record receiving the cash.
- Stripe hosted Checkout is implemented for test mode but disabled by default. It requires valid test publishable/secret keys and a webhook signing secret; live card charges are not part of this release.
- Refund requests, approvals, external settlement evidence and internal reconciliation are recorded. The internal refund ledger does **not** transfer money to a bank or wallet.
- Internal reconciliation is not an automatic bank-statement feed or a currency-conversion service.
- The owner/manager finance workspace adds an append-only manual cashbook, expense records, property-local daily cashier closing, and a bounded CSV export. Cashier close includes succeeded cash-on-arrival payment records plus manual cash movements; do not manually record the same cash-on-arrival collection a second time.
- Guest CRM is property-scoped and summarizes booking history, conversation volume, verified review activity, repeat/VIP labels and staff-only notes. It does not yet store guest preference or marketing-consent profiles.
- Printable booking statements are available to the booking owner and reconcile succeeded payments and completed refunds in the booking currency. They are not statutory tax invoices unless the property separately supplies tax registration and required legal details.
- Revenue scenario planning simulates a rolling 30-day occupancy/ADR change by currency; it does not write prices, change inventory or model demand elasticity.
- The platform incident register is a manual internal workflow with owner create/update and maintainer read access. It is not automated monitoring, alerting or on-call paging.

## Offline and external-channel reservations

Property owners and authorized booking staff can use the workspace to record reservations received outside the public Zain Serenity booking flow, including walk-ins, telephone calls, WhatsApp and other booking channels. These records use the same room inventory reservation service and tenant/property safeguards as online bookings. Staff capture the guest name and contact details, stay dates, room type and rate plan; the server calculates the price. This makes the workspace useful as a lightweight property-management system even when the property has not received an online lead from the public directory. External reservations are operational records created by staff; they do not automatically create a guest login or a guest self-service account.

## Current owner pricing

The core owner workspace is currently offered without a subscription fee. Third-party payment processing, communication, hosting or other external services may still have their own costs. Any future platform-level paid feature or fee must be disclosed before acceptance.

## Traveller discovery

The homepage and property directory are designed around travellers first: destination/property search, stay dates and guest count can be carried into the property booking journey. Property pages expose published room types, rates, amenities and booking entry points. The final date-specific inventory check occurs in the booking flow; a directory search alone is not a guarantee of availability.

## Page inventory

There are **76 page entry points** in `src/app` outside `src/app/api` at the 2026-12-10 repository audit. This count includes public, guest, account, platform-operator, tenant-workspace and legacy-admin pages. API handlers, layouts, loading states, sitemap and manifest are not included. Next.js route groups such as `(private)` and `(public)` do not appear in the URL. Dynamic route parameters are written with a colon.

### Public, guest and account pages

| Route | Purpose |
|---|---|
| `/` | Homepage and guest/owner entry point |
| `/about` | Platform purpose and operating principles |
| `/contact` | Contact and enquiry form |
| `/help` | Traveller help centre |
| `/properties` | Public directory with room-amenity and accommodation-type filters, nightly price range by currency, verified-rating filter, global nightly-price/tax-inclusive-total-stay/rating/review/newest sorting, availability-before-pagination date search over a disclosed maximum of 500 matching candidates, nearby-date suggestions and side-by-side comparison of up to four stays |
| `/properties/:tenantSlug/:propertySlug` | Public property details, rooms and rates |
| `/book/:tenantSlug/:propertySlug` | Property-specific booking and payment journey |
| `/my-bookings` | Signed-in guest booking history and payment status |
| `/my-bookings/:bookingId/passport` | Private, booking-owner-only Stay Passport with arrival and reservation details |
| `/my-bookings/:bookingId/invoice` | Booking-owner-only printable reservation/payment statement with property-configured legal identity and tax registration fields (not a statutory compliance certification or sequential fiscal invoice ledger) |
| `/my-wishlist` | Saved properties |
| `/notifications` | Guest notification inbox |
| `/login` | Customer sign-in |
| `/register` | Customer registration and email verification |
| `/forgot-password` | Request password-reset email |
| `/reset-password` | Complete password reset with single-use token |
| `/gallery` | Legacy public gallery |
| `/rooms` | Legacy public room listing |
| `/rooms/:id` | Legacy public room detail |
| `/booking` | Legacy booking entry point; property-scoped booking is preferred |
| `/offline` | PWA offline fallback |
| `/privacy` | Public privacy policy |
| `/terms` | Public terms of service |

### Tenant owner and staff workspace

| Route | Purpose |
|---|---|
| `/workspace` | Operational overview |
| `/workspace/setup` | Create an organization and first property |
| `/workspace/guide` | Guided owner handbook |
| `/workspace/staff` | Invite staff and manage roles/property access |
| `/workspace/invitations/accept` | Accept a workspace invitation |
| `/workspace/bookings` | Search and manage reservations |
| `/workspace/rooms` | Manage room categories and physical rooms |
| `/workspace/room-timeline` | Room occupancy and assignment timeline |
| `/workspace/inventory` | Room types, rate plans and availability |
| `/workspace/inventory-reconciliation` | Inventory block history and corrections |
| `/workspace/housekeeping` | Cleaning and room-readiness tasks |
| `/workspace/maintenance` | Property maintenance work orders |
| `/workspace/payments` | Payment attempts and verification |
| `/workspace/reconciliation` | Payment/refund totals and outstanding balances |
| `/workspace/refunds` | Refund approvals and external settlement evidence |
| `/workspace/payment-settings` | Property payment configuration |
| `/workspace/invoice-settings` | Owner-only property legal name, tax registration details, jurisdiction, invoice prefix and statement footer configuration; not a compliance certification |
| `/workspace/messages` | Guest/property-team conversations, response metrics, staff assignment, internal notes and property-scoped saved quick-reply templates managed by owners/managers |
| `/workspace/guest-requests` | Property-scoped guest service desk and request status management |
| `/workspace/notifications` | Property-team notification inbox |
| `/workspace/promotions` | Promotion and coupon management |
| `/workspace/reviews` | Review moderation and responses |
| `/workspace/insights` | Property performance reports |
| `/workspace/command-center` | Owner/manager revenue signals, profit-leakage exceptions and shift handover |
| `/workspace/attendance` | Property-timezone staff clock-in/clock-out with server timestamps, one-open-shift protection and owner/manager attendance review |
| `/workspace/finance` | Manual cashbook, expenses, cashier closing, property-timezone date filters, entry-type/currency summaries, pagination and filtered CSV export |
| `/workspace/guests` | Property-scoped guest CRM, repeat stays, conversation/review summary and internal notes |
| `/workspace/property-guide` | Owner/manager editor for Wi-Fi, arrival details, house rules, facilities and local recommendations |
| `/workspace/data` | Tenant-owner-only bounded JSON data export with audit trail and explicit secret/credential exclusions |

### Platform operator pages

| Route | Purpose |
|---|---|
| `/platform` | Platform operations overview |
| `/platform/communications` | Platform communication operations |
| `/platform/feature-flags` | Owner-only controlled feature rollouts and tenant targeting |
| `/platform/listings` | Property listing oversight |
| `/platform/operations` | Platform operational controls |
| `/platform/incidents` | Owner-managed incident register with maintainer read access |
| `/platform/usage` | Platform-owner-only tenant workload guardrails and advisory thresholds |
| `/platform/support` | Owner-only temporary read-only workspace support grants for named maintainers; 15–240 minute expiry, immediate revocation and audit trail |
| `/platform/trust` | Platform-only workspace review, guest/payment dispute and abuse-report case queue with internal notes and audited status/assignment updates |
| `/platform/abuse` | Owner-only application-level rate-limit abuse signals using secret-keyed HMAC-SHA256 subject fingerprints and 30-day retention |
| `/platform/releases` | Owner-only Cloudflare-oriented release metadata and secret-safe environment preflight; no live connectivity claims |
| `/platform/deletions` | Owner-only review queue for tenant deletion requests; approval archives the tenant but does not erase retained data |
| `/platform/team` | Platform team management |

### Legacy administration pages

| Route | Purpose |
|---|---|
| `/admin/login` | Legacy admin sign-in |
| `/admin` | Legacy admin overview |
| `/admin/bookings` | Legacy booking administration |
| `/admin/gallery` | Legacy gallery administration |
| `/admin/rooms` | Legacy room administration |
| `/admin/rooms/new` | Create a legacy room record |
| `/admin/rooms/:id/edit` | Edit a legacy room record |
| `/admin/users` | Legacy user administration |

Platform trust cases are internal platform records, not guest-facing dispute submissions or automatic payment reversals. Case updates use optimistic revisions and are audited.

Temporary platform support is deliberately not impersonation: an owner grants a named maintainer time-limited read-only access to a single workspace summary, and every access is audited. It does not grant booking, payment, guest-message or inventory mutation rights.

The legacy admin area coexists with the tenant/property workspace. A legacy global admin role is not automatically a tenant owner or a platform super-admin. The tenant-aware workspace is the primary SaaS direction.

## Problems it solves

| Disconnected operation | Connected workflow in Zain Serenity |
|---|---|
| Rates and availability live in spreadsheets/messages | Room types, rate plans and date-based inventory in one workspace |
| Reservations are scattered across calls and notebooks | Property-scoped booking records and lifecycle |
| Shared logins make access unclear | Membership roles and property assignments |
| Front desk cannot see room readiness | Room timeline, housekeeping and maintenance work |
| Payment proof is hard to track | Private receipt uploads, staff verification and payment statuses |
| Refunds and outstanding balances are hard to audit | Refund ledger and currency-separated internal reconciliation |
| Multiple properties repeat setup | One tenant can manage multiple independently configured properties |

## Implemented scope and important limits

### Implemented in the current codebase

- Tenant-aware organization and property foundation.
- Public property discovery with exact published room-amenity and accommodation-type filters, currency-scoped nightly price ranges, global nightly-price/tax-inclusive-total-stay/rating/review/newest sorting, date availability checked before pagination across up to 500 matching candidates (with an explicit cap notice), and nearby-date suggestions ranked by estimated stay total including configured taxes (excluding promotions and date-specific overrides). Comparison keeps nightly rates in their original currencies and does not perform cross-currency conversion.
- Property-specific booking.
- Room types with tenant-scoped photo uploads, multi-image public galleries, physical rooms, rate plans and date-based inventory.
- Public property details support English/Urdu display copy based on the property's saved locale, plus an address-based embedded map.
- Platform listing operations include an address-based property map explorer. Map precision depends on the property address; live visitor GPS locations are not collected.
- Customer booking history, private owner-scoped Stay Passport, Stay Companion service requests, confirmed-guest property guide (Wi-Fi, arrival, rules, facilities and local recommendations) and server-side pricing.
- Property messaging supports staff assignment, private internal notes, closure/reopening, quick replies, historical 30-day average/median first-response metrics and the percentage answered within one hour.
- Guests can request a rate-limited JSON export of their own profile, bookings, payment/refund records, messages, service requests, reviews, wishlist and notifications. Passwords, tokens, receipt files and staff-only notes are excluded.
- Verified online guests who have checked out can receive an idempotent in-app review reminder; a production scheduler must be configured to invoke the protected job endpoint.
- Guests with a booking can manage property-scoped bed, floor and arrival preferences, and explicitly opt in or out of property marketing updates. Staff can view the recorded preferences and consent status.
- Protected scheduled jobs can notify online guests approximately one day before arrival and within three hours of checkout; reminders are deduplicated per booking.
- Booking-owner-only service request submission, tenant/property-scoped staff inbox, in-app status notifications and audited request transitions.
- Platform-owner feature flag management with disabled-by-default flags, deterministic tenant cohorts and audited rollout changes.
- Booking search/status/date filtering and operational workflows.
- Staff-created external reservations for walk-ins, phone calls, WhatsApp and other booking platforms; guest contact snapshots and source tracking share the same atomic inventory reservation and server-side pricing service.
- Staff membership, invitations, role and property scoping.
- Housekeeping workflows with least-loaded staff assignment, per-item inspection checks and owner/manager approval; shift handovers with priority tasks, individual completion and manual attendance notes; categorized maintenance work orders with property-currency cost tracking, repeat-issue history, authenticated before/after photos and approved resolution notes.
- Property owners/managers can bulk-set nightly rate overrides by rate plan and date range, reset individual dates to the base rate, and see the exact date-specific estimate guests receive. Each booking stores a per-night price snapshot.
- Manual bank transfer, Easypaisa, JazzCash and cash-on-arrival workflows.
- Private payment receipt evidence and staff verification.
- Stripe test Checkout/webhook code, disabled until test configuration is explicitly enabled.
- Refund request/approval/evidence ledger and internal reconciliation.
- Persistent light/dark theme, responsive workspace shell, SEO metadata and installable PWA foundation.

### Not a full Booking.com clone

- No verified Booking.com, Expedia or Airbnb channel-manager sync is in this release.
- SaaS subscription billing and platform commission collection are not in the verified scope.
- Stripe live-mode payments are not supported.
- Manual wallet/bank transfer methods are not automatic provider settlement integrations.
- Refund ledger entries do not send money; external settlement is performed outside the app and recorded by staff.
- Internal reconciliation does not import bank statements or convert currencies.
- Full Urdu translation and RTL visual QA are incomplete; storing an Urdu locale preference does not mean every screen is translated.
- PWA offline support is a safe static-asset/offline-fallback foundation, not a fully offline booking/workspace application.
- Production credentials, staging verification, monitoring, backup/restore drills, deployment and release approval are operational tasks, not proven by CI alone.

## What an owner should do first

1. Register and verify an account.
2. Open `/workspace/guide` for a guided explanation of the owner and staff workflows.
3. Create the organization and first property at `/workspace/setup`.
4. Add room types and rates at `/workspace/inventory`.
5. Add up to 20 room photos per category and register physical rooms at `/workspace/rooms` where room-level assignment is needed.
6. Configure payment methods at `/workspace/payment-settings`.
7. Invite staff at `/workspace/staff`.
8. Preview the public listing at `/properties` and test a booking with a staging account.
9. Check photos, rates, occupancy, policies, payment instructions and guest contact details before advertising.

See [Owner setup and launch checklist](OWNER_GO_LIVE_CHECKLIST.md) for production prerequisites.

## Remember it this way

- **Guests use the public side to find and book a stay.**
- **Owners use the workspace to set up and run properties.**
- **Staff use role-limited workspace tools to deliver the stay.**
- **Zain Serenity connects the reservation to the rooms, people, operations and payment records behind it.**

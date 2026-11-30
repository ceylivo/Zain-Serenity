# Owner setup and launch checklist

This guide separates actions the owner must perform from code and infrastructure maintained by the development team. Never put production secrets in GitHub issues, chat messages, screenshots, or this repository.

## A. Before first login

The deployment owner must provide:

- A production MongoDB connection string using TLS and a replica set or MongoDB Atlas SRV connection.
- A unique NEXTAUTH_SECRET with at least 32 bytes of high-entropy random data.
- The canonical HTTPS application origin in NEXTAUTH_URL and NEXT_PUBLIC_BASE_URL.
- A dedicated email account/provider and working EMAIL_USER / EMAIL_PASS credentials for verification and password-reset emails.
- Google OAuth credentials only if Google sign-in is to be enabled.
- Cloudinary credentials only if deployed image-upload features use Cloudinary.
- A verified backup policy, monitoring/alerting owner, and rollback owner.
- Stripe test account access only if card payments are in the approved scope. Add the test publishable key, secret key and webhook signing secret to local/CI/staging secret stores; never commit real values.

Set values in the hosting provider's encrypted environment-variable settings, not in source files. Run npm run check:deployment-env in the deployment environment. The check validates shape and presence; it does not verify connectivity or that credentials work.

## B. First owner login and property creation

1. Open the deployed HTTPS site and register the first owner account.
2. Complete email verification if the configured email provider requires it.
3. Sign in and open /workspace/setup.
4. Enter the organization name, unique workspace slug, default currency and locale.
5. Enter the first property's public name, unique property slug, city, ISO two-letter country code, and IANA timezone.
6. Submit once and wait for the redirect to /workspace. If property creation fails after the organization succeeds, return to setup and retry the property step; the page preserves the created workspace in the current browser session.
7. Verify the workspace and property selector show the new records.

Use a real property timezone, not the server timezone. For Pakistan use Asia/Karachi. The locale setting currently stores the property's preferred locale; selecting Urdu does not mean every screen has been translated or RTL-reviewed yet.

## C. Configure sellable rooms and operations

In /workspace/inventory:

1. Create each room type with a unique name/slug, accurate occupancy limits, inventory count, currency, amenities and appropriate images.
2. Create at least one active rate plan per room type with the correct currency, nightly rate, tax percentage, refundability and minimum/maximum stay rules.
3. Create/assign physical rooms where room-level assignment and timeline operations are used.
4. Review inventory totals and run the inventory reconciliation view.
5. Check arrival/departure times, timezone and public address details before publishing.

Then verify the public customer journey:

- /properties lists the active property.
- /properties/{tenantSlug}/{propertySlug} shows the correct rooms and rates.
- /book/{tenantSlug}/{propertySlug} shows date-specific availability and configured payment methods.
- Test a reservation with a dedicated staging account before accepting real guests.

Do not publish a property until room counts, rates, photos, cancellation policy and guest-facing contact details have been reviewed.

## D. Configure payments

Open /workspace/payment-settings and configure only methods the property can actually accept:

- Bank transfer: bank name, account title, account number/IBAN and clear payment instructions.
- Easypaisa and JazzCash: verified receiving account title/number and instructions.
- Cash on arrival: clear collection instructions.

Run a full test receipt submission and staff verification in staging. Cash is not considered collected until an authorized staff member records collection. Manual transfer instructions do not create automatic provider settlement.

Stripe is currently disabled and only environment-variable placeholders are present. Obtain test keys from Stripe Dashboard > Developers > API keys and set STRIPE_MODE=test, STRIPE_ENABLED=false, STRIPE_PUBLISHABLE_KEY, STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in the appropriate secret store. These variables do not activate a checkout flow. Do not set STRIPE_ENABLED=true or advertise card payments until checkout, webhook signature verification, idempotent settlement, failure handling and reconciliation have been implemented and passed staging tests. Never use live keys during development.

## E. Staff and access

Open /workspace/staff as the tenant owner. The current team screen can add an already registered, email-verified account, assign a non-owner role, scope it to one or more properties, and later change its role, status or property assignments. Active memberships require at least one property assignment. The owner membership is protected from edits.

This is an immediate-access workflow, not an email invitation: the staff member must register and verify their own account first. Invitation email delivery, invitation acceptance links and self-service onboarding are not implemented yet. Never share owner credentials. Review each role's permissions and test access with a separate staff account before giving access to real guest data.

## F. Final release approval

Before opening public traffic, the owner and release lead must jointly confirm:

- The exact commit SHA deployed is the reviewed release candidate.
- CI passes on that exact SHA, including the seeded browser journey.
- Email delivery, OAuth (if enabled), uploads (if enabled), database transactions and public HTTPS origin work in staging.
- Two-tenant isolation and restricted staff permissions are tested with separate accounts.
- Booking, cancellation, room assignment, check-in/out, housekeeping, payment receipt verification and refund workflows have staging evidence.
- A backup restore drill has succeeded and the rollback owner is available.
- Mobile, keyboard, screen-reader and reduced-motion checks are recorded.
- Urdu translation and RTL are explicitly marked incomplete until the UI has been translated and visually verified.
- Finance owner has reconciled test payment/refund records.
- An authorized owner gives explicit production release approval.

## G. What to send the development team if something fails

Send the route/page, approximate timestamp and timezone, reproduction steps, expected result, actual result, and a redacted error or request ID. Never send passwords, session cookies, reset links, bank credentials, guest identity documents, or unredacted payment receipts.

# Local validation, staging and production release runbook

This development workspace is `ceylivo/Zain-Serenity`; its `main` branch now contains the integrated repository candidate. The separate destination repository `zainshah3464/Zain-Serenity` remains unchanged until the owner completes local/staging validation and explicitly approves the transfer.

## 1. Prepare a safe local checkout

Back up local work and make sure the working tree is clean:

```bash
git status
git fetch origin --prune
git switch main
git pull --ff-only origin main
git rev-parse HEAD
```

This updates only local `main`. If the merge is not a fast-forward, stop and inspect; do not reset, rebase shared history or force-push.

## 2. Local prerequisites

- Node.js 22 LTS and npm
- A disposable MongoDB replica-set database (transactions are required)
- A dedicated test email account or sandbox email provider
- Optional Cloudinary development credentials if testing image uploads
- Optional Stripe test credentials; never use live keys in this phase

Create `.env.local` from `.env.example`. Fill the MongoDB replica-set URI, a unique `NEXTAUTH_SECRET` (at least 32 random bytes), local HTTPS-independent URLs, and email credentials. Do not commit `.env.local`.

For local development use:

```env
NEXTAUTH_URL=http://localhost:3000
NEXT_PUBLIC_BASE_URL=http://localhost:3000
```

The production preflight requires HTTPS URLs and must be run only with the production/staging environment values loaded.

## 3. Run code validation locally

```bash
npm ci
npm run lint:saas
npm run typecheck
npm test
npm run build
npm run test:e2e
```

The E2E suite creates a temporary tenant, property, room/rate plan, test guest and manual payment settings. It creates a booking and a bank-transfer payment attempt, then cleans up its records. Use a dedicated disposable database only. Never point Playwright at production or a database containing real guest information.

Run `npm run audit:financial` against a safe copy of any legacy dataset before migration or import; do not run destructive data scripts against production.

## 4. Stripe test configuration

The application now has a server-created Stripe Checkout flow and a signed webhook handler. The client never supplies the amount: the server reads the booking total, converts it to the currency's minor units, creates a card-only Checkout session, and stores the Checkout session ID. A webhook must pass signature and timestamp verification, be a test-mode event, match payment/booking/tenant/property metadata, and match the persisted amount and currency before a transaction marks the payment successful.

You have the test publishable key and test secret key. The missing credential is the webhook signing secret:

```env
STRIPE_MODE=test
STRIPE_ENABLED=false
STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
```

Never expose `STRIPE_SECRET_KEY` or `STRIPE_WEBHOOK_SECRET` in a `NEXT_PUBLIC_*` variable, browser bundle, issue, screenshot or repository commit.

### Obtain the webhook secret

For local development, install Stripe CLI and run:

```bash
stripe login
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Copy the CLI's printed `whsec_...` into local `.env.local`, restart the app, and use Stripe test cards only.

For hosted staging, in Stripe Dashboard switch to the test/sandbox account, open Developers > Webhooks, add `https://YOUR-STAGING-DOMAIN/api/stripe/webhook`, subscribe to:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded`
- `checkout.session.async_payment_failed`
- `checkout.session.expired`

Copy that endpoint's signing secret into the host's encrypted `STRIPE_WEBHOOK_SECRET` environment setting. Do not use the CLI signing secret for the hosted endpoint.

After all three test credentials are present, set `STRIPE_ENABLED=true` in the local/staging environment and run:

```bash
npm run check:deployment-env
```

Enable Stripe for the specific property in `/workspace/payment-settings`. Test successful payment, cancellation, decline, expired Checkout, duplicate webhook delivery, amount/currency mismatch rejection, booking payment status and reconciliation. Confirm the webhook delivery log shows successful 2xx responses. Stripe refunds are not sent automatically by this release: issue any card refund in the Stripe Dashboard first, then use the workspace refund workflow to record the external Stripe refund reference and mark it complete only after Stripe confirms it. Refund webhooks/automatic refund synchronization remain future work.

**Important:** `pk_test` and `sk_test` are test-mode credentials. They do not collect real money. Keep Stripe disabled on production until the test flow has passed staging and a separate live-mode release has been explicitly approved. This release's preflight intentionally rejects live Stripe mode. Manual bank transfer, Easypaisa, JazzCash and cash-on-arrival remain available independently.

## 5. Owner and operator acceptance checklist

### Account and workspace
- [ ] Register a new owner account and verify email.
- [ ] Sign in, sign out, forgot password and reset password.
- [ ] Create an organization and first property at `/workspace/setup`.
- [ ] Confirm the property's currency, country, timezone and public details.

### Property catalogue and operations
- [ ] Create room types and active rate plans.
- [ ] Configure inventory counts and physical rooms.
- [ ] Confirm availability dates, occupancy limits, taxes and minimum/maximum stay rules.
- [ ] Publish the property and verify `/properties` and its property detail page.
- [ ] Test booking, cancellation, room assignment, check-in and check-out.
- [ ] Test housekeeping tasks, maintenance work orders and room timeline.
- [ ] Run inventory reconciliation and resolve any flagged inconsistencies.

### Staff and tenant isolation
- [ ] Configure the email provider and send an invitation from `/workspace/staff`.
- [ ] Accept it using the invited email after account verification.
- [ ] Verify assigned properties, role permissions, suspension and revocation.
- [ ] Test two independent tenants and ensure no cross-tenant access.
- [ ] Confirm owner access cannot be reassigned by staff APIs.

### Payments
- [ ] Configure bank transfer, Easypaisa, JazzCash and/or cash-on-arrival details.
- [ ] Submit a manual receipt and verify/reject it with an authorized staff account.
- [ ] Record cash collection only after physical receipt.
- [ ] If Stripe test is enabled, test Checkout and all webhook scenarios above.
- [ ] Verify refunds, reconciliation and financial audit results.

### Experience and security
- [ ] Test desktop and mobile breakpoints on all public and workspace routes.
- [ ] Test keyboard navigation, focus states, screen-reader labels and reduced motion.
- [ ] Verify error, empty, loading, success and unauthorized states.
- [ ] Review logs for leaked secrets, tokens, payment details or guest PII.
- [ ] Confirm no production credentials, real receipts or guest records are in Git history.

## 6. Staging deployment

1. Create a staging environment with its own HTTPS domain and isolated MongoDB replica-set database.
2. Add encrypted environment variables in the host dashboard. Do not use production database credentials.
3. Run the deployment environment preflight in the same environment that will build/run the app.
4. Deploy the exact commit SHA that passed CI.
5. Verify DNS, TLS, NextAuth callback URLs, email delivery, image uploads and database transactions.
6. Run the complete operator acceptance checklist with synthetic accounts and test data.
7. Verify database backups and complete a restore drill to a separate database.
8. Verify monitoring, error alerts, uptime checks and rollback procedure.
9. Record the staging build SHA and evidence for each acceptance item.

## 7. Production release

Production launch requires explicit owner approval after staging evidence is complete.

- Provision production MongoDB with TLS, replica set, least-privilege credentials and automated backups.
- Configure production domain, HTTPS, `NEXTAUTH_URL`, `NEXT_PUBLIC_BASE_URL`, `NEXTAUTH_SECRET`, email credentials and any enabled OAuth/image providers.
- Keep Stripe disabled in production while only test keys are available. Enable manual payment methods only after account details are independently verified.
- Deploy the exact tested commit SHA; never deploy a moving branch reference.
- Run smoke tests for login, property discovery, booking, staff access, payment settings, manual payment and admin workflows.
- Monitor errors, latency, database connections, email failures and payment reconciliation.
- Keep rollback to the previous known-good build and database restore plan ready.
- Do not run destructive migrations, data cleanup or seed scripts on production without a reviewed backup and explicit approval.

## 8. Promote the validated workspace candidate to the personal destination repository

The development workspace `ceylivo/Zain-Serenity` and personal destination `zainshah3464/Zain-Serenity` are separate repositories. Do not change the personal destination by pushing the workspace branch blindly. After local and staging checks pass and the owner explicitly approves the transfer, create a reviewed cross-repository pull request or perform a controlled mirror/transfer with the exact tested SHA and a verified backup. Confirm the destination repository's `main` points to the approved SHA before creating a release tag.

Keep a release tag and backup reference. Delete old development branches only after the owner confirms the promoted release and no longer needs those branches.

## 9. Known release limitations

- Urdu locale selection exists, but a complete translation catalogue and RTL visual QA are not yet complete. Do not market Urdu UI as fully translated.
- Stripe Checkout is test-mode only. Live payment processing requires a separately reviewed live-key, webhook and compliance release.
- SaaS subscription billing, automated staff provisioning from subscription plans and platform billing are separate scope.
- Production email deliverability, OAuth, Cloudinary, domain/DNS, backups, monitoring and rollback require real provider credentials and staging verification.
- Formal legal review of the proprietary licence and third-party asset/dependency licences is still required.
- Production deployment and production data changes are not performed by this workflow.

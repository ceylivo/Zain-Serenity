# Local validation and single-main-branch release workflow

The remote development branch is intentionally kept separate while the owner validates the release locally. Do not push to remote main until the local validation checklist is green.

## Current remote branch state

At the time this guide was written, the repository has three remote branches:

- main — current baseline branch
- feat/hospitality-saas-foundation — active SaaS implementation branch
- work/phase-0-audit — an older branch behind main with no unique commits relative to main

The active feature branch is a fast-forward descendant of main. The older audit branch is stale; it should be deleted only after the owner confirms it is no longer needed. This workflow does not delete branches or change remote main automatically.

## Prepare local main from the completed candidate

Start from a clean working tree and back up any uncommitted work first.

```bash
git status
git fetch origin --prune
git switch main
git pull --ff-only origin main
git merge --ff-only origin/feat/hospitality-saas-foundation
```

This advances only your local main to the feature candidate. The remote main remains unchanged until you explicitly push.

If Git cannot fast-forward, stop and inspect the history; do not force-push or reset.

## Local prerequisites

- Node.js 22
- npm
- A disposable local MongoDB replica set (not production)
- Local-only environment values in .env.local
- Optional Stripe test account credentials, never live keys

```bash
npm ci
npm run lint:saas
npm run typecheck
npm test
npm run build
```

For browser tests, use a separate disposable replica-set database:

```bash
npm run test:e2e
```

The Playwright global setup writes and removes isolated test fixtures. Never point it at production or a database containing guest data.

## Stripe test environment

The current payment system does not create Stripe charges. Manual bank transfer, Easypaisa, JazzCash and cash-on-arrival continue to work without Stripe credentials.

If you have two Stripe publishable test keys, put them in local `.env.local`:

```env
STRIPE_MODE=test
STRIPE_ENABLED=false
STRIPE_PUBLISHABLE_KEY=pk_test_first_account
STRIPE_PUBLISHABLE_KEY_SECOND=pk_test_second_account
```

These are browser-safe publishable identifiers only. They cannot authenticate a server-side PaymentIntent, create a charge, confirm a payment securely or verify webhook events. Do not use either key as a secret. Do not set `STRIPE_ENABLED=true`.

A future secure Stripe implementation requires a server-side `sk_test_...` key and a webhook signing secret `whsec_...`, stored only in server-side environment secrets. Those credentials are not available yet, so Stripe remains unavailable and no simulated card payment is shown as paid.

Never commit real credentials. Do not use `pk_live` or `sk_live` in local development.

## Owner's local acceptance checklist

- [ ] Lint completes without errors.
- [ ] TypeScript completes without errors.
- [ ] Full node test suite passes.
- [ ] Production build completes.
- [ ] Playwright public property discovery and property-to-booking tests pass without skips.
- [ ] Register, verify email, login, logout, forgot/reset password.
- [ ] Create workspace and first property.
- [ ] Create room types, rate plans and physical rooms.
- [ ] Add a verified existing user as staff; test role and property scope.
- [ ] Create booking, verify availability/inventory reservation and cancellation.
- [ ] Submit a manual payment receipt, verify/reject it as authorized staff, and test cash collection recording.
- [ ] Test housekeeping, maintenance, check-in/check-out, refunds and reconciliation.
- [ ] Test two separate tenants and confirm no cross-tenant data access.
- [ ] Test desktop/mobile navigation, keyboard focus and reduced motion.
- [ ] Confirm no production keys, real guest data or local env files are staged.

## Promote local main to remote main

Only after all checks pass and the owner approves:

```bash
git status
git log --oneline -5
git push origin main
```

The push should be a normal fast-forward. Never use --force for this promotion. If GitHub branch protection blocks the push, open a pull request from the approved candidate instead.

After remote main is confirmed at the tested commit, the owner may delete the stale audit branch and the feature branch if a single-branch repository is still desired. Keep a tagged release and a backup reference before deleting development history.

## What is not included in this local acceptance

- Real Stripe payment acceptance
- Production email deliverability and OAuth provider verification
- Hosting/domain/DNS cutover
- Production database backup restore drill
- Production monitoring and alerting
- Formal legal review of the proprietary license
- Full Urdu translation and RTL visual QA

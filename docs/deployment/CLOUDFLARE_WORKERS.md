# Cloudflare Workers deployment target

**Hosting target: Cloudflare Workers. Vercel is not a deployment target for this product.**

The project targets Cloudflare Workers Free for commercial SaaS use, subject to Cloudflare's Self-Serve Subscription Agreement, Developer Platform Service-Specific Terms, Acceptable Use Policy and published limits. The agreement does not impose a general non-commercial restriction on Workers Free, but Free Services prohibit processing or collecting personal or business credit-card information on a property receiving Free Services. The current application does not collect card details: live Stripe charging remains disabled and the available methods are manual bank/wallet proof or cash-on-arrival. Do not add embedded card collection to a Free-hosted property; obtain written clarification before changing this payment model. Free is not an uptime/support SLA.

## Runtime choice

This repository is a Next.js 16 App Router application. Cloudflare's native Workers integration is `vinext` 1.x. Its own APIs follow semver, but Next.js API compatibility is not complete; check the live compatibility dashboard and scan this exact application before migrating production traffic. Run the compatibility scan and a real `workerd` preview before switching production traffic. The published compatibility dashboard is a suite-level result, not proof that this application's routes or dependencies are compatible.

Recommended migration sequence:

1. Run `npx vinext check` and retain the compatibility report. Compare the report with the live compatibility dashboard at https://vinext.dev/compatibility.
2. Run `npx vinext init --platform=cloudflare --name=zain-serenity --cdn-cache=none --data-cache=none --image-optimization=none --no-prerender`.
3. Commit the generated `vite.config.ts`, `cloudflare.config.ts`, package manifest and lockfile only after reviewing the diff.
4. Run the generated Worker build and preview commands. Test authentication, database transactions, uploads, email, route handlers, static assets, Urdu/RTL and all three personas in the Workerd runtime.
5. Deploy to a non-production Workers preview first. Do not enable production traffic until the database and upload paths pass.

The initial cache and image settings deliberately avoid paid add-ons, shared caching of private data, KV namespaces, R2 storage and Cloudflare Images. Public static assets can still be served through Workers static assets. Add a cache adapter only after public/private cache boundaries are proven.

## MongoDB Atlas is a release gate

The current application uses Mongoose 9 and MongoDB Atlas. Cloudflare supports the MongoDB Node.js driver and Mongoose 9 with Node.js compatibility. Hyperdrive does **not** support MongoDB.

A plain Worker can connect directly over TCP/TLS, but each invocation creates a new connection (Cloudflare documents roughly 300 ms connection overhead). Cloudflare recommends placing the MongoDB client inside a Durable Object for persistent connections (roughly 35 ms on warm requests). Durable Objects are available on Workers Free, subject to their own quotas.

The current `src/lib/dbConnect.ts` caches a Mongoose connection globally. That is a Node/serverless connection-pool pattern; it must not be assumed to provide reusable TCP connections across Worker invocations. Before production, choose and test one of:

- A direct per-invocation Mongoose connection strategy for very low traffic, with explicit connection lifecycle and transaction tests; or
- A Durable Object-backed database service that owns the Mongoose connection and executes database operations inside the object.

The second option requires moving database operations behind a Worker/DO service boundary. It is not a configuration-only change. Do not claim Cloudflare production readiness until the selected strategy passes booking, inventory, payment, refund and audit transaction tests on Workerd.

## Free-tier operational constraints

Design for bounded CPU and memory, low connection counts, small request payloads, and short synchronous work. Move large reports to bounded aggregation, paginate database reads, and do not perform unbounded exports in a request. Avoid per-request fan-out to MongoDB. Use no-store responses for guest/payment/private workspace data.

Cloudflare Workers Free has published request, CPU, memory and subrequest limits. Check the current Workers pricing and limits before launch; do not treat the published daily request allowance as a throughput guarantee.

## Required Worker secrets and variables

Configure secrets through the Cloudflare dashboard or `wrangler secret put`, never commit them:

- `MONGODB_URI`
- `PLATFORM_OWNER_EMAILS` (comma-separated, normalized email allowlist for the initial platform owner; configure only trusted owner addresses)
- `NEXTAUTH_SECRET`
- `NEXTAUTH_URL` (the final HTTPS application origin)
- `NEXT_PUBLIC_BASE_URL` (the final HTTPS application origin)
- `CLOUDFLARE_RUNTIME=workers` (non-secret marker used by the release status centre when the runtime does not expose a platform-provided marker)
- `EMAIL_USER` and `EMAIL_PASS` (only if the selected email transport works in Workerd)
- `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (optional; OAuth provider is disabled unless both exist)
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (only while Cloudinary remains the chosen media provider)
- `CRON_SECRET` (only if a trusted scheduler is configured to invoke protected maintenance/review reminder jobs)

The current Vinext compatibility scan reports `next-auth` as incompatible because it relies on Next.js API route internals. Do not treat a successful Worker bundle as proof that authentication works: migrate the auth/session layer to a Workerd-compatible implementation (the scanner recommends Better Auth), then run login, callback, session refresh, logout, password reset, verification, tenant-role and authorization tests on Workerd before deployment.

Test Nodemailer SMTP and Cloudinary SDK compatibility in Workerd. If either relies on unsupported Node socket/native behavior, replace it with a signed HTTPS upload/API integration before enabling that feature.

## Deploy

After the migration-generated scripts and Worker configuration have been reviewed:

- Authenticate locally with `npx cf auth login`.
- Set the Cloudflare account ID via the generated config or `CLOUDFLARE_ACCOUNT_ID`.
- Add Worker secrets in Cloudflare.
- Use `npx @vinext/cloudflare previews deploy` to deploy a Worker Preview first. Use `npx @vinext/cloudflare deploy` only for an explicitly approved production deployment.
- Never use Vercel CLI or Vercel deployment configuration for this project.

No production deployment has been performed by this change.


## Free-tier suitability and production gate

The current configuration targets Cloudflare Workers Free first and does not enable paid add-ons or automatic upgrades.

Cloudflare currently documents the Workers Free limits as 100,000 Worker requests per day, 10 ms CPU time per invocation, 128 MB memory, 50 subrequests per request and six simultaneous outgoing connections. Static assets are excluded from `runWorkerFirst` so they can be served by the asset layer without invoking the Worker.

Important production distinction:

- Cloudflare recommends a custom domain or Worker route for production rather than the `workers.dev` hostname.
- Cloudflare describes `workers.dev` as intended for personal or hobby projects that are not business-critical.
- Workers Free may be used commercially under the general Developer Platform terms, but its quotas and lack of an SLA make it a constrained launch tier. Treat it as a limited production/beta capacity tier only after workload, CPU, database, email, backup and reliability testing; do not promise business-critical uptime.
- Use a custom domain or Worker route for the production hostname. Domain registration is separate and may have a cost; using an already-owned domain does not require upgrading the Workers plan. The `workers.dev` hostname is intended for personal/hobby projects, not business-critical production. The Workers Paid plan currently has a $5/month minimum if a later upgrade is explicitly approved.
- No paid plan, add-on, custom domain purchase or production deployment is performed automatically by this repository.

References: https://www.cloudflare.com/terms/ ; https://developers.cloudflare.com/workers/platform/limits/ ; https://developers.cloudflare.com/workers/platform/pricing/ ; https://developers.cloudflare.com/workers/configuration/routing/workers-dev/


## Scheduled application jobs

The protected stay timeline endpoint is `GET /api/cron/stay-timeline`. When invoked hourly, it creates deduplicated guest notifications in the 23–24-hour pre-arrival window and during the final three hours before checkout for checked-in guests.

The verified-stay review reminder endpoint is `GET /api/cron/review-reminders`. It requires an `Authorization: Bearer <CRON_SECRET>` header, processes completed online stays from the reminder window, excludes bookings with an existing review, and uses a unique dedupe key so repeated runs do not create duplicate notifications.

The operations deadline endpoint is `GET /api/cron/operations-alerts`. It requires the same bearer secret, scans open/in-progress housekeeping tasks and open/in-progress/blocked maintenance work orders due within the next two hours or already overdue, and creates deduplicated in-app alerts for the assigned active staff member and the property's active owner/manager memberships. Each invocation is bounded to 500 housekeeping tasks and 500 maintenance work orders; larger backlogs are processed over subsequent scheduled invocations.

These endpoints are implemented but this repository does **not** configure a production schedule. Before launch, configure a Cloudflare scheduled Worker entrypoint or another trusted scheduler to call all three endpoints with the Worker secret (hourly cadence is recommended). Do not expose the secret in browser code or commit it.

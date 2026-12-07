# Zain Serenity

**A connected hospitality operating ecosystem for travellers, property teams and platform operators.**

Zain Serenity is a multi-tenant hospitality SaaS platform built with Next.js, TypeScript and MongoDB. It combines public property discovery and direct booking with tenant-scoped property operations, guest services, payments, reconciliation and platform governance.

## Product surfaces
- **Travellers:** discover properties, compare stays, check availability, book and manage reservations.
- **Property teams:** manage properties, room types, rates, inventory, bookings, payments and daily operations within tenant boundaries.
- **Platform operators:** govern tenants, enforce trust and access policies, audit activity and support the marketplace.

## Technology
- Next.js App Router and TypeScript
- MongoDB Atlas with Mongoose
- NextAuth authentication
- Tenant/property-scoped authorization and audit logging
- Cloudinary for signed media storage while configured
- English and Urdu foundations, including RTL support

## Hosting target
**Cloudflare Workers is the only intended deployment target. Vercel is not used for commercial deployment.**

The project is being adapted for Cloudflare Workers Free first, subject to published limits and Cloudflare terms. Free is the development/limited-beta target, not a production-readiness guarantee for business-critical bookings and payments. The Cloudflare migration is not complete until the Worker build, Workerd runtime, MongoDB connection lifecycle, email delivery and private media workflows pass staging tests. The `workers.dev` hostname is not the intended production hostname.

See [Cloudflare Workers deployment](docs/deployment/CLOUDFLARE_WORKERS.md) for the migration process and release gates.

## Local development
- Install dependencies: `npm ci`
- Start the app: `npm run dev`

## Validation
- `npm run lint:saas`
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm audit --audit-level=high`

Cloudflare compatibility and bootstrap:
- `npm run cloudflare:check`
- `npm run cloudflare:init`
- `npm ci`
- `npm run cloudflare:build`

The bootstrap command generates Cloudflare runtime configuration and updates the package lock. Review and commit those generated files before deploying a preview.

## Security and operations
- Never commit secrets or production credentials.
- Configure `PLATFORM_OWNER_EMAILS` with trusted initial platform-owner email addresses.
- Keep private booking, payment and guest data out of public caches.
- Keep live payment charging disabled until the payment processor is separately approved and tested.
- Do not use real guest data in CI or local test databases.

## License
This repository is proprietary. Public visibility does not grant permission to reuse, deploy, redistribute or commercialize the code without written authorization from the copyright holder.

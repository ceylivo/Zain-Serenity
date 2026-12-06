# Security Boundaries

## Authentication is not authorization

A valid NextAuth session establishes a user identity only. It does not imply platform, tenant or property permissions.

## Tenant request flow

1. Authenticate the session.
2. Resolve tenant from a verified domain/route mapping.
3. Load an active membership for the authenticated user and tenant.
4. Resolve the requested property under that tenant.
5. Enforce property assignment restrictions.
6. Check the named permission for the operation.
7. Query or mutate with tenant and property predicates included.
8. Record sensitive operations in the audit log.

## Rules

- Never accept tenantId, propertyId, role, price, payment state or verification state from the client as authorization/financial truth.
- Frontend route guards are UX, not a security boundary.
- Never query tenant-owned collections by resource ID alone.
- Never expose payment evidence through public media URLs.
- Never grant platform-wide access because a legacy user has role admin.
- Fail closed when tenant membership or property context cannot be established.
- Keep secrets out of Git, logs, browser bundles and API error responses.
- Use request-size limits, schema validation, idempotency, safe logging and shared rate limiting on mutations.
- Sensitive staff and financial actions require actor attribution and audit history.

## Verified implementation patterns and boundaries

The inspected main-branch booking API resolves a public property, validates the authenticated user, creates bookings through the inventory reservation service, and scopes booking reads by both tenant and property. The tenant access resolver checks active tenant status, active membership, runtime role validity, property ownership and property assignment before returning access. These are positive examples, not proof that every API route follows the same pattern.

The platform audit endpoint checks platform role, applies a shared rate limit, bounds pagination and date ranges, selects a minimal response field set, uses no-store responses and mitigates CSV formula injection. The audit persistence helper is currently best-effort: it catches persistence errors rather than failing the business operation. Therefore, do not assume every sensitive mutation has a guaranteed durable audit event until mandatory events are moved to a transaction/outbox design.

The shared MongoDB rate limiter uses hashed keys, atomic counter updates, a unique key/window index and TTL expiry. Authentication routes currently derive the IP component from the first `x-forwarded-for` value. Its security depends on the production ingress stripping untrusted client-supplied forwarding headers and setting a canonical trusted address.

The inspected Next.js header configuration sets MIME-sniffing, frame, referrer and permissions policy headers, but does not itself set CSP or HSTS. These may be added by the deployment edge; verify the effective public response headers.

## Current implementation boundary

- Tenant-scoped patterns exist and are used by inspected routes, but every API handler, server action, export, upload, webhook, background job and notification link still requires route-by-route authorization review.
- Do not assume the full workspace is translated into Urdu or that RTL has passed visual QA.
- Do not assume production ingress, CSP/HSTS, monitoring, backups, restore drills or database capacity settings are configured merely because application code supports related controls.
- Audit persistence is not yet guaranteed for every event because the current helper intentionally suppresses persistence failures after logging them.
- Authentication rate-limit identity requires trusted proxy configuration; source code alone cannot establish the hosting provider's header behavior.

See [Security Review and Hardening Register](../SECURITY_REVIEW_AND_HARDENING.md) for the reviewed findings and [Quality Assurance and Resilience Test Strategy](../QUALITY_ASSURANCE_AND_RESILIENCE_TEST_STRATEGY.md) for required verification evidence.

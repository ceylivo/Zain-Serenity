# Controlled feature rollouts

Platform owners can create and operate database-backed feature flags from /platform/feature-flags.

## Safety model

- Only a persisted/allowlisted platform owner can read or mutate flags.
- New flags are disabled with a 0% rollout by default.
- Keys are normalized lowercase slugs and uniquely indexed.
- Percentage cohorts use a deterministic FNV-1a bucket keyed by flag and tenant, so a tenant does not move between cohorts between requests.
- Explicit tenant allowlist entries take precedence over percentage rollout.
- Rollout percentage is bounded to an integer from 0 through 100.
- Tenant allowlists are bounded to 100 valid tenant IDs.
- Every create/update writes a platform audit event.
- The API is rate limited and always returns private no-store responses.

## Evaluation

Server-side code should call isPlatformFeatureEnabled({ key, tenantId, subjectId }). The helper fails closed for invalid keys, missing flags, disabled flags and anonymous percentage rollouts. It must not be used as a substitute for authorization: every protected route still needs its normal permission check.

## Operational guidance

Create a flag before shipping the guarded code path. Keep it disabled while validating in a preview environment, enable it for a small rollout, inspect application health and audit logs, then expand gradually. To roll back, disable the flag; do not delete tenant data or reverse an irreversible migration as a feature rollback.

Feature flags are not a secrets store, tenant billing mechanism or substitute for release approval.

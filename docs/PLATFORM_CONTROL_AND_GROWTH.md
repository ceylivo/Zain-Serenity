# Platform control, discovery analytics and offline strategy

## Platform access

- Existing database administrators are treated as platform owners for backward compatibility.
- A dedicated `platformRole` field supports `owner` and `maintainer`. Maintainers can inspect platform overview and audit records, and can publish/unpublish individual property listings. Only owners can approve/suspend entire workspaces, manage platform access and send operational announcements.
- Assign maintainer access only to trusted, verified accounts through the owner-only Platform Team screen. Public signup never accepts platform roles.

## First-party analytics

The event collector records page views, property detail views, search actions and booking-flow starts. It stores pseudonymous visitor/session identifiers, route and optional tenant/property references. It excludes names, email addresses, payment details, raw search text and full IP addresses. Events are rate-limited and automatically expire after 400 days.

The initial public discovery signal uses 45% normalized property-view demand, 35% online booking conversion, 15% listing freshness and 5% exploration exposure. Manual and walk-in bookings remain in owner reports but do not count as marketplace conversion. It is not a paid placement or verified quality ranking. Property-level verified review quality, cancellation/no-show rates, availability reliability, verification, freshness controls and anti-fraud rules must be incorporated before the score is treated as a full trust ranking.

## Owner reporting

Property owners and authorized analysts can view property-specific views, unique visitors, booking-flow starts and bookings for the last 30 days. Reports are scoped through tenant membership and `report:read` permission.

## Email operations

Platform email studio sends operational announcements using the configured Gmail SMTP/Nodemailer transport. Audiences include active property owners, all verified platform accounts, or a custom list of up to 50 addresses. Recipients are deduplicated; total sends are capped at 500 and rate-limited. Campaign history stores accepted/rejected counts and provider acceptance, not recipient addresses. SMTP acceptance does not prove inbox delivery. This workflow is for essential service updates, not marketing automation, and does not provide unsubscribe preferences, open/click tracking or a delivery webhook.

## Offline behavior and data boundaries

The service worker caches the offline shell, versioned static assets, brand assets, selected public HTML pages, approved external images and the public property directory feed. It explicitly bypasses private APIs, workspace, platform control, admin, authentication, personal bookings and booking routes.

Previously visited public pages and assets may remain readable offline. Search, date-specific availability, payments, inventory mutations, reservation confirmation, staff actions and platform administration require a live connection. An offline reservation draft must never be represented as a confirmed booking.

## Free platform model and source license

The core owner workspace and ordinary listing/booking access are offered without a platform subscription. Third-party hosting, email delivery, payment processing, taxes and other provider charges may still apply. Repository source code remains proprietary under the repository LICENSE; free platform usage does not grant source-code reuse rights.
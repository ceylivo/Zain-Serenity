# In-app notifications

## Scope

The authenticated notification inbox is available to travellers at **Notifications** in the public navigation and to property teams from **Workspace → Notifications**. It currently records these events:

- The guest who made the booking, with a link to their bookings.
- Active tenant owners.
- Active property managers, booking managers and receptionists assigned to the property.

Booking and message notifications are created in the same MongoDB transaction as their source operation. A failed booking or message therefore cannot leave behind a false alert. A unique recipient-scoped event key prevents duplicate notifications when transaction callbacks are retried. Payment status and receipt notifications are best-effort after the payment lifecycle operation has committed; failures are logged and do not roll back a verified payment or uploaded receipt.

## API

- `GET /api/notifications?limit=50&unread=true`: returns only the authenticated user's notifications and unread count.
- `PATCH /api/notifications`: marks all of the authenticated user's unread notifications as read.
- `PATCH /api/notifications/:notificationId`: marks one notification as read only if it belongs to the authenticated user.

The API never accepts a recipient ID from the browser. Every query derives the recipient from the authenticated session. Notifications are not publicly enumerable.

## Current boundary

This is an in-app inbox, not a push or email delivery service. Browser push, mobile push, SMS and external email delivery require separate provider integrations, delivery retries, monitoring and consent controls.

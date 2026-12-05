# In-app notifications

## Scope

The authenticated notification inbox is available to travellers at **Notifications** in the public navigation and to property teams from **Workspace → Notifications**. It currently records booking-created events for:

- The guest who made the booking, with a link to their bookings.
- Active tenant owners.
- Active property managers, booking managers and receptionists assigned to the property.

Notifications are created in the same MongoDB transaction as the inventory reservation and booking. A failed booking therefore cannot leave behind a false notification. A unique recipient-scoped event key prevents duplicate booking notifications when transaction callbacks are retried.

## API

- `GET /api/notifications?limit=50&unread=true`: returns only the authenticated user's notifications and unread count.
- `PATCH /api/notifications`: marks all of the authenticated user's unread notifications as read.
- `PATCH /api/notifications/:notificationId`: marks one notification as read only if it belongs to the authenticated user.

The API never accepts a recipient ID from the browser. Every query derives the recipient from the authenticated session. Notifications are not publicly enumerable.

## Current boundary

This is an in-app inbox, not a push or email delivery service. Booking-created is the first event wired end-to-end. Payment updates, message notifications, browser push, mobile push, SMS and email delivery require their own event integrations and, for external delivery, provider credentials and consent controls.

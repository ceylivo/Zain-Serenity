# Message and payment notification events

## In-app event delivery

The authenticated notification inbox now receives:
- Booking-created alerts for the guest and relevant property team (booking and notification are committed in the same inventory transaction).
- Message-received alerts for the opposite side of a guest/property conversation. Conversation, message and notifications commit in one MongoDB transaction. Message text is not copied into notification content.
- Manual payment status updates for the guest after staff verification. Notifications use an idempotent status-specific event key.
- Payment-proof-submitted alerts for active tenant owners and property-scoped payment/operations roles after a guest uploads a receipt. The receipt response remains successful if notification delivery fails.

Staff message notifications include a property/conversation deep link. The workspace inbox reads tenant, property and conversation query parameters so the alert opens the correct thread.

## Privacy and reliability

Every notification is recipient-scoped. The browser never supplies the recipient user ID. Message notification payloads contain generic copy rather than the message body. Notification destinations are internal paths. Event keys prevent duplicate alerts on retried message/payment operations.

Payment notifications are best-effort after the underlying payment lifecycle service has committed; a notification persistence problem is logged and does not roll back a verified payment or receipt upload. Booking and message notifications are written in their source transaction.

## External delivery

These are in-app alerts only. Browser/mobile push, SMS and external email delivery remain separate integrations and require provider setup, consent, delivery retry policy and operational monitoring. OTA/channel-manager integrations remain excluded as requested because they require partner access and budget.


Per-message read receipts and per-conversation unread counts are documented in [Message read receipts](MESSAGE_READ_RECEIPTS.md).

# Message read receipts

Guest and property-team conversations now support per-message read state without a realtime or paid messaging provider.

- `readAtGuest` records when the guest has viewed a staff message.
- `readAtStaff` records when property staff has viewed a guest message.
- Guest message reads are scoped to conversations owned by the signed-in guest for the current property.
- Staff can mark one property-scoped conversation as read using `PATCH` with `action: "mark_read"`. This requires message-read permission, not reply permission.
- The workspace inbox returns per-conversation unread counts, displays unread badges, and marks the selected thread read. Polling refreshes the unread state for incoming messages.
- Both sides see a read receipt on their own sent messages after the other side opens the conversation.

Read markers are monotonic timestamps and do not alter message content or conversation status. The database has compound indexes for staff/guest unread queries. This remains in-app polling; realtime sockets, push, attachments and provider-based delivery remain separate.

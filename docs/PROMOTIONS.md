# Property promotions and coupon codes

## What is included

The promotion engine is property-scoped and tenant-isolated. Owners and property managers can create campaigns from **Workspace → Promotions**. Campaigns support:

- Unique uppercase coupon codes per property.
- Percentage discounts or fixed-amount discounts.
- Optional maximum discount and minimum eligible stay subtotal.
- Start/end timestamps and optional total redemption limits.
- Optional room-type and rate-plan allow-lists through the API.
- Active, paused and archived campaign states.
- Audit events for campaign creation and status changes.
- Redemption snapshots linked to the booking and guest.

## Booking and money rules

The browser sends only a coupon code. The server loads the campaign inside the resolved tenant/property scope, validates its state, schedule, currency, eligible room/rate plan and redemption limit, and calculates the discount in integer currency minor units.

Discount is applied to the pre-tax stay subtotal; tax is calculated on the discounted subtotal. The booking stores the original subtotal, discount, tax, final total, promotion ID and code. The campaign redemption counter and redemption record are written in the same MongoDB transaction as the inventory reservation and booking. If inventory cannot be reserved, the transaction rolls back the redemption as well.

The campaign's total redemption limit is enforced with a conditional atomic update. Duplicate campaign codes are rejected by a tenant/property unique index. A promotion cannot create a zero-value booking until a dedicated no-charge reservation and payment lifecycle is implemented.

## API

Base path:

`/api/tenants/:tenantSlug/properties/:propertySlug/promotions`

- `GET`: list the latest 100 campaigns for the selected property.
- `POST`: create a campaign. Requires `promotion:manage`.
- `PATCH`: change a campaign to `active`, `paused` or `archived`. Requires `promotion:manage`.

Campaign management is restricted to tenant owners and property managers. Every read and mutation includes tenant and property filters. Eligible room and rate-plan IDs are checked against the same tenant/property before persistence.

## Operational boundaries

- Redemption counts represent successful booking creation, not eventual check-in. Cancellation does not automatically restore a redemption.
- Automated stacking of multiple coupons, loyalty points, gift cards, channel-manager promotions and first-booking-only rules are not included.
- The current workspace form creates property-wide campaigns. Room/rate-plan targeting is available through the API and can be surfaced in a later UI iteration.
- The feature requires MongoDB transaction support (replica set or sharded cluster), matching the booking/inventory foundation.
- No paid external provider is required.

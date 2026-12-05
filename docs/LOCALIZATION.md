# English and Urdu localization

## Implemented foundation

The application includes a cookie-persisted English/Urdu locale provider and an accessible language selector in the public header and property workspace. Switching locale updates the document language and LTR/RTL direction. The locale cookie is retained for one year.

## Localized guest-facing surfaces

- Public navigation, account actions and footer navigation.
- Property discovery directory: search labels, dates, guest count, availability guidance, listing actions, empty states and owner call-to-action.
- Property detail: traveller language preference takes precedence; when no preference is saved, the property's configured locale is used. Room/rate labels, room gallery, save-stay action, host messaging, location map and verified-review form support Urdu.
- Traveller help centre.
- Guest and property-team notification inbox, including booking-created alert copy.
- Booking and payment flow: room/rate selection, dates, occupancy, promotion code, availability, payment methods, receipt upload and booking feedback.
- Guest booking history: filters, statuses, payment summaries, cancellation copy and localized currency/date formatting.
- Saved stays/wishlist: loading, empty state, removal action and navigation.
- Urdu uses RTL layout direction and an Urdu-capable system font fallback; no paid translation service is required.

## Current boundaries

This is a substantial bilingual guest-experience pass, not yet full-platform localization. Many property operations screens and their forms/tables, staff management, financial reconciliation/refunds, reviews moderation, transactional email templates, legal pages and some authentication flows still contain English-only copy. Property and tenant locale defaults are not yet synchronized automatically across every route; the property detail page uses the saved traveller preference first and falls back to the property's configured locale.

No external translation provider, push, SMS or email delivery provider is required for the in-app bilingual experience. Any external delivery channel still needs its own provider setup, consent and delivery tests.

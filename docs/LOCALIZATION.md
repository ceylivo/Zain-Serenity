# English and Urdu traveller localization

## Current implementation

The platform now has a cookie-persisted English/Urdu locale provider. The public header and property workspace expose a language selector. Locale changes update the document language and switch the document direction between LTR and RTL.

The first translated traveller surfaces are:
- Public navigation and account actions.
- Property workspace navigation labels and descriptions.
- Traveller help centre.
- Guest/property notification inbox, including booking-created event copy.
- Guest booking and payment flow, including room selection, stay dates, occupancy, promotion codes, payment methods and receipt submission.
- Guest booking history, status filters, payment summaries, cancellation actions and localized date/currency formatting.
- Shared date formatting in the notification inbox.

Urdu typography uses a system-font fallback stack and RTL direction rules. No paid translation provider or external localization service is required.

## Scope and remaining localization work

Property and tenant records already store a default locale, but locale inheritance from the current property/tenant into the cookie is not wired yet. The remaining hard-coded copy across booking checkout, booking history, property listings, workspace operations, staff, payments, reviews, forms, emails and transactional templates still needs a page-by-page translation pass. This is a bilingual foundation and core traveller-surface pass—not a claim that every string in the product has been translated.

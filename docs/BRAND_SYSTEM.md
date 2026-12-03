# Zain Serenity brand system

## Positioning
**Zain Serenity** is a hospitality platform for property discovery, direct reservations and property operations. It is not a single resort or a single-tenant admin panel.

## Identity
- Primary mark: `/brand/zain-serenity-mark.svg`
- Horizontal wordmark: `/brand/zain-serenity-logo.svg`
- Social sharing artwork: `/brand/zain-serenity-social.svg`
- Clear-space: keep at least the width of the mark's inner arch around the symbol.
- Use the horizontal wordmark on light surfaces; use the standalone mark where space is limited.

## Colour tokens
| Token | Light | Dark | Purpose |
|---|---|---|---|
| Background | `#F7F8F6` | `#101918` | App canvas |
| Surface | `#FFFFFF` | `#172321` | Cards and navigation |
| Surface muted | `#F0F2EE` | `#202E2B` | Secondary panels |
| Foreground | `#172624` | `#EDF2ED` | Main text |
| Muted | `#687773` | `#A3B1AA` | Supporting text |
| Brand | `#173936` | `#D9E7DF` | Brand identity |
| Accent | `#B48B50` | `#D1AD73` | Premium accent and focus |

## Typography
Use a restrained sans-serif for product UI, clear hierarchy, generous line-height and a serif italic accent only for editorial hero emphasis. Avoid decorative script fonts in product navigation.

## Interaction principles
- Light and dark modes must retain readable contrast and visible focus states.
- Navigation must distinguish public discovery from authenticated property operations.
- Workspace navigation is role-aware at the route/data layer; visual hiding is not authorization.
- Use clear empty, loading, success and error states.
- Respect reduced-motion preferences and keyboard navigation.

## Product navigation
Public: Home, Explore stays, About, Contact, Sign in, For properties.
Workspace: Overview, Setup, Team & access, Bookings, Room timeline, Inventory & rates, Housekeeping, Maintenance, Payments, Reconciliation, Refunds, Payment settings.

## Implementation
Theme values live in `src/app/globals.css`. Persistent theme preference and controls live in `src/components/ThemeProvider.tsx` and `src/components/ThemeToggle.tsx`.

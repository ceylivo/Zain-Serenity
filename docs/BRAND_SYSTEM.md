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
| Background | `#F6F7FB` | `#0B1020` | App canvas |
| Surface | `#FFFFFF` | `#121A2D` | Cards and navigation |
| Surface muted | `#EEF0F8` | `#1A2540` | Secondary panels |
| Foreground | `#171A2B` | `#F2F4FF` | Main text |
| Muted | `#697087` | `#A2ACC6` | Supporting text |
| Brand | `#171A35` | `#E9EAFF` | Brand identity |
| Accent | `#5B5CE2` | `#9293FF` | Premium accent and focus |
| Border | `#E2E5EF` | `#293653` | Dividers and controls |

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


## Experience implementation notes

- Use the public property room gallery for all images attached to a room type. The owner uploads JPEG, PNG or WebP files (5 MB each, up to 20 photos per room category); the gallery supports previous/next controls and thumbnails.
- Room photo uploads use tenant/property-scoped inventory permissions and private server credentials. Never expose Cloudinary API secrets to the browser.
- The guided owner handbook is available at `/workspace/guide`; keep its language aligned with the actual route catalogue and workflow limitations.
- Wide workspace pages should use the full available canvas after the fixed navigation rail. Public property details can expand up to the large-screen content rail.
- Keep animation purposeful and reduced-motion friendly. Do not add ambient motion to every component.

# Zain Serenity experience system

## Product character

Zain Serenity is a hospitality marketplace and operating system. The public experience should feel like discovering a considered place to stay; the workspace should feel like a calm, capable front desk; the platform console should feel like a trustworthy network operator's control room.

The visual language is not copied from VESTIOR. It borrows the reference's editorial confidence, strong photography, intentional whitespace, clear product hierarchy and polished interaction details, then translates those qualities into hospitality.

## Design tokens

| Role | Light | Dark |
|---|---|---|
| Canvas | `#F4F7F5` | `#0C1718` |
| Surface | `#FFFFFF` | `#132324` |
| Secondary surface | `#E9F0ED` | `#1A3030` |
| Main text | `#142B2A` | `#ECF3EF` |
| Supporting text | `#657773` | `#A5B8B0` |
| Brand / action | `#245A56` | `#A7D8C9` |
| Accent | `#B58A54` | `#D8B77C` |
| Border | `#DCE6E1` | `#2A4441` |

## Typography

- UI, navigation, tables and forms: Manrope, variable `--font-ui`.
- Editorial headlines and selected guest-facing emphasis: Playfair Display, variable `--font-editorial`.
- Use sentence case, readable line lengths and tabular numerals for financial and operational data.
- Do not use the editorial face for dense tables, controls or navigation.

## Layout

- Public pages: full-width canvas with content rails that expand fluidly on large displays; photography and search are allowed to break out of the content rail.
- Workspace: fixed navigation on wide screens, full-bleed content canvas, collapsible mobile navigation and a consistent page header.
- Platform control: same canvas and typography, with higher information density and clear separation between aggregate platform data and tenant-private records.
- Use cards only when grouping related tasks or data. Avoid turning every paragraph into a card.

## Motion and feedback

- Motion communicates hierarchy, navigation, image changes, progress or confirmation.
- Prefer one orchestrated entrance per page over repeated generic scroll animations.
- Keep transitions short and purposeful; respect `prefers-reduced-motion`.
- Every mutation needs a clear pending state, success confirmation and actionable error.
- Empty states explain the next useful action.

## Responsive and accessibility contract

- No horizontal overflow at 320px, 768px, 1440px and ultrawide widths.
- Interactive targets remain comfortable on touch screens.
- Keyboard focus is visible; controls have labels; images have meaningful alt text.
- Dark mode must use semantic tokens rather than hard-coded light backgrounds and text.
- Public property pages and room galleries must remain legible in both themes.

## Reference translation

VESTIOR's editorial storefront is a quality reference for photography, typography hierarchy, product storytelling and interaction finish. Its fashion-specific visual motifs are not reused. Anthropic's Frontend Design skill is used as a process reference: brief-led design, deliberate type and palette choices, plan-before-code, and a final critique against generic template patterns.

## Quality gate

Before a page is considered complete, review:
1. first-screen hierarchy and primary task clarity;
2. light and dark themes;
3. phone, tablet, desktop and ultrawide layouts;
4. loading, empty, error and success states;
5. keyboard navigation and reduced motion;
6. real data, image loading and broken-image fallbacks;
7. actual end-to-end workflow behaviour.

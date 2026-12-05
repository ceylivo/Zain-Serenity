# Zain Serenity experience system

## Product character

Zain Serenity is a hospitality marketplace and operating system. The public experience should feel like discovering a considered place to stay; the workspace should feel like a calm, capable front desk; the platform console should feel like a trustworthy network operator's control room.

The visual language is hospitality-first: editorial photography, clear task hierarchy, deliberate whitespace, calm glass surfaces and a purple-indigo identity. It should not feel like a generic admin template or stretch its content across an ultrawide display.

## Design tokens

| Role | Light | Dark |
|---|---|---|
| Canvas | `#F6F7FB` | `#0B1020` |
| Surface | `#FFFFFF` | `#121A2D` |
| Secondary surface | `#EEF0F8` | `#1A2540` |
| Main text | `#171A2B` | `#F2F4FF` |
| Supporting text | `#697087` | `#A2ACC6` |
| Brand / action | `#5B5CE2` | `#9293FF` |
| Strong brand | `#171A35` | `#E9EAFF` |
| Border | `#E2E5EF` | `#293653` |

Success, warning and danger colours remain semantic status signals. They must not be repurposed as brand banners.

## Typography

- UI, navigation, tables and forms: Outfit, variable `--font-ui`.
- Editorial headlines and selected guest-facing emphasis: DM Serif Display, variable `--font-editorial`.
- Use sentence case, readable line lengths and tabular numerals for financial and operational data.
- Do not use the editorial face for dense tables, controls or navigation.

## Layout

- Public pages: centered content rails with a maximum readable measure; photography and hero backgrounds may span the canvas, but body content must not become edge-to-edge.
- Workspace: fixed navigation on wide screens, a centered content measure inside the available canvas, collapsible mobile navigation and a consistent page header.
- At 2K, 4K and 8K widths, increase the content measure gradually and cap it rather than scaling it to the full viewport.
- Platform control: same canvas and typography, with higher information density and clear separation between aggregate platform data and tenant-private records.
- Use cards only when grouping related tasks or data. Avoid turning every paragraph into a card.

## Motion and feedback

- Motion communicates hierarchy, navigation, image changes, progress or confirmation.
- Prefer one orchestrated entrance per page over repeated generic scroll animations.
- Keep transitions short and purposeful; respect `prefers-reduced-motion`.
- Ambient motion must be subtle and decorative, never block reading or controls.
- Every mutation needs a clear pending state, success confirmation and actionable error.
- Empty states explain the next useful action.

## Responsive and accessibility contract

- No horizontal overflow at 320px, 768px, 1440px and ultrawide widths.
- Interactive targets remain comfortable on touch screens.
- Keyboard focus is visible; controls have labels; images have meaningful alt text.
- Dark mode must use semantic tokens rather than hard-coded light backgrounds and text.
- Public property pages and room galleries must remain legible in both themes.
- Respect reduced-motion preferences and do not use animation as the only way to communicate status.

## Quality gate

Before a page is considered complete, review:
1. first-screen hierarchy and primary task clarity;
2. light and dark themes;
3. phone, tablet, desktop and ultrawide layouts;
4. loading, empty, error and success states;
5. keyboard navigation and reduced motion;
6. real data, image loading and broken-image fallbacks;
7. actual end-to-end workflow behaviour.

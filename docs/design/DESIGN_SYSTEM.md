# Olivia Market — Design System

> Owner: UI/UX. Source of truth for visual language, tokens and component specs.
> Tokens live in `packages/design-tokens` (`@olivia/design-tokens`). Pages: `PAGES.md`. Flows & copy: `USER_FLOWS.md`. Performance: `PERFORMANCE_UX.md`.

---

## 1. Principles

1. **Harvest, not hype.** Premium Mediterranean feel: warm parchment canvas, deep olive ink, a single gold accent. Product photography carries the color; UI chrome stays quiet.
2. **Provenance first.** Origin (`product.origin`), vendor name and rating appear wherever a product appears. Trust beats urgency — no fake countdowns or scarcity.
3. **One primary action per view.** Primary (olive) button = the next step. Gold accent = promotional/hero moments only (max one per viewport).
4. **Fast by feel.** Skeletons match final layout, cart updates are optimistic, images never shift layout (see `PERFORMANCE_UX.md`).
5. **Accessible by default.** WCAG 2.1 AA in both themes, keyboard-complete, 44px touch targets, reduced-motion respected. Tokens are pre-verified; don't invent colors.
6. **Three apps, one system.** Storefront (expressive: Fraunces headings, generous space), Vendor portal and Admin (dense: Inter only, compact tables). Same tokens, different density.

---

## 2. Setup

### 2.1 Install & wire up (apps/web)

```jsonc
// apps/web/package.json
"dependencies": { "@olivia/design-tokens": "*" }
```

```ts
// apps/web/tailwind.config.ts
import type { Config } from 'tailwindcss';
import oliviaPreset from '@olivia/design-tokens/tailwind-preset';

export default {
  presets: [oliviaPreset],
  content: ['./src/**/*.{ts,tsx,mdx}', './app/**/*.{ts,tsx,mdx}'],
} satisfies Config;
```

```css
/* apps/web/src/app/globals.css */
@import '@olivia/design-tokens/tokens.css';
@tailwind base;
@tailwind components;
@tailwind utilities;

@layer base {
  html { @apply bg-canvas text-fg font-sans antialiased; text-rendering: optimizeLegibility; }
  h1, h2 { @apply font-display; font-optical-sizing: auto; }
  :focus-visible { @apply outline-none ring-2 ring-ring ring-offset-2 ring-offset-canvas; }
  ::selection { @apply bg-accent/40 text-fg; }
}
```

```tsx
// apps/web/src/app/layout.tsx — fonts via next/font (self-hosted, no layout shift)
import { Fraunces, Inter } from 'next/font/google';
const display = Fraunces({ subsets: ['latin'], variable: '--font-display', axes: ['opsz', 'SOFT'], display: 'swap' });
const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
```

**Fonts to load:** `Fraunces` (variable; weights 400–700, axes `opsz`, `SOFT`) and `Inter` (variable; 400–700). Both from Google Fonts via `next/font/google`. No other webfonts.

### 2.2 Theming
- `<html>` with no attribute → follows OS (`prefers-color-scheme`).
- `<html data-theme="light|dark">` → forced. The attribute **must** be on `<html>` (shadow tokens resolve at root).
- Theme toggle (account menu + footer): "System / Light / Dark", persisted in `localStorage('olivia-theme')`; apply with a tiny inline `<script>` in `<head>` before paint to avoid flash.
- Components should use semantic classes (`bg-surface`, `text-fg-muted`) and almost never need `dark:`.

---

## 3. Tokens

All tokens are in `packages/design-tokens/index.js` (JS), mirrored to CSS vars in `tokens.css`, and exposed as Tailwind classes by `tailwind-preset.js`.

### 3.1 Palette (raw — for illustration, charts, decoration)

| Scale | Role | Key steps |
|---|---|---|
| `olive-50…950` | Brand primary (deep olive) | 700 `#4b582a` (primary light), 300 `#b8c487` (primary dark) |
| `gold-50…950` | Oil-gold accent | 400 `#e5b02e` (accent), 600 `#b97212` (stars), 700 `#985213` (focus light) |
| `terracotta-50…950` | Sale, alerts, destructive | 700 `#9c412a` (sale/danger light), 400 `#df8c76` (dark) |
| `stone-50…950` | Warm neutral greys | 900 text, 600 muted, 200 dividers |
| `cream-50…400` | Parchment backgrounds | 100 `#fbf8f1` canvas, 200 `#f4eee0` bands |
| `aegean-*` | Info only | 600 `#2a6587` |
| `leaf-*` | Success only | 600 `#2e7d4d` |

Rule: raw palette classes (`bg-olive-700`) are allowed only for decoration that doesn't carry text, charts, and marketing illustrations. **All text/bg must use semantic tokens.**

### 3.2 Semantic colors

CSS var `--color-<name>` holds RGB channels → use `rgb(var(--color-fg))` in raw CSS. Tailwind: `bg-<name>`, `text-<name>`, `border-<name>`, with opacity `bg-primary/10`.

| Token (Tailwind) | Use | Light | Dark |
|---|---|---|---|
| `canvas` | Page background | cream-100 `#fbf8f1` | `#12150c` |
| `canvas-subtle` | Alternating bands, footer | `#f4eee0` | `#181c10` |
| `surface` | Cards, inputs, menus, table body | `#ffffff` | `#1c2114` |
| `surface-raised` | Modals, popovers, drawers | `#ffffff` | `#252b1a` |
| `surface-sunken` | Wells, table header, skeleton base | `#f6f1e4` | `#0e110a` |
| `overlay` | Scrim, always with alpha: `bg-overlay/60` | olive-950 | black |
| `fg` | Primary text | stone-900 | `#f3efe4` |
| `fg-muted` | Secondary text, meta, labels-helper | stone-600 | `#c9c3b5` |
| `fg-subtle` | Placeholder, captions, disabled text\* | `#6e6862` | `#a39d90` |
| `fg-inverse` | Text on `bg-fg` (tooltips) | cream-50 | stone-900 |
| `line` | Decorative dividers, card borders | stone-200 | `#323a24` |
| `line-strong` | Form control borders (≥3:1) | `#8a837c` | `#7b8068` |
| `primary` / `-hover` / `-active` | Primary buttons, active nav, selected | olive-700/800/900 | olive-300/200/100 |
| `primary-fg` | Text on primary | white | olive-950 |
| `primary-subtle` / `primary-subtle-fg` | Selected chip, active sidebar item | olive-100 / olive-800 | `#2c3519` / olive-200 |
| `accent` / `-hover` / `-fg` | Gold CTA (hero, "Sell with us"), highlights | gold-400/300, text olive-950 | same |
| `accent-subtle` / `accent-subtle-fg` | "Featured", "Gift idea" badges | gold-50 / gold-800 | `#33280c` / gold-200 |
| `sale` / `sale-fg` | Sale badge bg/text | terracotta-700 / white | terracotta-400 / olive-950 |
| `sale-text` | Sale price | terracotta-700 | terracotta-400 |
| `success` / `-fg` / `-subtle` / `-text` | Paid, delivered, in-stock | leaf-* | leaf-* |
| `warning` / `-fg` / `-subtle` / `-text` | Low stock, pending | gold-600… | gold-300… |
| `danger` / `-hover` / `-fg` / `-subtle` / `-text` | Errors, destructive | terracotta-700… | terracotta-400… |
| `info` / `-fg` / `-subtle` / `-text` | Neutral notices | aegean-* | aegean-* |
| `link` / `link-hover` | Inline links | olive-700/900 | olive-300/200 |
| `rating` | Star fill | gold-600 | gold-400 |
| `ring` | Focus ring | gold-700 | gold-400 |

\* Disabled controls are exempt from contrast rules, but we still use `fg-subtle` (≥4.5:1) so disabled labels stay readable.

#### Verified contrast (WCAG 2.1 AA) — sample of 140+ checked pairs

All semantic text tokens were checked against `canvas`, `canvas-subtle`, `surface`, `surface-raised`, `surface-sunken` (≥4.5:1), each `*-fg` on its solid, each `*-text` on its `*-subtle`, and non-text (`line-strong`, `ring`, `rating`, solids) at ≥3:1. 0 failures.

| Pair | Light | Dark |
|---|---|---|
| fg / canvas | 16.49 | 16.06 |
| fg-muted / canvas | 7.18 | 10.50 |
| fg-subtle / surface-sunken (worst case) | 4.88 | 7.05 |
| link / canvas | 7.26 | 9.91 |
| primary-fg / primary | 7.70 | 8.88 |
| accent-fg / accent | 8.32 | 8.32 |
| sale-fg / sale | 6.56 | 6.41 |
| sale-text / surface | 6.56 | 6.38 |
| danger-text / danger-subtle | 7.60 | 8.63 |
| success-text / success-subtle | 8.31 | 7.66 |
| warning-text / warning-subtle | 9.42 | 10.73 |
| info-text / info-subtle | 8.66 | 7.21 |
| primary-subtle-fg / primary-subtle | 8.34 | 9.04 |
| line-strong / surface (UI 3:1) | 3.74 | 4.02 |
| ring / canvas (UI 3:1) | 5.57 | 9.30 |
| rating / surface (UI 3:1) | 3.83 | 8.29 |

Do-not-use combos: gold text on cream/white (fails), `fg-subtle` on `primary-subtle` for body copy (use `primary-subtle-fg`), white text on `accent` (fails — always `accent-fg`), `warning` solid as text color (use `warning-text`).

### 3.3 Typography

| Family | Tailwind | Use |
|---|---|---|
| **Fraunces** (serif, variable `opsz`/`SOFT`) | `font-display` | Storefront H1/H2, hero, product title on PDP, price on PDP, section titles. Never below 20px. Not used in dashboards except page H1. |
| **Inter** | `font-sans` (default) | Everything else. Use `tabular-nums` for prices, quantities, tables. |

| Class | Size / line-height | Use |
|---|---|---|
| `text-display-xl` | 44→76px fluid / 1.0 | Home hero |
| `text-display-lg` | 40→60px / 1.05 | Landing heroes ("Sell with us") |
| `text-display-md` | 34→48px / 1.1 | Page H1 (category, vendor store) |
| `text-display-sm` | 28→36px / 1.15 | H2 sections, PDP title |
| `text-3xl` / `text-2xl` | 30 / 24px | Dashboard H1 / card titles in marketing |
| `text-xl` | 20/28 | H3, Modal title |
| `text-lg` | 18/28 | H4, PDP price (sans fallback), lead paragraph |
| `text-base` | 16/24 | Body. **Minimum for inputs on mobile** (prevents iOS zoom). |
| `text-sm` | 14/20 | Secondary text, table cells, buttons (sm/md) |
| `text-xs` | 12/16 | Meta, captions, helper text |
| `text-2xs` | 11/16 | Uppercase badges only |

Semantic shortcuts are exported in `typography.styles` (e.g. `overline = 'text-xs font-semibold uppercase tracking-[0.12em] text-fg-muted'`). Max line length for prose: `max-w-prose` (42rem ≈ 70ch).

### 3.4 Spacing & layout
- Base 4px scale (Tailwind default) + `4.5, 13, 15, 18, 22, 30`.
- Semantic: `px-gutter` (16px), `min-h-touch`/`min-w-touch` (44px), `h-header` (64px) / `h-header-mobile` (56px), `w-sidebar` (256px), `w-sidebar-collapsed` (72px), `w-filter` (264px), `w-drawer`/`max-w-drawer` (416px).
- Containers: `max-w-content` (1280px, storefront), `max-w-wide` (1440px, dashboards), `max-w-narrow` (768px, checkout/account forms), `max-w-prose`, `max-w-form` (480px, auth).
- Page container: `mx-auto w-full max-w-content px-4 md:px-6 lg:px-8`.
- Section rhythm: `py-12 md:py-16 lg:py-20` storefront; `space-y-6` dashboards.
- Grid: 4 cols < md, 8 cols md, 12 cols lg+; gutters `gap-4 md:gap-6`.

### 3.5 Radii, shadows, elevation

| Radius | Value | Use |
|---|---|---|
| `rounded-sm` | 4px | Badges, checkbox, tags |
| `rounded-md` | 8px | Buttons, inputs, selects, small cards |
| `rounded-lg` | 12px | Cards, ProductCard image, dropdowns |
| `rounded-xl` | 16px | Modals, drawers (inner edge), toasts |
| `rounded-2xl` | 24px | Hero media, marketing panels |
| `rounded-pill` | 9999px | Chips, pills, avatar, qty stepper |

> Note: the preset intentionally redefines `sm/md/lg/xl/2xl` radii (one step larger than Tailwind defaults).

| Shadow | Use |
|---|---|
| `shadow-xs` | Inputs (optional), table rows hover |
| `shadow-sm` (`shadow`) | Cards at rest |
| `shadow-md` | Card hover, dropdowns, search suggest |
| `shadow-lg` | Popovers, sticky add-to-cart bar, toasts |
| `shadow-xl` | Modals, drawers |
| `shadow-focus` | Focus ring as a shadow when `ring-*` can't be used |

Shadows are olive-tinted in light, black in dark (`--shadow-color`). In dark mode prefer border `border-line` + lighter surface (`surface-raised`) to signal elevation.

### 3.6 Z-index (`z-<name>`)
`base 0 · raised 10 · dropdown 1000 · sticky 1100 · header 1200 · overlay 1300 · drawer 1400 · modal 1500 · popover 1600 · toast 1700 · tooltip 1800 · skipLink 1900`. Never use arbitrary z-values.

### 3.7 Motion

| Token | Value | Use |
|---|---|---|
| `duration-fast` | 120ms | Hover/press color, icon swaps |
| `duration-base` (default) | 200ms | Dropdowns, tooltips, tabs indicator, accordion |
| `duration-slow` | 320ms | Drawers, modals, toasts in |
| `duration-slower` | 480ms | Page-level reveals (marketing only) |
| `ease-standard` (default) | `cubic-bezier(0.2,0,0,1)` | Most transitions |
| `ease-enter` / `ease-exit` | decel / accel | Elements appearing / leaving |
| `ease-emphasized` | `cubic-bezier(0.05,0.7,0.1,1)` | Drawer & sheet slide-in |
| `ease-spring` | overshoot | Cart count badge bump only |

Animations: `animate-fade-in`, `animate-scale-in` (modal/popover), `animate-slide-in-right` (cart drawer), `animate-slide-in-left` (mobile nav), `animate-slide-in-up` (mobile sheets), `animate-toast-in`, `animate-shimmer` (skeletons), `animate-bump` (cart badge).

**Reduced motion:** `tokens.css` collapses all `--duration-*` to 0.01ms under `prefers-reduced-motion: reduce`, so all token-based transitions/animations become instant. Additionally: wrap `animate-shimmer`, parallax, autoplaying carousels in `motion-safe:`; never auto-advance carousels when reduced motion is on.

### 3.8 Breakpoints (mobile-first, min-width)
`sm 640 · md 768 · lg 1024 · xl 1280 · 2xl 1536`. Design targets: 360/390 (phone), 768 (tablet portrait), 1024 (tablet landscape / small laptop), 1280 (desktop), 1440+ (wide).

### 3.9 Iconography & imagery
- Icons: **lucide-react**, 1.5px stroke, sizes 16 (`size-4`, inline/dense), 20 (`size-5`, default), 24 (`size-6`, nav). Icons inherit `currentColor`. Decorative icons `aria-hidden="true"`; icon-only buttons need `aria-label`.
- Product photos: aspect `aspect-product` (4:5), `object-cover`, `bg-surface-sunken` placeholder. Category tiles `aspect-category` (3:2). Vendor banner `aspect-banner` (4:1, 3:1 on mobile via `aspect-[3/1]`). Logos/avatars `aspect-square rounded-pill`.
- Illustration style for empty states: single-color line drawings in `olive-300`/`olive-700` (olive branch, oil bottle, crate), max 160px.

---

## 4. Accessibility rules (non-negotiable)

1. **Focus visible**: every interactive element shows `ring-2 ring-ring ring-offset-2 ring-offset-{canvas|surface}` on `:focus-visible`. Never `outline-none` without a replacement. Offset color must equal the background the element sits on (`ring-offset-surface` inside cards/modals).
2. **Keyboard**: all functionality operable by keyboard; tab order = visual order; no positive `tabIndex`. Escape closes overlays; focus returns to the trigger.
3. **Skip link**: first focusable element: "Skip to main content" → `#main` (`sr-only focus:not-sr-only z-skipLink`).
4. **Touch targets**: ≥ 44×44px (`min-h-touch min-w-touch`) for all tap targets on touch layouts; icon buttons that look 32px get invisible padding (`p-2.5` + `-m-2.5`) to reach 44px. Spacing between adjacent targets ≥ 8px.
5. **Semantics**: native elements first (`button`, `a`, `input`, `select`, `dialog`-like via Radix). Links navigate, buttons act.
6. **ARIA patterns** (use Radix UI primitives / Headless UI which implement these): Dialog, Tabs, Menu, Combobox (search suggest), Listbox (Select), Disclosure, Toast (`role="status"`/`"alert"`), Breadcrumb (`nav aria-label="Breadcrumb"`, `aria-current="page"`).
7. **Forms**: visible `<label>` always (no placeholder-as-label); helper/error via `aria-describedby`; invalid fields `aria-invalid="true"`; on submit error focus the first invalid field and show an error summary for forms > 5 fields; required marked with `*` + `aria-required` and legend "* required".
8. **Color is never the only signal**: sale shows "Sale" text + strikethrough; stock status has icon + text; form errors have icon + text; charts have labels/patterns.
9. **Live regions**: cart count updates announce "Added Kalamata Olives 500g to cart. Cart has 3 items." via a polite live region; filter result counts announce "124 products".
10. **Images**: `alt` from `ProductImage.alt` (fallback: `${product.title} — ${variantName}`); decorative images `alt=""`.
11. **Reduced motion**: respected via tokens (§3.7). **Zoom**: layout works at 200% zoom and 320px width without horizontal scroll (except data tables, which scroll inside their container).
12. **Language & currency**: `<html lang="en">`; prices formatted with `Intl.NumberFormat('en-US', {style:'currency', currency:'USD'})` from cents; screen readers get "Was $24.00, now $18.00".

---

## 5. Components

Conventions: React + Tailwind, variants via `cva` (class-variance-authority), `cn()` = `clsx` + `tailwind-merge`. Interactive primitives from **Radix UI** (Dialog, DropdownMenu, Select, Tabs, Checkbox, Tooltip, Toast, Popover). Every component accepts `className`.

State matrix for all interactive components: **default · hover · focus-visible · active/pressed · disabled · loading (where relevant) · error (form)**.

### 5.1 Button

Base: `inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap select-none transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress`

| Variant | Classes | Use |
|---|---|---|
| `primary` | `bg-primary text-primary-fg hover:bg-primary-hover active:bg-primary-active` | Main action: Add to cart, Place order, Save |
| `accent` | `bg-accent text-accent-fg hover:bg-accent-hover shadow-sm` | Hero CTA, "Start selling" (max one per viewport) |
| `secondary` | `bg-surface text-fg border border-line-strong hover:bg-surface-sunken` | Secondary actions: Cancel, Back, Filters |
| `ghost` | `text-fg hover:bg-fg/5 active:bg-fg/10` | Toolbar/icon buttons, tertiary |
| `link` | `text-link underline underline-offset-4 decoration-1 hover:text-link-hover h-auto px-0` | Inline actions |
| `danger` | `bg-danger text-danger-fg hover:bg-danger-hover` | Delete, Refund, Suspend (always confirm) |
| `danger-ghost` | `text-danger-text hover:bg-danger-subtle` | Remove line item |

| Size | Classes | Notes |
|---|---|---|
| `sm` | `h-9 px-3 text-sm` (36px) | Dense dashboard toolbars/tables only; on touch layouts (< lg) use `md` or extend the hit area to 44px |
| `md` (default) | `h-11 px-4 text-sm` (44px) | Default everywhere |
| `lg` | `h-13 px-6 text-base` (52px) | PDP add to cart, checkout submit, hero |
| `icon` | `size-11 p-0` | Requires `aria-label` |
| `block` modifier | `w-full` | Mobile CTAs |

States: **loading** → keep width, replace leading icon with 16px spinner, `aria-busy="true"`, `disabled`, label stays ("Adding…" only for add-to-cart). **Pressed (toggle)** → `aria-pressed`, `bg-primary-subtle text-primary-subtle-fg`. Disabled buttons that block a step show a reason nearby (e.g. "Select a size").

### 5.2 Input / Textarea
- Field structure: `Label` (`text-sm font-medium text-fg`) → control → helper (`text-xs text-fg-muted`) or error (`text-xs text-danger-text` with `AlertCircle` 14px). Gap `space-y-1.5`.
- Control: `h-11 w-full rounded-md border border-line-strong bg-surface px-3 text-base sm:text-sm text-fg placeholder:text-fg-subtle shadow-xs transition-colors hover:border-fg-muted focus-visible:outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0`.
- Error: `border-danger aria-[invalid=true]:ring-danger` + message; Success (async validated, e.g. store slug available): `border-success` + check icon.
- Disabled: `disabled:bg-surface-sunken disabled:text-fg-subtle disabled:cursor-not-allowed`. Read-only: `bg-surface-sunken` no border change.
- Adornments: leading icon (`pl-10`, icon `left-3 size-5 text-fg-subtle`), prefix ("$" for price, `https://olivia.market/store/` for slug), trailing clear/visibility button (44px hit area).
- Money input: accept dollars, store cents; `inputMode="decimal"`, right-aligned `tabular-nums`.
- Textarea: `min-h-28 py-2.5 resize-y`, character counter `text-xs text-fg-subtle` right-aligned ("120/2000").

### 5.3 Select
- Native `<select>` for simple forms (country, sort on mobile); Radix Select (Listbox) for styled cases (sort desktop, variant picker fallback).
- Trigger mirrors Input styling + `ChevronDown` 16px right. Listbox: `bg-surface-raised border border-line rounded-lg shadow-md p-1 z-dropdown`, options `h-10 px-3 rounded-md text-sm data-[highlighted]:bg-primary-subtle data-[highlighted]:text-primary-subtle-fg`, selected shows `Check` icon. Keyboard: arrows, type-ahead, Enter, Esc.

### 5.4 Checkbox, Radio, Switch
- Checkbox: 20px box (`size-5 rounded-sm border border-line-strong bg-surface data-[state=checked]:bg-primary data-[state=checked]:border-primary text-primary-fg`), whole row (label) is the hit area `min-h-touch flex items-center gap-3`. Supports `indeterminate` (bulk select in tables).
- Radio: 20px circle, checked = 8px `bg-primary-fg` dot on `bg-primary`. Radio **cards** (shipping method, payout schedule): `rounded-lg border border-line p-4` → checked `border-primary ring-1 ring-primary bg-primary-subtle/40`.
- Switch: track `h-6 w-11 rounded-pill bg-line-strong data-[state=checked]:bg-primary`, thumb `size-5 bg-surface shadow-sm`. Label left, switch right. Use for instant-apply settings only (e.g. "Product visible").

### 5.5 Badge
`inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-xs font-medium` (uppercase variant: `text-2xs uppercase tracking-wider font-semibold`).

| Variant | Classes | Examples |
|---|---|---|
| `neutral` | `bg-surface-sunken text-fg-muted` | Draft, Archived |
| `primary` | `bg-primary-subtle text-primary-subtle-fg` | Organic, PDO, New |
| `accent` | `bg-accent-subtle text-accent-subtle-fg` | Featured, Gift idea |
| `sale` | `bg-sale text-sale-fg` | "−25%", "Sale" |
| `success` | `bg-success-subtle text-success-text` | Paid, Delivered, Approved, In stock |
| `warning` | `bg-warning-subtle text-warning-text` | Pending, Low stock (≤5), Processing |
| `danger` | `bg-danger-subtle text-danger-text` | Cancelled, Out of stock, Suspended, Blocked, Failed |
| `info` | `bg-info-subtle text-info-text` | Shipped, Partially shipped |

**Status → badge map** (use everywhere):
- Order: PENDING_PAYMENT warning "Awaiting payment" · PAID success "Paid" · PARTIALLY_SHIPPED info "Partially shipped" · SHIPPED info "Shipped" · DELIVERED success "Delivered" · CANCELLED neutral "Cancelled" · REFUNDED neutral "Refunded".
- VendorOrder: PENDING warning "New" · PROCESSING warning "Processing" · SHIPPED info · DELIVERED success · CANCELLED neutral.
- Vendor: PENDING warning "Pending review" · APPROVED success "Approved" · SUSPENDED danger "Suspended" · REJECTED danger "Rejected".
- Product: DRAFT neutral · ACTIVE success "Active" · ARCHIVED neutral · BLOCKED danger "Blocked".
- Payout: PENDING warning · PAID success · FAILED danger. Review: VISIBLE success · HIDDEN neutral.
- Counter badge (cart count): `min-w-5 h-5 rounded-pill bg-accent text-accent-fg text-2xs font-bold px-1` positioned `-top-1 -right-1`, `animate-bump` on change; "99+" cap.

### 5.6 Card
`rounded-lg border border-line bg-surface shadow-sm` · padding `p-4 md:p-6` · header `flex items-start justify-between gap-4 mb-4` (title `text-lg font-semibold`, optional action) · footer `border-t border-line pt-4 mt-4`. Interactive card (whole card is link): wrap content in single `<a>`, `hover:shadow-md hover:-translate-y-0.5 transition duration-base motion-reduce:hover:translate-y-0`, focus ring on the card.
Stat card (dashboards): label `text-sm text-fg-muted`, value `text-3xl font-semibold tabular-nums`, delta chip (`success-text` ▲ / `danger-text` ▼ with text "+12% vs prev. 30d"), optional sparkline (olive-500 line).

### 5.7 ProductCard
```
┌──────────────────────┐
│ [Sale −20%]      [♡] │  ← badges top-left (max 2), wishlist icon button top-right (44px)
│                      │
│     image 4:5        │  ← rounded-lg, bg-surface-sunken; 2nd image crossfade on hover (lg+, motion-safe)
│                      │
│ [+ Quick add] (lg hover / always visible as icon on touch)
└──────────────────────┘
 KALAMATA GROVES          ← vendor, overline style, link to store
 Kalamata PDO Olives      ← title, text-sm md:text-base font-medium, line-clamp-2, link to PDP
 Kalamata, Greece         ← origin, text-xs text-fg-muted with MapPin 12px
 ★★★★☆ 4.6 (128)          ← RatingStars sm
 $18.00  $24.00           ← PriceTag (from-price if multiple variants: "From $12.00")
```
- Whole card is NOT one link (contains buttons). Image + title are links to `/p/[slug]`; title link has `after:absolute after:inset-0` stretched-link trick, buttons `relative z-raised`.
- Quick add: if product has 1 active variant → adds directly (optimistic); else opens variant popover / mobile sheet.
- Out of stock (all variants stock 0): image `opacity-60`, badge danger "Sold out", quick add hidden.
- Sizes: grid card width 160–300px. Image `sizes` from `media.sizes.productCardGrid`. Compact variant (horizontal, 80px thumb) for search suggest, cart, "recently viewed".
- Skeleton: same box: image `aspect-product`, 3 text bars (40%, 90%, 30%).

### 5.8 PriceTag (with compare-at)
- Props: `priceCents`, `compareAtCents?`, `size: sm|md|lg`, `from?: boolean`.
- Sale when `compareAtCents > priceCents`: price `text-sale-text font-semibold`, compare-at `text-fg-muted line-through text-[0.875em]`, optional badge `−{round((1-p/c)*100)}%`.
- Regular: `text-fg font-semibold tabular-nums`.
- Sizes: sm `text-sm` (cards), md `text-lg`, lg `font-display text-3xl` (PDP).
- Screen reader: visually hidden "Sale price" / "Original price" labels (`<span class="sr-only">Original price</span><s>$24.00</s>`).
- Ranges: "From $12.00" when variants differ in price (cards), exact price on PDP after variant selection.

### 5.9 RatingStars
- Display: 5 stars, fill `text-rating`, empty `text-line-strong`; half stars via clip. Sizes sm 14px / md 16px / lg 20px. Followed by `4.6` (`font-medium`) and `(128)` (`text-fg-muted`), the count links to `#reviews` on PDP.
- Accessible: container `role="img" aria-label="Rated 4.6 out of 5, 128 reviews"`; stars `aria-hidden`.
- Input (write review): radio group of 5 stars, each 44px target, arrow keys change value, labels "1 star – Poor … 5 stars – Excellent", hover preview, required.
- 0 reviews: show "No reviews yet" `text-xs text-fg-muted` (no empty stars on cards).

### 5.10 Modal (Dialog) & Drawer (Sheet)
- **Modal**: Radix Dialog. Scrim `fixed inset-0 bg-overlay/60 backdrop-blur-[2px] z-overlay animate-fade-in`. Panel `fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-lg max-h-[85dvh] overflow-y-auto rounded-xl bg-surface-raised shadow-xl z-modal animate-scale-in`. Sizes: sm `max-w-sm` (confirm), md `max-w-lg` (forms), lg `max-w-3xl` (image editor). Header: title `text-xl font-semibold` + close icon button (top-right, `aria-label="Close"`). Footer: actions right-aligned, primary last; stacked full-width on < sm (primary first).
- On < sm, md/lg modals become bottom sheets: `inset-x-0 bottom-0 top-auto translate-none rounded-t-xl max-h-[90dvh] animate-slide-in-up`, with drag handle (decorative).
- **Drawer**: side panel `fixed inset-y-0 right-0 w-full sm:max-w-drawer bg-surface-raised shadow-xl z-drawer animate-slide-in-right` (cart, vendor order quick view), left variant for mobile nav & filters (`left-0 max-w-[22rem] animate-slide-in-left`). Header sticky, body scroll, footer sticky with primary action.
- Behavior: focus trapped, initial focus on first input or the close button (confirm dialogs: focus least-destructive action), Esc & scrim click close (except destructive-in-progress / unsaved changes → confirm), body scroll locked, focus returns to trigger. `aria-labelledby` title, `aria-describedby` description.
- Confirm dialog (destructive): title "Delete product?" body states consequence, buttons `secondary "Cancel"` + `danger "Delete product"` (verb + noun, never "OK").

### 5.11 Toast
- Radix Toast. Viewport `fixed z-toast bottom-4 inset-x-4 sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-96 flex flex-col gap-2` (top-center on mobile when a sticky bottom bar exists, e.g. PDP).
- Toast: `rounded-xl bg-surface-raised border border-line shadow-lg p-4 flex gap-3 animate-toast-in`, 4px left accent bar in variant color, icon 20px, title `text-sm font-semibold`, body `text-sm text-fg-muted`, optional action (`link` button, e.g. "View cart", "Undo"), close button.
- Variants: success (CheckCircle, `success`), error (XCircle, `danger`), warning (AlertTriangle, `warning`), info (Info, `info`), cart (product thumb 48px + "View cart" action).
- Timing: 5s default, 8s if has action, errors persist until dismissed. Pause on hover/focus. Max 3 visible; newest on top (bottom stack). Success/info `role="status"` (polite), error `role="alert"` (assertive).
- Do not toast what's already visible inline (form field errors). Copy in `USER_FLOWS.md §6`.

### 5.12 Tabs
- Radix Tabs. List `flex gap-6 border-b border-line overflow-x-auto scrollbar-none`; trigger `relative h-11 px-1 text-sm font-medium text-fg-muted hover:text-fg data-[state=active]:text-fg` with active indicator `after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-primary`. Counts as `Badge neutral` ("Reviews 128").
- Pill variant (filters inside dashboards): `rounded-pill bg-surface-sunken p-1`, trigger `rounded-pill px-3 h-9 data-[state=active]:bg-surface data-[state=active]:shadow-sm`.
- Keyboard: arrow keys move, Home/End, automatic activation. Use URL query (`?tab=reviews`) for deep-linkable tabs in dashboards.

### 5.13 Table (dashboards)
- Wrapper `rounded-lg border border-line bg-surface overflow-hidden`; scroll container `overflow-x-auto`; `<table class="w-full text-sm">`.
- Header `bg-surface-sunken text-xs font-semibold uppercase tracking-wide text-fg-muted h-10 px-4 text-left sticky top-0 z-raised`. Numeric columns `text-right tabular-nums`.
- Rows `h-14 border-t border-line hover:bg-surface-sunken/60`; selected `bg-primary-subtle/50`. Row click → detail only if a real link exists in the first column (keyboard accessible); don't make `<tr>` clickable alone.
- Toolbar above: search input (debounced 300ms), filter chips/status tabs, bulk-action bar replaces toolbar when rows selected ("3 selected · Archive · Delete").
- Sortable headers: `<button>` inside `<th aria-sort="ascending|descending|none">` with arrow icon.
- Columns: first column = thumbnail (40px) + primary text + secondary text stacked. Actions column = kebab `DropdownMenu` (`aria-label="Actions for {name}"`).
- Density: comfortable `h-14` (default), compact `h-10` (admin audit log).
- Responsive: < md, tables with > 4 columns switch to **stacked list cards** (each row = Card with key/value pairs); otherwise horizontal scroll with first column sticky (`sticky left-0 bg-surface`).
- States: loading = 8 skeleton rows; empty = EmptyState inside table body; error = inline Alert with Retry.

### 5.14 Pagination
- API returns `meta {page, limit, total, totalPages}`. Show "Showing 25–48 of 1,240" (`text-sm text-fg-muted`) + controls.
- Controls: `nav aria-label="Pagination"`; Prev / 1 … 4 **5** 6 … 52 / Next; buttons `size-11 rounded-md` (current: `bg-primary text-primary-fg aria-current="page"`). < sm: Prev · "Page 5 of 52" · Next only.
- All pages are links (`?page=n`, preserves filters) for SEO/crawlability on catalog; dashboards may use buttons.
- Catalog on mobile: "Load more" button (appends, keeps URL `?page=n` in sync, focus moves to first new item). Never infinite scroll without a footer escape.
- Limit selector (dashboards): 25 / 50 / 100.

### 5.15 Breadcrumbs
`nav aria-label="Breadcrumb"` > `ol flex flex-wrap items-center gap-1.5 text-sm text-fg-muted`, separator `ChevronRight` 14px `aria-hidden`, links `hover:text-fg underline-offset-4 hover:underline`, last item `text-fg font-medium aria-current="page"` (not a link, truncate `max-w-[20ch]`). Mobile (< md): show only "← {parent}" back link. Emit `BreadcrumbList` JSON-LD on catalog pages.

### 5.16 EmptyState
Centered stack `flex flex-col items-center text-center gap-3 py-12 px-6 max-w-md mx-auto`: illustration/icon (48px icon in `size-16 rounded-pill bg-primary-subtle text-primary-subtle-fg`, or 120–160px illustration) → title `text-lg font-semibold` → description `text-sm text-fg-muted` → primary action (+ optional secondary link). In tables: same but `py-16`. Copy library in `USER_FLOWS.md §6.1`.

### 5.17 Skeleton loaders
- Base: `rounded-md bg-surface-sunken` + shimmer `bg-skeleton bg-no-repeat bg-[length:400px_100%] motion-safe:animate-shimmer`. Add `aria-hidden="true"`; the region wrapper gets `aria-busy="true"` and an `sr-only` "Loading products…".
- Shapes mirror the final layout exactly (same aspect ratios, line heights): text line `h-4` (body) / `h-3` (meta), widths vary 40–90%; avatar `rounded-pill`; image `aspect-product rounded-lg`.
- Presets to build: `ProductCardSkeleton`, `ProductGridSkeleton(count)`, `PDPSkeleton`, `CartLineSkeleton`, `TableSkeleton(rows, cols)`, `StatCardSkeleton`, `ChartSkeleton`, `OrderRowSkeleton`, `ReviewSkeleton`.
- Show after 150ms delay (avoid flash), minimum display 300ms once shown. Details in `PERFORMANCE_UX.md`.

### 5.18 Stepper (checkout & vendor onboarding)
- `nav aria-label="Checkout progress"` > `ol` of steps. Step: circle 32px (`size-8 rounded-pill`) + label `text-sm font-medium`; connector `h-px flex-1 bg-line` (completed `bg-primary`).
- States: **complete** → `bg-primary text-primary-fg` with `Check` icon, label is a link back (if editable); **current** → `border-2 border-primary text-primary bg-surface`, `aria-current="step"`; **upcoming** → `border border-line-strong text-fg-muted`; **error** → `bg-danger text-danger-fg` with `!`; **waiting** (onboarding pending approval) → `bg-warning-subtle text-warning-text` with `Clock`.
- Layout: horizontal ≥ md; on < md collapse to "Step 2 of 3 · Shipping & review" + thin progress bar (`h-1 bg-line` with `bg-primary` fill), and a "Back" link.
- Checkout steps: 1 Address → 2 Shipping & review → 3 Payment. Onboarding: 1 Apply → 2 Store profile → 3 Payouts (Stripe) → 4 Approval.
- Each step is a route segment (`/checkout/address`, …) so Back/refresh work; focus moves to step H2 on change.

### 5.19 Navbar (storefront header) with mega-menu & search suggest
```
┌ promo bar (optional, dismissible): "Free shipping from most growers over $60" ───────────┐
├──────────────────────────────────────────────────────────────────────────────────────────┤
│ [☰]  OLIVIA MARKET (logo)  [ Search olives, oils, growers…          🔍 ]  [♡] [👤] [🛒3] │ lg+: h-header
│      Shop ▾  Olive Oil  Table Olives  Gift Sets  Growers  |  Sell with us                │ category row
└──────────────────────────────────────────────────────────────────────────────────────────┘
```
- Container `sticky top-0 z-header bg-canvas/90 backdrop-blur border-b border-line`. Shrinks on scroll (hide category row when scrolling down, show on scroll up; disabled for reduced motion → always visible).
- **< lg**: row 1 = hamburger · logo (centered) · cart; row 2 = full-width search field (tapping opens full-screen search overlay). Hamburger → left Drawer with accordion of categories (from `GET /categories` tree), Growers, Sell with us, Account links, theme toggle.
- **lg+ mega-menu**: "Shop" trigger (button, `aria-expanded`, `aria-controls`) opens a full-width panel `bg-surface-raised shadow-lg border-b border-line z-dropdown` within `max-w-content`: 3–4 columns of top-level categories with children, plus a featured tile (image 3:2 + caption "Holiday gift sets"). Open on click and on hover (with 150ms intent delay; close delay 300ms); Esc closes and returns focus; arrow keys move between columns; Tab moves through links naturally. Implement with Radix NavigationMenu.
- **Search suggest** (Combobox, `role="combobox"` + `listbox`): debounce 200ms, min 2 chars, calls `GET /search/suggest?q=`. Panel groups: "Products" (thumb 40px + title + price), "Categories", "Growers" (vendors); highlight matched substring with `<mark class="bg-accent-subtle text-fg rounded-xs">`. Arrow keys navigate, Enter opens item or submits full search (`/search?q=`), Esc clears/closes. Empty: "No matches for “xyz”. Try ‘kalamata’ or ‘arbequina’." Recent searches (localStorage, max 5) when focused & empty. Loading: 3 skeleton rows after 150ms.
- Account icon → menu: signed out (Sign in, Create account), signed in (Orders, Wishlist, Addresses, Notifications w/ unread count, Vendor dashboard [VENDOR], Admin [ADMIN], Theme, Sign out).
- Cart icon button: `aria-label="Cart, 3 items"`; opens Cart drawer.

### 5.20 Footer
`bg-canvas-subtle border-t border-line pt-16 pb-8`. Grid: brand column (logo, one-line mission, newsletter field + button) · Shop (categories) · Growers (Sell with us, Vendor login, Seller handbook) · Help (Shipping, Returns, Contact, FAQ) · Company (About, Sustainability, Press). Bottom row: © year, Terms, Privacy, Cookie settings, theme toggle, payment icons (Stripe-supported, decorative `alt=""` + sr-only "Payments by Stripe"). < md: columns become accordions (Disclosure), newsletter stays expanded.

### 5.21 DashboardShell (vendor & admin)
```
┌────────────┬──────────────────────────────────────────────────────────┐
│ ◉ Olivia   │ [☰] Breadcrumbs / Page title          [🔍] [🔔3] [avatar▾]│ topbar h-16, sticky
│  Vendor    ├──────────────────────────────────────────────────────────┤
│────────────│                                                          │
│ ▣ Overview │   Page header: H1 + description          [Secondary][Primary]
│ ▢ Products │   ───────────────────────────────────────────────────────│
│ ▢ Inventory│   content (max-w-wide, p-4 md:p-6 lg:p-8, space-y-6)     │
│ ▢ Orders 4 │                                                          │
│ ▢ Coupons  │                                                          │
│ ▢ Payouts  │                                                          │
│ ▢ Reviews  │                                                          │
│ ▢ Settings │                                                          │
│────────────│                                                          │
│ View store↗│                                                          │
│ « Collapse │                                                          │
└────────────┴──────────────────────────────────────────────────────────┘
```
- Sidebar `w-sidebar bg-surface border-r border-line` (collapsible to `w-sidebar-collapsed` icons-only with tooltips at lg; state persisted). Item `h-10 rounded-md px-3 gap-3 text-sm font-medium text-fg-muted hover:bg-surface-sunken hover:text-fg`; active `bg-primary-subtle text-primary-subtle-fg` + `aria-current="page"`. Count badges right-aligned (new orders, pending approvals).
- < lg: sidebar becomes a left Drawer opened by ☰ in topbar.
- Topbar: `h-16 sticky top-0 z-sticky bg-canvas/90 backdrop-blur border-b border-line`. Store switcher not needed (1 vendor per user). Vendor status banner under topbar when vendor not APPROVED (warning Alert) or payouts disabled (info Alert with "Finish Stripe setup").
- Canvas `bg-canvas`, content cards `bg-surface`. Typography: Inter only except page H1 may use `font-display text-3xl`.
- Admin uses the same shell with an "Admin" label chip `Badge accent` next to logo, and nav: Overview, Vendors, Products, Categories, Orders, Users, Reviews, Coupons, Audit log, Settings.

### 5.22 Other primitives (brief)
- **Alert** (inline): `rounded-lg border p-4 flex gap-3`, variants use `*-subtle` bg, `*-text` title/body, border `border-{variant}/30`; `role="alert"` only when appearing dynamically.
- **Tooltip**: `bg-fg text-fg-inverse text-xs rounded-md px-2 py-1 z-tooltip`, 300ms delay, never contains essential info or interactive content.
- **Avatar**: `rounded-pill bg-primary-subtle text-primary-subtle-fg` initials fallback; sizes 24/32/40/64/96.
- **QuantityStepper**: `inline-flex h-11 rounded-pill border border-line-strong`, − / input (`w-12 text-center tabular-nums`, `inputMode="numeric"`) / +, each button 44px, `aria-label="Decrease quantity"`; min 1, max = stock (show "Only 3 left" `text-warning-text` when stock ≤ 5); at max the + is disabled with tooltip "Max available".
- **VariantPicker**: radio group of pills (`h-11 px-4 rounded-pill border border-line-strong`, checked `border-primary bg-primary-subtle text-primary-subtle-fg ring-1 ring-primary`), out-of-stock variants `line-through text-fg-subtle` still focusable with "(sold out)" sr text, shows price delta when different.
- **Chip / FilterChip**: `h-9 rounded-pill border border-line px-3 text-sm`, selected `bg-primary-subtle border-primary`, removable chip has `X` button (`aria-label="Remove filter: Greece"`).
- **Accordion/Disclosure**: header button `h-12 w-full flex justify-between`, chevron rotates `duration-base`.
- **Chart** (dashboards, Recharts): series olive-600 (revenue), gold-500 (orders), aegean-600, terracotta-500; gridlines `line`; tooltip as Tooltip style; always provide a table/summary alternative (`sr-only` or "View as table" toggle).
- **ImageUploader** (vendor): dropzone `border-2 border-dashed border-line-strong rounded-lg p-6`, drag-over `border-primary bg-primary-subtle/40`; thumbnails grid with drag-to-reorder (keyboard: "Move left/right" buttons), per-image alt-text field, progress bar per file; uses `POST /uploads/presign`. Accept JPEG/PNG/WebP ≤ 10MB, min 1200px longest side (warn below).

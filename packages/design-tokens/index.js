'use strict';
/**
 * @olivia/design-tokens — single source of truth for Olivia Market design tokens.
 *
 * Plain CommonJS, no build step. Consumed by:
 *   - tailwind-preset.js (Tailwind v3 preset)
 *   - tokens.css (CSS custom properties; kept in sync with this file — see docs/design/DESIGN_SYSTEM.md)
 *   - app code that needs raw values (charts, emails, canvas, next/image sizes)
 *
 * Every semantic text/background pair below has been verified against WCAG 2.1 AA
 * (4.5:1 text, 3:1 large text / UI components & focus indicators) in both themes.
 */

/* ------------------------------------------------------------------ */
/* 1. Palette (raw scales). Never use these directly for text/bg in    */
/*    components — prefer the semantic tokens in section 2.            */
/* ------------------------------------------------------------------ */
const palette = {
  /** Primary — deep olive green (brand) */
  olive: {
    50: '#f6f7ee',
    100: '#eaeed9',
    200: '#d5dcb5',
    300: '#b8c487',
    400: '#9aab5f',
    500: '#7d8f42',
    600: '#627233',
    700: '#4b582a',
    800: '#3d4725',
    900: '#343c22',
    950: '#1b210f',
  },
  /** Accent — pressed-oil gold */
  gold: {
    50: '#fdf9ec',
    100: '#f9efc9',
    200: '#f3dd8f',
    300: '#ecc655',
    400: '#e5b02e',
    500: '#d49419',
    600: '#b97212',
    700: '#985213',
    800: '#7c4116',
    900: '#673616',
    950: '#3b1b07',
  },
  /** Terracotta — sale, alerts, destructive */
  terracotta: {
    50: '#fcf5f3',
    100: '#f9e8e3',
    200: '#f4d4cc',
    300: '#ebb6a8',
    400: '#df8c76',
    500: '#d0694f',
    600: '#bb5035',
    700: '#9c412a',
    800: '#823927',
    900: '#6c3426',
    950: '#3a1810',
  },
  /** Stone — warm neutral greys */
  stone: {
    50: '#fafaf9',
    100: '#f5f4f2',
    200: '#e7e5e2',
    300: '#d6d3cf',
    400: '#a8a29c',
    500: '#78716b',
    600: '#58534d',
    700: '#44403b',
    800: '#2a2623',
    900: '#1c1917',
    950: '#0c0a09',
  },
  /** Cream / parchment — page backgrounds & warm surfaces */
  cream: {
    50: '#fffdf8',
    100: '#fbf8f1',
    200: '#f4eee0',
    300: '#ebe1c9',
    400: '#dccba3',
  },
  /** Aegean blue — informational only (sparingly) */
  aegean: {
    50: '#eef6fa',
    100: '#d6e9f2',
    300: '#7cbde0',
    600: '#2a6587',
    700: '#1f5372',
    800: '#1d4a64',
  },
  /** Leaf green — success states (distinct from brand olive) */
  leaf: {
    50: '#ecf7ef',
    100: '#d3eedb',
    300: '#7fcf9a',
    600: '#2e7d4d',
    700: '#226640',
    800: '#1b5233',
  },
  white: '#ffffff',
  black: '#000000',
};

/* ------------------------------------------------------------------ */
/* 2. Semantic color tokens (light + dark).                            */
/*    Naming → CSS var `--color-<kebab>` / Tailwind class shown.       */
/* ------------------------------------------------------------------ */
const p = palette;
const semantic = {
  light: {
    canvas: p.cream[100], // page background            bg-canvas
    canvasSubtle: p.cream[200], // alt bands/sections       bg-canvas-subtle
    surface: p.white, // cards, inputs, menus      bg-surface
    surfaceRaised: p.white, // modals, popovers (+shadow) bg-surface-raised
    surfaceSunken: '#f6f1e4', // wells, table headers       bg-surface-sunken
    overlay: p.olive[950], // scrim (use /50–/60 alpha)  bg-overlay/60

    fg: p.stone[900], // body text                 text-fg
    fgMuted: p.stone[600], // secondary text            text-fg-muted
    fgSubtle: '#6e6862', // captions/placeholders     text-fg-subtle
    fgInverse: p.cream[50], // text on dark (tooltips)   text-fg-inverse

    line: p.stone[200], // decorative dividers        border-line
    lineStrong: '#8a837c', // input/checkbox borders (3:1) border-line-strong

    primary: p.olive[700], //                           bg-primary
    primaryHover: p.olive[800],
    primaryActive: p.olive[900],
    primaryFg: p.white, // text on primary            text-primary-fg
    primarySubtle: p.olive[100], // selected chips, nav active
    primarySubtleFg: p.olive[800],

    accent: p.gold[400], // gold CTA / highlights
    accentHover: p.gold[300],
    accentFg: p.olive[950],
    accentSubtle: p.gold[50],
    accentSubtleFg: p.gold[800],

    sale: p.terracotta[700], // sale badge bg
    saleFg: p.white,
    saleText: p.terracotta[700], // sale price text

    success: p.leaf[600],
    successFg: p.white,
    successSubtle: p.leaf[50],
    successText: p.leaf[800],

    warning: p.gold[600], // warning icon/bar/solid badge
    warningFg: p.stone[950],
    warningSubtle: p.gold[50],
    warningText: p.gold[900],

    danger: p.terracotta[700],
    dangerHover: p.terracotta[800],
    dangerFg: p.white,
    dangerSubtle: p.terracotta[50],
    dangerText: p.terracotta[800],

    info: p.aegean[600],
    infoFg: p.white,
    infoSubtle: p.aegean[50],
    infoText: p.aegean[800],

    link: p.olive[700],
    linkHover: p.olive[900],
    rating: p.gold[600], // star fill (3:1 non-text)
    ring: p.gold[700], // focus ring (3:1 vs canvas & surface)
  },
  dark: {
    canvas: '#12150c',
    canvasSubtle: '#181c10',
    surface: '#1c2114',
    surfaceRaised: '#252b1a',
    surfaceSunken: '#0e110a',
    overlay: p.black,

    fg: '#f3efe4',
    fgMuted: '#c9c3b5',
    fgSubtle: '#a39d90',
    fgInverse: p.stone[900],

    line: '#323a24',
    lineStrong: '#7b8068',

    primary: p.olive[300],
    primaryHover: p.olive[200],
    primaryActive: p.olive[100],
    primaryFg: p.olive[950],
    primarySubtle: '#2c3519',
    primarySubtleFg: p.olive[200],

    accent: p.gold[400],
    accentHover: p.gold[300],
    accentFg: p.olive[950],
    accentSubtle: '#33280c',
    accentSubtleFg: p.gold[200],

    sale: p.terracotta[400],
    saleFg: p.olive[950],
    saleText: p.terracotta[400],

    success: p.leaf[300],
    successFg: p.olive[950],
    successSubtle: '#15301f',
    successText: p.leaf[300],

    warning: p.gold[300],
    warningFg: p.olive[950],
    warningSubtle: '#33280c',
    warningText: p.gold[200],

    danger: p.terracotta[400],
    dangerHover: p.terracotta[300],
    dangerFg: p.olive[950],
    dangerSubtle: '#3a1d14',
    dangerText: p.terracotta[300],

    info: p.aegean[300],
    infoFg: p.olive[950],
    infoSubtle: '#132a38',
    infoText: p.aegean[300],

    link: p.olive[300],
    linkHover: p.olive[200],
    rating: p.gold[400],
    ring: p.gold[400],
  },
};

/* ------------------------------------------------------------------ */
/* 3. Typography                                                       */
/* ------------------------------------------------------------------ */
const typography = {
  /** Google Fonts. Load with next/font/google and expose as CSS vars. */
  fonts: {
    display: {
      family: 'Fraunces',
      cssVar: '--font-display',
      weights: [400, 500, 600, 700],
      axes: ['opsz', 'SOFT'],
      stack: 'var(--font-display, "Fraunces"), "Iowan Old Style", Georgia, "Times New Roman", serif',
    },
    sans: {
      family: 'Inter',
      cssVar: '--font-sans',
      weights: [400, 500, 600, 700],
      stack:
        'var(--font-sans, "Inter"), ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    },
    mono: {
      family: 'JetBrains Mono (optional, system fallback ok)',
      cssVar: '--font-mono',
      stack: 'var(--font-mono, ui-monospace), SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
    },
  },
  /** [fontSize, { lineHeight, letterSpacing?, fontWeight? }] — Tailwind fontSize format */
  scale: {
    '2xs': ['0.6875rem', { lineHeight: '1rem', letterSpacing: '0.02em' }], // 11px — legal, badges (uppercase only)
    xs: ['0.75rem', { lineHeight: '1rem' }], // 12
    sm: ['0.875rem', { lineHeight: '1.25rem' }], // 14
    base: ['1rem', { lineHeight: '1.5rem' }], // 16 — body min on mobile
    lg: ['1.125rem', { lineHeight: '1.75rem' }], // 18
    xl: ['1.25rem', { lineHeight: '1.75rem', letterSpacing: '-0.005em' }], // 20
    '2xl': ['1.5rem', { lineHeight: '2rem', letterSpacing: '-0.01em' }], // 24
    '3xl': ['1.875rem', { lineHeight: '2.25rem', letterSpacing: '-0.015em' }], // 30
    '4xl': ['2.25rem', { lineHeight: '2.5rem', letterSpacing: '-0.02em' }], // 36
    '5xl': ['3rem', { lineHeight: '1.1', letterSpacing: '-0.02em' }], // 48
    '6xl': ['3.75rem', { lineHeight: '1.05', letterSpacing: '-0.025em' }], // 60
    /* Fluid display sizes (Fraunces). 375px → 1280px viewport. */
    'display-sm': ['clamp(1.75rem, 1.45rem + 1.3vw, 2.25rem)', { lineHeight: '1.15', letterSpacing: '-0.015em' }],
    'display-md': ['clamp(2.125rem, 1.6rem + 2.2vw, 3rem)', { lineHeight: '1.1', letterSpacing: '-0.02em' }],
    'display-lg': ['clamp(2.5rem, 1.75rem + 3.2vw, 3.75rem)', { lineHeight: '1.05', letterSpacing: '-0.025em' }],
    'display-xl': ['clamp(2.75rem, 1.6rem + 4.9vw, 4.75rem)', { lineHeight: '1', letterSpacing: '-0.03em' }],
  },
  weights: { regular: 400, medium: 500, semibold: 600, bold: 700 },
  /** Semantic text styles → recommended Tailwind class strings */
  styles: {
    displayHero: 'font-display text-display-xl font-medium',
    h1: 'font-display text-display-md font-medium',
    h2: 'font-display text-display-sm font-medium',
    h3: 'font-sans text-xl font-semibold',
    h4: 'font-sans text-lg font-semibold',
    body: 'font-sans text-base',
    bodySm: 'font-sans text-sm',
    caption: 'font-sans text-xs text-fg-muted',
    overline: 'font-sans text-xs font-semibold uppercase tracking-[0.12em] text-fg-muted',
    price: 'font-sans font-semibold tabular-nums',
    label: 'font-sans text-sm font-medium',
  },
};

/* ------------------------------------------------------------------ */
/* 4. Spacing, sizing, layout                                          */
/* ------------------------------------------------------------------ */
/** Tailwind default 4px scale is the base. These are the additions + semantic aliases. */
const spacing = {
  extend: {
    4.5: '1.125rem', // 18
    13: '3.25rem', // 52
    15: '3.75rem', // 60
    18: '4.5rem', // 72
    22: '5.5rem', // 88
    30: '7.5rem', // 120
  },
  semantic: {
    gutter: '1rem', // page side padding < md
    gutterMd: '1.5rem', // md
    gutterLg: '2rem', // lg+
    section: '4rem', // vertical gap between page sections (mobile 3rem)
    stack: '1.5rem', // default vertical gap between blocks
    inline: '0.75rem', // gap between inline controls
    touch: '2.75rem', // 44px minimum touch target
    headerHeight: '4rem', // 64px sticky header (lg+)
    headerHeightMobile: '3.5rem', // 56px sticky header (< lg)
    sidebarW: '16rem', // dashboard sidebar
    sidebarCollapsedW: '4.5rem',
    filterW: '16.5rem', // listing filter sidebar
    drawerW: '26rem', // cart drawer (full width < sm)
  },
};

const layout = {
  container: { content: '80rem', wide: '90rem', narrow: '48rem', prose: '42rem', form: '30rem' },
};

const radii = {
  none: '0',
  xs: '0.125rem', // 2
  sm: '0.25rem', // 4 — badges, checkbox
  md: '0.5rem', // 8 — buttons, inputs
  lg: '0.75rem', // 12 — cards
  xl: '1rem', // 16 — modals, drawers
  '2xl': '1.5rem', // 24 — hero media
  pill: '9999px',
};

/**
 * Shadows use a warm olive-tinted shadow color; in dark mode the CSS var
 * --shadow-color switches to near-black and opacities increase.
 * Values reference `--shadow-color` (RGB channels) defined in tokens.css.
 */
const shadows = {
  xs: '0 1px 2px 0 rgb(var(--shadow-color) / 0.06)',
  sm: '0 1px 3px 0 rgb(var(--shadow-color) / 0.08), 0 1px 2px -1px rgb(var(--shadow-color) / 0.08)',
  md: '0 4px 8px -2px rgb(var(--shadow-color) / 0.10), 0 2px 4px -2px rgb(var(--shadow-color) / 0.06)',
  lg: '0 12px 24px -6px rgb(var(--shadow-color) / 0.14), 0 4px 8px -4px rgb(var(--shadow-color) / 0.08)',
  xl: '0 24px 48px -12px rgb(var(--shadow-color) / 0.22)',
  inner: 'inset 0 1px 2px 0 rgb(var(--shadow-color) / 0.08)',
  focus: '0 0 0 2px rgb(var(--color-canvas)), 0 0 0 4px rgb(var(--color-ring))',
};
const shadowColor = { light: '52 60 34', dark: '0 0 0' };

const zIndex = {
  base: 0,
  raised: 10, // card hover lift, sticky table header
  dropdown: 1000, // menus, select lists, search suggest
  sticky: 1100, // sticky filter bar, sticky add-to-cart
  header: 1200, // site header / mega-menu
  overlay: 1300, // scrim
  drawer: 1400, // cart drawer, mobile nav, filter drawer
  modal: 1500,
  popover: 1600, // popovers inside modals
  toast: 1700,
  tooltip: 1800,
  skipLink: 1900,
};

const motion = {
  duration: {
    instant: '0ms',
    fast: '120ms', // hover, press, color changes
    base: '200ms', // dropdowns, tooltips, toggles
    slow: '320ms', // drawers, modals
    slower: '480ms', // page-level, toast exit
  },
  easing: {
    standard: 'cubic-bezier(0.2, 0, 0, 1)',
    enter: 'cubic-bezier(0, 0, 0.2, 1)', // decelerate
    exit: 'cubic-bezier(0.4, 0, 1, 1)', // accelerate
    emphasized: 'cubic-bezier(0.05, 0.7, 0.1, 1)',
    spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)', // add-to-cart badge bump only
  },
};

/** Tailwind v3 default breakpoints, restated as the contract. min-width, mobile-first. */
const breakpoints = { sm: '640px', md: '768px', lg: '1024px', xl: '1280px', '2xl': '1536px' };

/** Image aspect ratios & next/image `sizes` strings (see PERFORMANCE_UX.md). */
const media = {
  aspectRatio: {
    product: '4 / 5',
    square: '1 / 1',
    hero: '16 / 9',
    heroWide: '21 / 9',
    banner: '4 / 1', // vendor storefront banner
    category: '3 / 2',
    thumb: '1 / 1',
  },
  sizes: {
    productCardGrid: '(min-width: 1280px) 296px, (min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw',
    productGallery: '(min-width: 1024px) 50vw, 100vw',
    productThumb: '80px',
    hero: '100vw',
    categoryTile: '(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw',
    vendorBanner: '100vw',
    vendorLogo: '96px',
    cartLine: '80px',
    avatar: '40px',
  },
};

module.exports = {
  palette,
  semantic,
  typography,
  spacing,
  layout,
  radii,
  shadows,
  shadowColor,
  zIndex,
  motion,
  breakpoints,
  media,
};

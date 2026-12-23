'use strict';
/**
 * Olivia Market — Tailwind CSS v3 preset.
 *
 *   // apps/web/tailwind.config.ts
 *   import type { Config } from 'tailwindcss';
 *   import oliviaPreset from '@olivia/design-tokens/tailwind-preset';
 *   export default {
 *     presets: [oliviaPreset],
 *     content: ['./src/**\/*.{ts,tsx,mdx}'],
 *   } satisfies Config;
 *
 * Requires `@olivia/design-tokens/tokens.css` to be imported once globally
 * (semantic colors resolve to CSS variables so light/dark switch automatically).
 */
const t = require('./index.js');

/** `rgb(var(--color-x) / <alpha-value>)` so `bg-primary/10` etc. work. */
const v = (name) => `rgb(var(--color-${name}) / <alpha-value>)`;

const { olive, gold, terracotta, stone, cream, aegean, leaf } = t.palette;

/** @type {import('tailwindcss').Config} */
module.exports = {
  /*
   * `dark:` variant matches BOTH an explicit <html data-theme="dark"> and the OS
   * preference (unless <html data-theme="light">). Most components should not need
   * `dark:` at all — semantic tokens already switch.
   */
  darkMode: [
    'variant',
    [
      '@media (prefers-color-scheme: dark) { &:not([data-theme="light"] *) }',
      '&:is([data-theme="dark"] *)',
    ],
  ],
  theme: {
    extend: {
      colors: {
        /* Raw scales (decoration, illustrations, charts). */
        olive,
        gold,
        terracotta,
        stone,
        cream,
        aegean,
        leaf,

        /* Semantic, theme-aware. Prefer these in components. */
        canvas: { DEFAULT: v('canvas'), subtle: v('canvas-subtle') },
        surface: {
          DEFAULT: v('surface'),
          raised: v('surface-raised'),
          sunken: v('surface-sunken'),
        },
        overlay: v('overlay'),
        fg: {
          DEFAULT: v('fg'),
          muted: v('fg-muted'),
          subtle: v('fg-subtle'),
          inverse: v('fg-inverse'),
        },
        line: { DEFAULT: v('line'), strong: v('line-strong') },
        primary: {
          DEFAULT: v('primary'),
          hover: v('primary-hover'),
          active: v('primary-active'),
          fg: v('primary-fg'),
          subtle: v('primary-subtle'),
          'subtle-fg': v('primary-subtle-fg'),
        },
        accent: {
          DEFAULT: v('accent'),
          hover: v('accent-hover'),
          fg: v('accent-fg'),
          subtle: v('accent-subtle'),
          'subtle-fg': v('accent-subtle-fg'),
        },
        sale: { DEFAULT: v('sale'), fg: v('sale-fg'), text: v('sale-text') },
        success: {
          DEFAULT: v('success'),
          fg: v('success-fg'),
          subtle: v('success-subtle'),
          text: v('success-text'),
        },
        warning: {
          DEFAULT: v('warning'),
          fg: v('warning-fg'),
          subtle: v('warning-subtle'),
          text: v('warning-text'),
        },
        danger: {
          DEFAULT: v('danger'),
          hover: v('danger-hover'),
          fg: v('danger-fg'),
          subtle: v('danger-subtle'),
          text: v('danger-text'),
        },
        info: {
          DEFAULT: v('info'),
          fg: v('info-fg'),
          subtle: v('info-subtle'),
          text: v('info-text'),
        },
        link: { DEFAULT: v('link'), hover: v('link-hover') },
        rating: v('rating'),
        ring: v('ring'),
      },

      /* Focus ring defaults: `focus-visible:ring-2 focus-visible:ring-offset-2` is enough. */
      ringColor: { DEFAULT: 'rgb(var(--color-ring))' },
      ringOpacity: { DEFAULT: '1' },
      ringOffsetColor: { DEFAULT: 'rgb(var(--color-canvas))' },
      ringWidth: { DEFAULT: '2px' },
      ringOffsetWidth: { DEFAULT: '2px' },

      fontFamily: {
        display: [t.typography.fonts.display.stack],
        sans: [t.typography.fonts.sans.stack],
        mono: [t.typography.fonts.mono.stack],
      },
      fontSize: t.typography.scale,

      spacing: {
        ...t.spacing.extend,
        gutter: t.spacing.semantic.gutter,
        touch: t.spacing.semantic.touch,
        header: t.spacing.semantic.headerHeight,
        'header-mobile': t.spacing.semantic.headerHeightMobile,
        sidebar: t.spacing.semantic.sidebarW,
        'sidebar-collapsed': t.spacing.semantic.sidebarCollapsedW,
        filter: t.spacing.semantic.filterW,
        drawer: t.spacing.semantic.drawerW,
      },
      minHeight: { touch: t.spacing.semantic.touch },
      minWidth: { touch: t.spacing.semantic.touch },
      maxWidth: {
        content: t.layout.container.content,
        wide: t.layout.container.wide,
        narrow: t.layout.container.narrow,
        prose: t.layout.container.prose,
        form: t.layout.container.form,
        drawer: t.spacing.semantic.drawerW,
      },

      borderRadius: {
        xs: t.radii.xs,
        sm: t.radii.sm,
        md: t.radii.md,
        lg: t.radii.lg,
        xl: t.radii.xl,
        '2xl': t.radii['2xl'],
        pill: t.radii.pill,
      },

      boxShadow: {
        xs: t.shadows.xs,
        sm: t.shadows.sm,
        DEFAULT: t.shadows.sm,
        md: t.shadows.md,
        lg: t.shadows.lg,
        xl: t.shadows.xl,
        inner: t.shadows.inner,
        focus: t.shadows.focus,
      },

      zIndex: Object.fromEntries(Object.entries(t.zIndex).map(([k, val]) => [k, String(val)])),

      transitionDuration: {
        instant: 'var(--duration-instant)',
        fast: 'var(--duration-fast)',
        base: 'var(--duration-base)',
        slow: 'var(--duration-slow)',
        slower: 'var(--duration-slower)',
        DEFAULT: 'var(--duration-base)',
      },
      transitionTimingFunction: {
        standard: t.motion.easing.standard,
        enter: t.motion.easing.enter,
        exit: t.motion.easing.exit,
        emphasized: t.motion.easing.emphasized,
        spring: t.motion.easing.spring,
        DEFAULT: t.motion.easing.standard,
      },

      aspectRatio: t.media.aspectRatio,

      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'fade-out': { from: { opacity: '1' }, to: { opacity: '0' } },
        'slide-in-right': { from: { transform: 'translateX(100%)' }, to: { transform: 'translateX(0)' } },
        'slide-out-right': { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(100%)' } },
        'slide-in-left': { from: { transform: 'translateX(-100%)' }, to: { transform: 'translateX(0)' } },
        'slide-in-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'translateY(0)' } },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.96) translateY(4px)' },
          to: { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(8px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } },
        bump: { '0%,100%': { transform: 'scale(1)' }, '40%': { transform: 'scale(1.25)' } },
      },
      animation: {
        'fade-in': 'fade-in var(--duration-base) var(--ease-enter) both',
        'fade-out': 'fade-out var(--duration-fast) var(--ease-exit) both',
        'slide-in-right': 'slide-in-right var(--duration-slow) var(--ease-emphasized) both',
        'slide-out-right': 'slide-out-right var(--duration-base) var(--ease-exit) both',
        'slide-in-left': 'slide-in-left var(--duration-slow) var(--ease-emphasized) both',
        'slide-in-up': 'slide-in-up var(--duration-slow) var(--ease-emphasized) both',
        'scale-in': 'scale-in var(--duration-base) var(--ease-enter) both',
        'toast-in': 'toast-in var(--duration-slow) var(--ease-emphasized) both',
        shimmer: 'shimmer 1.4s linear infinite',
        bump: 'bump var(--duration-slow) var(--ease-spring)',
      },
      backgroundImage: {
        /* Skeleton shimmer: `bg-surface-sunken bg-skeleton bg-[length:800px_100%] motion-safe:animate-shimmer` */
        skeleton:
          'linear-gradient(90deg, transparent 0, rgb(var(--color-surface) / 0.55) 50%, transparent 100%)',
      },
    },
  },
};

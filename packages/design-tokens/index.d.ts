/** Type declarations for @olivia/design-tokens (CommonJS, no build step). */

export type Hex = `#${string}`;
export type Scale = Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950, Hex>;

export interface Palette {
  olive: Scale;
  gold: Scale;
  terracotta: Scale;
  stone: Scale;
  cream: Record<50 | 100 | 200 | 300 | 400, Hex>;
  aegean: Record<50 | 100 | 300 | 600 | 700 | 800, Hex>;
  leaf: Record<50 | 100 | 300 | 600 | 700 | 800, Hex>;
  white: Hex;
  black: Hex;
}

/** Semantic color roles. CSS var: `--color-<kebab-case>` (RGB channels). */
export interface SemanticColors {
  canvas: Hex;
  canvasSubtle: Hex;
  surface: Hex;
  surfaceRaised: Hex;
  surfaceSunken: Hex;
  overlay: Hex;
  fg: Hex;
  fgMuted: Hex;
  fgSubtle: Hex;
  fgInverse: Hex;
  line: Hex;
  lineStrong: Hex;
  primary: Hex;
  primaryHover: Hex;
  primaryActive: Hex;
  primaryFg: Hex;
  primarySubtle: Hex;
  primarySubtleFg: Hex;
  accent: Hex;
  accentHover: Hex;
  accentFg: Hex;
  accentSubtle: Hex;
  accentSubtleFg: Hex;
  sale: Hex;
  saleFg: Hex;
  saleText: Hex;
  success: Hex;
  successFg: Hex;
  successSubtle: Hex;
  successText: Hex;
  warning: Hex;
  warningFg: Hex;
  warningSubtle: Hex;
  warningText: Hex;
  danger: Hex;
  dangerHover: Hex;
  dangerFg: Hex;
  dangerSubtle: Hex;
  dangerText: Hex;
  info: Hex;
  infoFg: Hex;
  infoSubtle: Hex;
  infoText: Hex;
  link: Hex;
  linkHover: Hex;
  rating: Hex;
  ring: Hex;
}

export type ThemeName = 'light' | 'dark';

export interface FontDef {
  family: string;
  cssVar: string;
  stack: string;
  weights?: number[];
  axes?: string[];
}

export type FontSizeEntry = [string, { lineHeight: string; letterSpacing?: string; fontWeight?: string }];

export type TypeScaleKey =
  | '2xs' | 'xs' | 'sm' | 'base' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl' | '5xl' | '6xl'
  | 'display-sm' | 'display-md' | 'display-lg' | 'display-xl';

export interface Typography {
  fonts: { display: FontDef; sans: FontDef; mono: FontDef };
  scale: Record<TypeScaleKey, FontSizeEntry>;
  weights: { regular: 400; medium: 500; semibold: 600; bold: 700 };
  styles: Record<
    'displayHero' | 'h1' | 'h2' | 'h3' | 'h4' | 'body' | 'bodySm' | 'caption' | 'overline' | 'price' | 'label',
    string
  >;
}

export interface Spacing {
  extend: Record<string, string>;
  semantic: {
    gutter: string;
    gutterMd: string;
    gutterLg: string;
    section: string;
    stack: string;
    inline: string;
    touch: string;
    headerHeight: string;
    headerHeightMobile: string;
    sidebarW: string;
    sidebarCollapsedW: string;
    filterW: string;
    drawerW: string;
  };
}

export interface Layout {
  container: { content: string; wide: string; narrow: string; prose: string; form: string };
}

export type RadiusKey = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'pill';
export type ShadowKey = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'inner' | 'focus';
export type ZIndexKey =
  | 'base' | 'raised' | 'dropdown' | 'sticky' | 'header' | 'overlay'
  | 'drawer' | 'modal' | 'popover' | 'toast' | 'tooltip' | 'skipLink';

export interface Motion {
  duration: Record<'instant' | 'fast' | 'base' | 'slow' | 'slower', string>;
  easing: Record<'standard' | 'enter' | 'exit' | 'emphasized' | 'spring', string>;
}

export type BreakpointKey = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

export interface Media {
  aspectRatio: Record<'product' | 'square' | 'hero' | 'heroWide' | 'banner' | 'category' | 'thumb', string>;
  /** Ready-made `sizes` attribute strings for next/image. */
  sizes: Record<
    | 'productCardGrid' | 'productGallery' | 'productThumb' | 'hero' | 'categoryTile'
    | 'vendorBanner' | 'vendorLogo' | 'cartLine' | 'avatar',
    string
  >;
}

export declare const palette: Palette;
export declare const semantic: Record<ThemeName, SemanticColors>;
export declare const typography: Typography;
export declare const spacing: Spacing;
export declare const layout: Layout;
export declare const radii: Record<RadiusKey, string>;
export declare const shadows: Record<ShadowKey, string>;
export declare const shadowColor: Record<ThemeName, string>;
export declare const zIndex: Record<ZIndexKey, number>;
export declare const motion: Motion;
export declare const breakpoints: Record<BreakpointKey, string>;
export declare const media: Media;

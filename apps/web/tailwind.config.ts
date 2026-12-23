import type { Config } from 'tailwindcss';
import oliviaPreset from '@olivia/design-tokens/tailwind-preset';

export default {
  presets: [oliviaPreset],
  content: ['./src/**/*.{ts,tsx,mdx}'],
} satisfies Config;

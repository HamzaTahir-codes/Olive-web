import type { Metadata, Viewport } from 'next';
import { Fraunces, Inter } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from '@/components/providers/providers';
import { ThemeScript } from '@/components/providers/theme-script';
import { SITE_URL } from '@/lib/utils';
import './globals.css';

const display = Fraunces({ subsets: ['latin'], variable: '--font-display', axes: ['opsz', 'SOFT'], display: 'swap' });
const sans = Inter({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Olivia Market — Olives & olive oil from the growers', template: '%s · Olivia Market' },
  description: 'Small-batch olives, extra virgin olive oil and olive goods, straight from growers in Greece, Italy, Spain & beyond.',
  applicationName: 'Olivia Market',
  openGraph: { type: 'website', siteName: 'Olivia Market', locale: 'en_US' },
  twitter: { card: 'summary_large_image' },
  icons: { icon: '/favicon.svg' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbf8f1' },
    { media: '(prefers-color-scheme: dark)', color: '#12150c' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`} suppressHydrationWarning>
      <head>
        <ThemeScript />
        <link rel="preconnect" href="https://images.unsplash.com" />
      </head>
      <body>
        <a
          href="#main"
          className="sr-only z-skipLink rounded-md bg-surface px-4 py-2 text-sm font-medium text-fg shadow-lg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        >
          Skip to main content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

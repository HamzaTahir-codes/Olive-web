import path from 'node:path';
import type { NextConfig } from 'next';

type RemotePattern = NonNullable<NonNullable<NextConfig['images']>['remotePatterns']>[number];

const API_INTERNAL_URL = (process.env.API_INTERNAL_URL ?? 'http://localhost:4000/api/v1').replace(/\/+$/, '');
const isDev = process.env.NODE_ENV !== 'production';
const proxyApi = isDev || process.env.API_PROXY === '1';

/** Turns `https://cdn.example.com/prefix` into a next/image remote pattern. */
function patternFromUrl(raw: string | undefined): RemotePattern | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    const pathname = u.pathname.replace(/\/+$/, '');
    return {
      protocol: u.protocol.replace(':', '') as 'http' | 'https',
      hostname: u.hostname,
      port: u.port || '',
      pathname: `${pathname}/**`,
    };
  } catch {
    return null;
  }
}

const envImageHosts = [
  process.env.NEXT_PUBLIC_S3_PUBLIC_URL,
  process.env.NEXT_PUBLIC_CDN_URL,
  process.env.S3_PUBLIC_URL,
  ...(process.env.IMAGE_HOSTS ?? '').split(','),
]
  .map((s) => s?.trim())
  .map(patternFromUrl)
  .filter((p): p is RemotePattern => p !== null);

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(self "https://js.stripe.com")' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' },
  // Script/style policy is left to Next + Stripe; these directives harden framing, forms and plugins.
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  ...(isDev ? [] : [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' }]),
];

const nextConfig: NextConfig = {
  output: 'standalone',
  // Separate build dir lets `next build` run while `next dev` owns .next (NEXT_DIST_DIR=.next-build).
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Monorepo: trace files from the repo root so the standalone bundle includes workspace packages.
  outputFileTracingRoot: path.join(__dirname, '../../'),
  transpilePackages: ['@olivia/design-tokens'],
  reactStrictMode: true,
  poweredByHeader: false,
  // NGINX / ALB compress responses.
  compress: false,
  // Lint runs as its own CI step (`npm run lint -w @olivia/web`).
  eslint: { ignoreDuringBuilds: true },
  images: {
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 31536000,
    remotePatterns: [
      { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/**' },
      { protocol: 'http', hostname: 'localhost', port: '9000', pathname: '/**' },
      { protocol: 'http', hostname: 'minio', port: '9000', pathname: '/**' },
      { protocol: 'https', hostname: '*.amazonaws.com', pathname: '/**' },
      { protocol: 'https', hostname: '*.cloudfront.net', pathname: '/**' },
      ...envImageHosts,
    ],
  },
  experimental: {
    optimizePackageImports: ['lucide-react', 'recharts', '@tanstack/react-query'],
  },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      {
        // Personal / transactional pages must never be cached by a CDN.
        source: '/:area(account|checkout|vendor|admin|cart)/:path*',
        headers: [{ key: 'Cache-Control', value: 'private, no-store' }],
      },
    ];
  },
  async redirects() {
    // PAGES.md proposed short routes → canonical routes used by the app, e2e and k6.
    return [
      { source: '/p/:slug', destination: '/products/:slug', permanent: true },
      { source: '/c/:slug', destination: '/categories/:slug', permanent: true },
      { source: '/c/:parent/:slug', destination: '/categories/:slug', permanent: true },
      { source: '/c/:a/:b/:slug', destination: '/categories/:slug', permanent: true },
      { source: '/account', destination: '/account/orders', permanent: false },
      { source: '/checkout/:step(address|review|payment)', destination: '/checkout', permanent: false },
    ];
  },
  async rewrites() {
    if (!proxyApi) return [];
    // Same-origin API in dev (no CORS, refresh cookie path /api/v1/auth works).
    return [{ source: '/api/v1/:path*', destination: `${API_INTERNAL_URL}/:path*` }];
  },
};

export default nextConfig;

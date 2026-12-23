import Image, { type ImageProps } from 'next/image';

const OPTIMIZABLE = [
  /^https:\/\/images\.unsplash\.com\//,
  /^http:\/\/(localhost|minio):9000\//,
  /^https:\/\/[^/]+\.amazonaws\.com\//,
  /^https:\/\/[^/]+\.cloudfront\.net\//,
];
const extra = [process.env.NEXT_PUBLIC_S3_PUBLIC_URL, process.env.NEXT_PUBLIC_CDN_URL].filter(Boolean) as string[];

/** True when next/image's optimizer is configured for this host (see next.config remotePatterns). */
export function isOptimizable(src: string): boolean {
  if (src.startsWith('/')) return true;
  return OPTIMIZABLE.some((r) => r.test(src)) || extra.some((p) => src.startsWith(p));
}

/** next/image that falls back to `unoptimized` for unknown hosts instead of throwing. */
export function SmartImage({ src, alt, ...props }: Omit<ImageProps, 'src'> & { src?: string | null }) {
  if (!src) return null;
  return <Image src={src} alt={alt} unoptimized={props.unoptimized ?? !isOptimizable(src)} {...props} />;
}

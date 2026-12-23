import { permanentRedirect } from 'next/navigation';

/** PAGES.md route `/p/[slug]` → canonical `/products/[slug]`. */
export default async function LegacyProduct({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  permanentRedirect(`/products/${encodeURIComponent(slug)}`);
}

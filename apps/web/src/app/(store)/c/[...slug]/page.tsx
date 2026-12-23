import { permanentRedirect } from 'next/navigation';

/** PAGES.md route `/c/[...slug]` → canonical `/categories/[slug]` (last segment). */
export default async function LegacyCategory({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  permanentRedirect(`/categories/${encodeURIComponent(slug.at(-1) ?? '')}`);
}

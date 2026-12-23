import type { Review } from '@/lib/api/types';

export const reviewAuthor = (r: Review) => {
  const n = r.user?.name ?? r.author?.name ?? 'Olive lover';
  const parts = n.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1]![0]}.` : parts[0]!;
};

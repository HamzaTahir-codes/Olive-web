import { redirect } from 'next/navigation';

/** PAGES.md step route — checkout is a single page with three steps (anchors). */
export default function Step() {
  redirect('/checkout#address');
}

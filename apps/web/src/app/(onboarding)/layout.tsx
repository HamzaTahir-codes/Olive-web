import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { OnboardingFrame } from '@/components/sell/onboarding';

export const metadata: Metadata = { title: 'Open your store', robots: { index: false } };

export default function OnboardingLayout({ children }: { children: ReactNode }) {
  return <OnboardingFrame>{children}</OnboardingFrame>;
}

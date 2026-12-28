import type { Metadata } from 'next';
import { Suspense } from 'react';
import ShopPage from '@/src/components/checkout/ShopPage';

export const metadata: Metadata = {
  title: 'Shop',
  description: 'Everything the shop sells.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer', // the address holds the chat's private link
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ShopPage />
    </Suspense>
  );
}

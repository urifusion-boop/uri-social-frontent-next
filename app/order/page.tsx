import type { Metadata } from 'next';
import { Suspense } from 'react';
import CheckoutPage from '@/src/components/checkout/CheckoutPage';

export const metadata: Metadata = {
  title: 'Your order',
  description: 'See and finish your order.',
  robots: { index: false, follow: false },
  referrer: 'no-referrer', // the address holds the order's private link
};

export default function OrderPage() {
  return (
    <Suspense fallback={null}>
      <CheckoutPage />
    </Suspense>
  );
}

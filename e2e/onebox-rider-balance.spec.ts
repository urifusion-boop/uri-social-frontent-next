import { test, expect, Page } from '@playwright/test';

/**
 * Onebox delivery on an order: the business sees its delivery balance next to the Chowdeck price, can top up from
 * the order when the balance is short, and test orders never offer a rider.
 *
 *   NEXT_PUBLIC_URI_API_BASE_URL=https://api-social-dev.urisocial.com npx next dev -p 3100
 *   BASE_URL=http://localhost:3100 npx playwright test e2e/onebox-rider-balance.spec.ts --project=chromium
 */

const API = 'https://api-social-dev.urisocial.com';

const ORDER = {
  id: 'ord_1',
  order_number: 'ORD-00001',
  public_token: 'tok_1',
  source: 'manual',
  source_ref: '',
  status: 'confirmed',
  payment_status: 'paid',
  fulfilment_status: 'unfulfilled',
  way: 'delivery',
  currency: 'NGN',
  channel: 'whatsapp',
  customer: { name: 'Ada', phone: '08031234567' },
  delivery: { method: 'delivery', address: '12 Admiralty Way, Lekki, Lagos', fee: 0 },
  internal_notes: '',
  assignee: '',
  created_at: '2026-12-22T09:00:00Z',
  subtotal: 500000,
  total: 500000,
  paid_amount: 500000,
  due_amount: 0,
  discount_total: 0,
  fees_total: 0,
  lines: [],
  payments: [],
  refunds: [],
  revisions: [],
};

async function setUp(page: Page, opts: { balance: number; test?: boolean }) {
  await page.addInitScript(() => {
    localStorage.setItem('@URI@AUTHENTICATED', 'true');
    localStorage.setItem('@URI@USER_TOKENS', JSON.stringify({ accessToken: 'test', refreshToken: 'test' }));
    localStorage.setItem(
      '@URI@USER_DETAILS',
      JSON.stringify({ userId: 'u_test', email: 'test@uri', firstName: 'Test' })
    );
    localStorage.setItem('@URI@ACTIVE_BRAND_ID', 'brnd_personal_u_test');
  });
  const order = { ...ORDER, test: !!opts.test };
  const calls = { quote: 0, book: 0, topup: [] as number[] };
  // Anything the page asks for that this test doesn't care about: an empty answer, never the real API.
  await page.route(`${API}/**`, (r) =>
    // Onboarded, or the app sends this fake user to brand setup instead of the workspace.
    r.request().url().includes('brand-profile')
      ? r.fulfill({ json: { status: true, responseData: { brand_name: 'E2E', onboarding_completed: true } } })
      : r.fulfill({ json: {} })
  );
  await page.route(`${API}/orders?**`, (r) => r.fulfill({ json: { orders: [order], total: 1 } }));
  await page.route(`${API}/orders/ord_1`, (r) => r.fulfill({ json: order }));
  await page.route(`${API}/orders/ord_1/events`, (r) => r.fulfill({ json: { events: [] } }));
  await page.route(`${API}/orders/ord_1/returns`, (r) => r.fulfill({ json: { returns: [] } }));
  await page.route(`${API}/orders/ord_1/notifications`, (r) => r.fulfill({ json: { notifications: [] } }));
  await page.route(`${API}/delivery/settings`, (r) =>
    r.fulfill({
      json: {
        enabled: true,
        pickup_address: '5 Allen Avenue, Ikeja',
        pickup_name: 'Tolu',
        pickup_phone: '08035550142',
      },
    })
  );
  await page.route(`${API}/delivery/balance`, (r) =>
    r.fulfill({ json: { balance: opts.balance, currency: 'NGN', margin_pct: 10, history: [] } })
  );
  await page.route(`${API}/delivery/orders/ord_1`, (r) =>
    r.fulfill({ status: 404, json: { detail: 'No delivery has been booked for this order.' } })
  );
  await page.route(`${API}/delivery/quote`, (r) => {
    calls.quote++;
    return r.fulfill({ json: { price: 220000, currency: 'NGN' } });
  });
  await page.route(`${API}/delivery/orders/ord_1/book`, (r) => {
    calls.book++;
    return r.fulfill({ json: { id: 'job_1', status: 'preparing', price: 220000, delivery_pin: '4821' } });
  });
  await page.route(`${API}/delivery/topups`, (r) => {
    calls.topup.push(r.request().postDataJSON().amount_ngn);
    return r.fulfill({ json: { reference: 'UDELIV_1', checkout_url: 'about:blank' } });
  });
  await page.goto('/workspace/?tab=messages&view=orders');
  await page.getByText('ORD-00001').first().click();
  return calls;
}

test('a short balance shows next to the price and offers a top-up instead of booking', async ({ page }) => {
  const calls = await setUp(page, { balance: 100000 });
  await page.getByRole('button', { name: 'Get a Chowdeck rider price' }).click();

  await expect(page.getByText(/Your delivery balance is ₦1,000/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Book the rider/ })).toHaveCount(0);
  // ₦2,200 − ₦1,000 is ₦1,200 short, but the smallest top-up is ₦2,000.
  await page.getByRole('button', { name: 'Top up ₦2,000' }).click();
  await expect.poll(() => calls.topup).toEqual([2000]);
  expect(calls.book).toBe(0);
});

test('with enough balance the business books and sees what is left', async ({ page }) => {
  const calls = await setUp(page, { balance: 500000 });
  await page.getByRole('button', { name: 'Get a Chowdeck rider price' }).click();

  await expect(page.getByText(/Your delivery balance is ₦5,000/)).toBeVisible();
  await page.getByRole('button', { name: /Book the rider, ₦2,200/ }).click();
  await expect.poll(() => calls.book).toBe(1);
  await expect(page.getByText('Chowdeck is finding a rider.')).toBeVisible();
});

test('a test order says no rider is booked and offers no price', async ({ page }) => {
  const calls = await setUp(page, { balance: 500000, test: true });

  await expect(page.getByText('This is a test order, so no rider is booked for it.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Get a Chowdeck rider price' })).toHaveCount(0);
  expect(calls.quote).toBe(0);
});

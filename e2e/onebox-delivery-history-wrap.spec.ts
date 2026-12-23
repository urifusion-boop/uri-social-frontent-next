import { test, expect, Page } from '@playwright/test';

/**
 * Onebox delivery, as seen on staging: a booking Chowdeck refused shows once as "not charged" (not as a charge and a
 * refund), and a long tracking link in "Messages to the customer" wraps inside its box.
 *
 *   NEXT_PUBLIC_URI_API_BASE_URL=https://api-social-dev.urisocial.com npx next dev -p 3100
 *   BASE_URL=http://localhost:3100 npx playwright test e2e/onebox-delivery-history-wrap.spec.ts
 */

const API = 'https://api-social-dev.urisocial.com';
const SECTIONS = ['payments', 'delivery', 'orders', 'returns', 'contact'];
const each = <T>(v: T) => Object.fromEntries(SECTIONS.map((s) => [s, v]));

const TRACK =
  'https://store.chowdeck.studio/store/track/cVBkYXNrMm94Tm44R3BjRHBlR0g4dz09Ojo6OnViT1g3SVFCNy9obC9SUXcvVVp4WXc9PQ';

const ORDER = {
  id: 'ord_1',
  order_number: 'ORD-00001',
  public_token: 'tok_1',
  source: 'dashboard',
  source_ref: '',
  status: 'confirmed',
  payment_status: 'unpaid',
  fulfilment_status: 'queued',
  way: 'delivery',
  currency: 'NGN',
  customer: { name: 'Ada Test', phone: '08012345679' },
  delivery: { method: 'delivery', address: '12 Allen Avenue, Ikeja, Lagos' },
  internal_notes: '',
  assignee: '',
  created_at: '2026-12-21T17:03:00Z',
  subtotal: 500000,
  discount_total: 0,
  fees_total: 0,
  total: 500000,
  paid_amount: 0,
  due_amount: 500000,
  lines: [],
  payments: [],
  refunds: [],
  revisions: [],
};

async function setUp(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('@URI@AUTHENTICATED', 'true');
    localStorage.setItem('@URI@USER_TOKENS', JSON.stringify({ accessToken: 'test', refreshToken: 'test' }));
    localStorage.setItem(
      '@URI@USER_DETAILS',
      JSON.stringify({ userId: 'u_test', email: 'test@uri', firstName: 'Test' })
    );
    localStorage.setItem('@URI@ACTIVE_BRAND_ID', 'brnd_personal_u_test');
  });
  // Anything the page asks for that this test doesn't care about: "not found", never the real API. (An empty {} would
  // crash cards that expect their own data, like Money in.)
  await page.route(`${API}/**`, (r) =>
    r.request().url().includes('brand-profile')
      ? r.fulfill({ json: { status: true, responseData: { brand_name: 'E2E', onboarding_completed: true } } })
      : r.fulfill({ status: 404, json: { detail: 'not in this test' } })
  );
  await page.route(`${API}/inbox/business-details`, (r) =>
    r.fulfill({
      json: {
        details: each({}),
        fields: each({}),
        titles: { ...each('Section'), delivery: 'Delivery & pickup' },
        method_types: {},
        can_change_payments: true,
      },
    })
  );
  await page.route(`${API}/delivery/settings`, (r) =>
    r.fulfill({
      json: {
        enabled: true,
        pickup_address: '7 Oba Dosumu Street',
        pickup_name: 'Test Shop',
        pickup_phone: '08012345678',
      },
    })
  );
  const row = (kind: string, amount: number, booking?: string) => ({
    kind,
    amount,
    balance_after: 300000,
    order_id: 'ord_1',
    created_at: '2026-12-22T10:00:00Z',
    ...(booking ? { booking } : {}),
  });
  await page.route(`${API}/delivery/balance`, (r) =>
    r.fulfill({
      json: {
        balance: 300000,
        currency: 'NGN',
        margin_pct: 10,
        // newest first, as the server sends it: one cancelled rider, two bookings Chowdeck refused, the top-up
        history: [
          row('refund', 236500, 'cancelled'),
          row('charge', -236500, 'cancelled'),
          row('refund', 220000, 'failed'),
          row('charge', -220000, 'failed'),
          row('refund', 220000, 'failed'),
          row('charge', -220000, 'failed'),
          { ...row('topup', 300000), order_id: null },
        ],
      },
    })
  );
  await page.route(`${API}/orders?**`, (r) => r.fulfill({ json: { orders: [ORDER], total: 1 } }));
  await page.route(`${API}/orders/ord_1`, (r) => r.fulfill({ json: ORDER }));
  await page.route(`${API}/orders/ord_1/events`, (r) => r.fulfill({ json: { events: [] } }));
  await page.route(`${API}/orders/ord_1/returns`, (r) => r.fulfill({ json: { returns: [] } }));
  await page.route(`${API}/orders/ord_1/notifications`, (r) =>
    r.fulfill({
      json: {
        notifications: [
          {
            id: 'n1',
            kind: 'delivery_booked',
            text: `A rider has been booked for your order ORD-00001. Track it here: ${TRACK} Give the rider this code when it arrives: 5055`,
            channel: '',
            result: 'no_channel',
            created_at: '2026-12-23T07:40:00Z',
          },
        ],
      },
    })
  );
  await page.route(`${API}/delivery/orders/ord_1`, (r) => r.fulfill({ status: 404, json: { detail: 'none' } }));
}

test('a booking Chowdeck refused shows once, as not charged', async ({ page }) => {
  await setUp(page);
  await page.goto('/workspace/?tab=messages&view=settings');
  await page.getByRole('button', { name: 'Business details' }).first().click();
  await page.getByRole('button', { name: 'See history' }).click();

  await expect(page.getByText("Booking didn't go through")).toHaveCount(2);
  await expect(page.getByText('Not charged')).toHaveCount(2);
  // The cancelled rider still shows as a charge and its refund; the refused ones add no charge lines.
  await expect(page.getByText('Rider', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Refund', { exact: true })).toHaveCount(1);
  await expect(page.getByText('Top-up', { exact: true })).toHaveCount(1);
});

test('a long tracking link in a customer message stays inside its box', async ({ page }) => {
  await setUp(page);
  await page.goto('/workspace/?tab=messages&view=orders');
  await page.getByText('ORD-00001').first().click();

  const section = page.getByText('Messages to the customer').locator('..');
  await expect(section.getByText('No chat on file')).toBeVisible();
  const overflow = await section.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  // "No chat on file" stays on one line instead of being squeezed into a column. (Count the text's own lines: the
  // span itself is stretched to the row's height.)
  const lines = await section.getByText('No chat on file').evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  });
  expect(lines).toBe(1);
});

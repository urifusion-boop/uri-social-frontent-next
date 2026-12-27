import { test, expect, Page } from '@playwright/test';

/**
 * Customers pay only through Squad: the order page never shows a shop's own account, never offers to pay on
 * delivery, and has no "I've sent the payment" button. A shop that hasn't set Squad up says it can't take payment yet.
 *
 *   NEXT_PUBLIC_URI_API_BASE_URL=https://api-social-dev.urisocial.com npx next dev -p 3100
 *   BASE_URL=http://localhost:3100 npx playwright test e2e/onebox-squad-only.spec.ts --project=mobile
 */

const API = 'https://api-social-dev.urisocial.com';
const SHOTS = process.env.SHOTS_DIR || '';

const ORDER = {
  shop: { name: 'Naomi’s Prestige', logo: '' },
  channel: 'whatsapp',
  order_number: 'ORD-00012',
  status: 'confirmed',
  payment_status: 'unpaid',
  fulfilment_status: 'unfulfilled',
  currency: 'NGN',
  subtotal: 4_500_000,
  discount_total: 0,
  fees_total: 170_000,
  payment_fee: 145_400,
  tax_total: 0,
  total: 4_815_400,
  paid_amount: 0,
  due_amount: 4_815_400,
  refunded_amount: 0,
  lines: [
    {
      id: 'l1',
      name: 'Bone straight wig, 22 inch',
      variant: 'Natural black',
      quantity: 1,
      unit_amount: 4_500_000,
      was_amount: null,
      line_total: 4_500_000,
      image: '',
      max_quantity: 5,
      problem: '',
      start_at: null,
    },
  ],
  editable: false,
  can_place: false,
  stopped: '',
  details_editable: false,
  has_details: true,
  mine: true,
  customer: { name: 'Ada Obi', phone: '0803 123 4567', email: '' },
  delivery: { method: 'delivery', address: '12 Admiralty Way, Lekki, Lagos', landmark: '' },
  delivery_options: [],
  rider: null,
  needs_address: true,
  returns: '',
  payment_due_at: '2026-12-28T18:00:00Z',
  newer: '',
  progress: [
    { key: 'placed', label: 'Order placed', done: true, now: false, at: '2026-12-27T17:00:00Z' },
    { key: 'paid', label: 'Paid', done: false, now: true, at: null },
    { key: 'packed', label: 'Packed', done: false, now: false, at: null },
  ],
  delivery_note: '',
  delivery_failed: false,
  returnable: {},
  return_reasons: [],
  my_returns: [],
  refund_pending: 0,
  code: null,
  cancel: 'ask',
  cancel_request: null,
  receipt: null,
};

const ONLINE = {
  test: false,
  methods: ['transfer', 'card', 'ussd'],
  last: '',
  waiting: false,
  account: null,
};

// A shop's old saved bank account, as an older server would have sent it: the page must not show it any more.
const OLD_BANK = [
  { type: 'bank', bank_name: 'GTBank', account_name: 'Naomi’s Prestige', account_number: '0123456789' },
];

async function open(page: Page, pay: object) {
  const sent: string[] = [];
  await page.route(`${API}/**`, (r) => {
    const url = r.request().url();
    if (r.request().method() !== 'GET') sent.push(url);
    return url.includes('/checkout/tok_1') && r.request().method() === 'GET'
      ? r.fulfill({ json: { ...ORDER, pay } })
      : r.fulfill({ json: {} });
  });
  await page.goto('/order/?t=tok_1');
  await expect(page.getByText('ORD-00012').first()).toBeVisible();
  return sent;
}

async function noSidewaysScroll(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(extra).toBeLessThanOrEqual(0);
}

test('a shop with Squad: pay online only, nothing else', async ({ page }) => {
  await open(page, {
    state: 'ready',
    online: ONLINE,
    on_delivery: '',
    methods: OLD_BANK,
    note: 'Send proof',
    reference: 'ORD-00012',
  });
  await expect(page.getByRole('region', { name: 'Payment' })).toBeVisible();
  await expect(page.getByText('0123456789')).toHaveCount(0);
  await expect(page.getByText('GTBank')).toHaveCount(0);
  await expect(page.getByText('Send proof')).toHaveCount(0);
  await expect(page.getByText(/pay .* directly/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /I’ve (sent|paid)/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Pay when/ })).toHaveCount(0);
  await expect(page.getByText(/or the order closes/)).toBeVisible();
  // The processing fee is one line in the totals: items total, processing fee, delivery fee, total
  const rows = await page.locator('h2:has-text("Items") ~ div').last().innerText();
  expect(rows.replace(/\s+/g, ' ')).toMatch(
    /Items total ₦45,000 Processing fee ₦1,454 Delivery fee ₦1,700 Total ₦48,154/
  );
  await expect(page.getByText('Payment fee')).toHaveCount(0);
  await noSidewaysScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/squad-ready.png`, fullPage: true });
});

test('a shop without Squad yet: says it can’t take payment, and gives no account', async ({ page }) => {
  await open(page, { state: 'unavailable', online: null, on_delivery: '', methods: [], note: '', reference: '' });
  await expect(
    page.getByText('Naomi’s Prestige can’t take payments here yet. Ask in the chat and they’ll let you know.')
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /I’ve (sent|paid)|Pay when/ })).toHaveCount(0);
  await expect(page.getByText(/or the order closes/)).toHaveCount(0);
  await noSidewaysScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/squad-unavailable.png`, fullPage: true });
});

test('an order that chose pay on delivery before still says so', async ({ page }) => {
  await open(page, {
    state: 'on_delivery',
    online: null,
    on_delivery: 'delivery',
    methods: [],
    note: '',
    reference: '',
  });
  await expect(page.getByText(/when it arrives/)).toBeVisible();
});

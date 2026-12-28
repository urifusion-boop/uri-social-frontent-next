import { test, expect, Page, Route } from '@playwright/test';

/**
 * The shop page: customers look through everything a business sells (photo, description, options, price, never how
 * many are left) and add it to their order, from the chat's own link or with "Add more items" on the order page.
 *
 *   NEXT_PUBLIC_URI_API_BASE_URL=https://api-social-dev.urisocial.com npx next dev -p 3100
 *   BASE_URL=http://localhost:3100 npx playwright test e2e/onebox-shop-page.spec.ts --project=mobile
 */

const API = 'https://api-social-dev.urisocial.com';
const SHOTS = process.env.SHOTS_DIR || '';
const PIC =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="92" height="104"><rect width="92" height="104" fill="#e9c6d5"/></svg>'
  );

const ITEMS = [
  {
    id: 'wig',
    name: 'Bone straight wig',
    description: '100% human hair, soft and full. Comes with a cap and a satin bag.',
    category: 'Wigs',
    image: PIC,
    currency: 'NGN',
    price: 4_180_000,
    from_price: true,
    options: [
      { id: 'v18', name: '18 inch', price: 4_180_000 },
      { id: 'v22', name: '22 inch', price: 4_500_000 },
    ],
    sold_out: false,
    needs_time: false,
  },
  {
    id: 'oil',
    name: 'Hair growth oil',
    description: 'Rosemary and castor oil, 100 ml.',
    category: 'Care',
    image: PIC,
    currency: 'NGN',
    price: 650_000,
    from_price: false,
    options: [],
    sold_out: false,
    needs_time: false,
  },
  {
    id: 'curls',
    name: 'Kinky curls',
    description: 'Back next week.',
    category: 'Wigs',
    image: '',
    currency: 'NGN',
    price: 5_200_000,
    from_price: false,
    options: [],
    sold_out: true,
    needs_time: false,
  },
];

const SHOP = { name: 'Naomi’s Prestige', logo: '' };
const PRICES: Record<string, number> = { v18: 4_180_000, v22: 4_500_000, oil: 650_000 };

async function serve(page: Page) {
  const added: { item_id: string; variant_id?: string; key: string }[] = [];
  const bag = { count: 0, items_total: 0, currency: 'NGN', token: '' };
  await page.route(`${API}/**`, async (r: Route) => {
    const req = r.request();
    const url = req.url();
    if (url.endsWith('/shop/chat_1') || url.endsWith('/checkout/tok_1/shop'))
      return r.fulfill({ json: { shop: SHOP, items: ITEMS, bag, stopped: '' } });
    if (url.endsWith('/shop/chat_1/items') || url.endsWith('/checkout/tok_1/shop/items')) {
      const body = req.postDataJSON();
      added.push(body);
      bag.count += 1;
      bag.items_total += PRICES[body.variant_id || body.item_id];
      bag.token = 'tok_1';
      return r.fulfill({ json: { bag } });
    }
    return r.fulfill({ json: {} });
  });
  return { added, bag };
}

async function noSidewaysScroll(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(extra).toBeLessThanOrEqual(0);
}

test('from the chat link: look through everything, choose an option, add, then go to the order', async ({ page }) => {
  const { added } = await serve(page);
  await page.goto('/shop/?s=chat_1');
  await expect(page.getByRole('heading', { name: 'Everything we have' })).toBeVisible();
  const wig = page.getByRole('listitem').filter({ hasText: 'Bone straight wig' });
  await expect(wig).toContainText('100% human hair');
  await expect(wig).toContainText('From ₦41,800');
  await expect(page.getByText(/left|in stock|available/i)).toHaveCount(0);

  const curls = page.getByRole('listitem').filter({ hasText: 'Kinky curls' });
  await expect(curls).toContainText('Sold out');
  await expect(curls.getByRole('button', { name: /Add/ })).toHaveCount(0);

  await wig.getByRole('button', { name: 'Add Bone straight wig' }).click();
  await expect(wig).toContainText('Choose an option first');
  expect(added).toHaveLength(0);
  await wig.getByRole('radio', { name: '22 inch' }).click();
  await expect(wig).toContainText('₦45,000');
  await wig.getByRole('button', { name: 'Add Bone straight wig, 22 inch' }).click();
  await expect(wig.getByRole('button', { name: /Add/ })).toHaveText('Added ✓');

  await page
    .getByRole('listitem')
    .filter({ hasText: 'Hair growth oil' })
    .getByRole('button', { name: 'Add Hair growth oil' })
    .click();
  const toOrder = page.getByRole('link', { name: /Your order · 2 items/ });
  await expect(toOrder).toContainText('₦51,500');
  await expect(toOrder).toHaveAttribute('href', '/order/?t=tok_1');
  expect(added.map((a) => a.variant_id || a.item_id)).toEqual(['v22', 'oil']);
  expect(new Set(added.map((a) => a.key)).size).toBe(2);
  await noSidewaysScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/shop-page.png`, fullPage: true });
});

test('a link that doesn’t work says so', async ({ page }) => {
  await page.route(`${API}/**`, (r) =>
    r.fulfill({
      status: 404,
      json: { detail: { message: 'This shop link isn’t working. Ask in the chat for a new one.' } },
    })
  );
  await page.goto('/shop/?s=nope');
  await expect(page.getByText('This shop link isn’t working. Ask in the chat for a new one.')).toBeVisible();
});

test('from the order page: Add more items opens the shop and adds to that order', async ({ page }) => {
  const { added } = await serve(page);
  const line = {
    id: 'l1',
    name: 'Hair growth oil',
    variant: '',
    quantity: 1,
    unit_amount: 650_000,
    was_amount: null,
    line_total: 650_000,
    image: '',
    max_quantity: 5,
    problem: '',
    start_at: null,
  };
  const order = {
    shop: SHOP,
    channel: 'whatsapp',
    order_number: 'ORD-00040',
    test: false,
    status: 'awaiting_customer',
    payment_status: 'unpaid',
    fulfilment_status: 'unfulfilled',
    currency: 'NGN',
    subtotal: 650_000,
    discount_total: 0,
    fees_total: 0,
    payment_fee: 0,
    tax_total: 0,
    total: 650_000,
    paid_amount: 0,
    due_amount: 650_000,
    refunded_amount: 0,
    lines: [line],
    editable: true,
    can_place: true,
    stopped: '',
    details_editable: true,
    has_details: false,
    mine: true,
    customer: { name: '', phone: '', email: '' },
    delivery: { method: '', address: '', landmark: '', pickup_at: null, pickup_label: '' },
    delivery_options: [],
    rider: null,
    needs_address: false,
    updates: null,
    returns: '',
    pay: null,
    payment_due_at: null,
    newer: '',
    progress: [],
    delivery_note: '',
    delivery_failed: false,
    returnable: {},
    return_reasons: [],
    my_returns: [],
    refund_pending: 0,
    code: null,
    cancel: '',
    cancel_request: null,
    receipt: null,
  };
  let lines = [line];
  await page.route(`${API}/checkout/tok_1`, (r) =>
    r.fulfill({
      json: {
        ...order,
        lines,
        subtotal: lines.reduce((t, l) => t + l.line_total, 0),
        total: lines.reduce((t, l) => t + l.line_total, 0),
      },
    })
  );
  await page.goto('/order/?t=tok_1');
  await expect(page.getByRole('heading', { name: 'Your bag' })).toBeVisible();
  await page.getByRole('button', { name: '+ Add more items' }).click();
  await expect(page.getByRole('heading', { name: 'Add more items' })).toBeVisible();
  const wig = page.getByRole('listitem').filter({ hasText: 'Bone straight wig' });
  await wig.getByRole('radio', { name: '18 inch' }).click();
  await wig.getByRole('button', { name: 'Add Bone straight wig, 18 inch' }).click();
  await expect(page.getByRole('button', { name: /Back to your bag · 1 item/ })).toBeVisible();
  expect(added).toEqual([expect.objectContaining({ item_id: 'wig', variant_id: 'v18' })]);
  await noSidewaysScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/shop-add-more.png`, fullPage: true });

  lines = [
    line,
    { ...line, id: 'l2', name: 'Bone straight wig', variant: '18 inch', unit_amount: 4_180_000, line_total: 4_180_000 },
  ];
  await page.getByRole('button', { name: /Back to your bag/ }).click();
  await expect(page.getByRole('heading', { name: 'Your bag' })).toBeVisible();
  await expect(page.getByText('Bone straight wig')).toBeVisible();
});

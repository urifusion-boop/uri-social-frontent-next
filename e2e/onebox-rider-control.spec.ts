import { test, expect, Page } from '@playwright/test';

/**
 * The shop decides when its riders are booked, and the owner and customer see the rider once Chowdeck assigns one.
 *
 *  - Delivery settings: booking on or off, any packing time in minutes (quick picks or typed), only while open or any
 *    time. Each change sends only that one setting.
 *  - The owner's order: the rider's name, phone (tap to call), vehicle and each step with its time.
 *  - The customer's order page: who the rider is and a Call button; the phone only on the phone that placed the order.
 *
 *   NEXT_PUBLIC_URI_API_BASE_URL=https://api-social-dev.urisocial.com npx next dev -p 3100
 *   BASE_URL=http://localhost:3100 npx playwright test e2e/onebox-rider-control.spec.ts
 */

const API = 'https://api-social-dev.urisocial.com';
const SHOTS = process.env.SHOTS_DIR || '';
const TUNDE = { name: 'Tunde Bello', phone: '08031112222', vehicle: 'Motorbike', plate: 'LAG-123XY' };

async function signedIn(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('@URI@AUTHENTICATED', 'true');
    localStorage.setItem('@URI@USER_TOKENS', JSON.stringify({ accessToken: 'test', refreshToken: 'test' }));
    localStorage.setItem(
      '@URI@USER_DETAILS',
      JSON.stringify({ userId: 'u_test', email: 'test@uri', firstName: 'Test' })
    );
    localStorage.setItem('@URI@ACTIVE_BRAND_ID', 'brnd_personal_u_test');
  });
  // Anything this test doesn't care about: "not found", never the real API. (An empty {} would crash cards that
  // expect their own data, like Money in.)
  await page.route(`${API}/**`, (r) =>
    r.request().url().includes('brand-profile')
      ? r.fulfill({ json: { status: true, responseData: { brand_name: 'E2E', onboarding_completed: true } } })
      : r.fulfill({ status: 404, json: { detail: 'not in this test' } })
  );
}

async function noSidewaysScroll(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(extra).toBeLessThanOrEqual(0);
}

// ── Delivery settings ────────────────────────────────────────────────────────

async function settingsPage(page: Page) {
  await signedIn(page);
  let current = {
    enabled: true,
    pickup_address: '5 Allen Avenue, Ikeja',
    pickup_name: 'Tolu',
    pickup_phone: '08035550142',
    auto_book: true,
    packing_minutes: 0,
    only_when_open: true,
    auto_missing: [] as string[],
  };
  const sent: Record<string, unknown>[] = [];
  await page.route(`${API}/inbox/business-details`, (r) =>
    r.fulfill({
      json: {
        details: { payments: {}, delivery: {}, orders: {}, returns: {}, contact: {} },
        fields: { payments: {}, delivery: {}, orders: {}, returns: {}, contact: {} },
        titles: {
          payments: 'Payments',
          delivery: 'Delivery & pickup',
          orders: 'Orders',
          returns: 'Returns',
          contact: 'Contact',
        },
        method_types: {},
        can_change_payments: true,
      },
    })
  );
  await page.route(`${API}/delivery/settings`, (r) => {
    if (r.request().method() === 'PUT') {
      const body = r.request().postDataJSON();
      sent.push(body);
      current = { ...current, ...body };
    }
    return r.fulfill({ json: current });
  });
  await page.route(`${API}/delivery/balance`, (r) =>
    r.fulfill({ json: { balance: 500000, currency: 'NGN', margin_pct: 10, history: [] } })
  );
  await page.goto('/workspace/?tab=messages&view=business');
  await expect(page.getByText('Book a Chowdeck rider for me when an order is paid').first()).toBeVisible();
  return sent;
}

test('the shop picks when riders are booked, and each change sends only that setting', async ({ page }) => {
  const sent = await settingsPage(page);
  await expect(page.getByText('The moment the payment is confirmed.', { exact: false })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Straight away' })).toHaveAttribute('aria-checked', 'true');

  await page.getByRole('radio', { name: '15 minutes' }).click();
  await expect.poll(() => sent.at(-1)).toEqual({ packing_minutes: 15 });
  await expect(page.getByText('15 minutes after the payment is confirmed', { exact: false })).toBeVisible();

  // Any number of minutes, not only the quick picks.
  await page.getByLabel('Or after').fill('2');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => sent.at(-1)).toEqual({ packing_minutes: 2 });
  await expect(page.getByText('2 minutes after the payment is confirmed', { exact: false })).toBeVisible();

  await page.getByRole('switch', { name: 'Only book riders during my opening hours' }).click();
  await expect.poll(() => sent.at(-1)).toEqual({ only_when_open: false });
  await expect(page.getByText('Off: riders are booked any time, day or night.')).toBeVisible();

  await noSidewaysScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/rider-settings.png`, fullPage: true });

  await page.getByRole('switch', { name: 'Book a Chowdeck rider for me when an order is paid' }).click();
  await expect.poll(() => sent.at(-1)).toEqual({ auto_book: false });
  await expect(page.getByText('Off: you book each rider from the order yourself.')).toBeVisible();
  await expect(page.getByText('When to book the rider')).toHaveCount(0);
});

test('a packing time that isn’t whole minutes up to a day is not sent', async ({ page }) => {
  const sent = await settingsPage(page);
  await page.getByLabel('Or after').fill('2000');
  await expect(page.getByRole('alert').filter({ hasText: 'from 0 to 1,440' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await page.getByLabel('Or after').fill('1.5');
  await expect(page.getByRole('alert').filter({ hasText: 'from 0 to 1,440' })).toBeVisible();
  expect(sent).toEqual([]);
});

// ── The owner's order ────────────────────────────────────────────────────────

const OWNER_ORDER = {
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
  delivery: {
    method: 'delivery',
    address: '12 Admiralty Way, Lekki, Lagos',
    fee: 0,
    tracking_url: 'https://track.example/1',
  },
  internal_notes: '',
  assignee: '',
  created_at: '2026-12-28T09:00:00Z',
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

async function ownerOrder(page: Page, job: object, balance = 500000, auto: object | null = null) {
  await signedIn(page);
  await page.route(`${API}/delivery/orders/ord_1/auto`, (r) => r.fulfill({ json: { auto, balance } }));
  await page.route(`${API}/orders?**`, (r) => r.fulfill({ json: { orders: [OWNER_ORDER], total: 1 } }));
  await page.route(`${API}/orders/ord_1`, (r) => r.fulfill({ json: OWNER_ORDER }));
  await page.route(`${API}/orders/ord_1/events`, (r) => r.fulfill({ json: { events: [] } }));
  await page.route(`${API}/orders/ord_1/returns`, (r) => r.fulfill({ json: { returns: [] } }));
  await page.route(`${API}/orders/ord_1/notifications`, (r) => r.fulfill({ json: { notifications: [] } }));
  await page.route(`${API}/delivery/settings`, (r) =>
    r.fulfill({ json: { enabled: true, pickup_address: '5 Allen Avenue' } })
  );
  await page.route(`${API}/delivery/balance`, (r) =>
    r.fulfill({ json: { balance, currency: 'NGN', margin_pct: 10, history: [] } })
  );
  await page.route(`${API}/delivery/orders/ord_1`, (r) => r.fulfill({ json: job }));
  await page.goto('/workspace/?tab=messages&view=orders');
  await page.getByText('ORD-00001').first().click();
}

test('the owner sees the assigned rider, can call them, and sees each step with its time', async ({ page }) => {
  await ownerOrder(page, {
    id: 'job_1',
    status: 'awaiting_pickup',
    price: 220000,
    tracking_url: 'https://track.example/1',
    delivery_pin: '4821',
    driver: TUNDE,
    booked_at: '2026-12-28T09:01:00Z',
    rider_at: '2026-12-28T09:03:00Z',
    history: [
      { status: 'preparing', at: '2026-12-28T09:01:00Z' },
      { status: 'awaiting_pickup', at: '2026-12-28T09:12:00Z' },
    ],
  });
  await expect(page.getByText('The rider is at your pickup. Hand the order over.')).toBeVisible();
  const card = page.getByTestId('rider-card');
  await expect(card).toContainText('Tunde Bello');
  await expect(card).toContainText('08031112222 · Motorbike · LAG-123XY');
  await expect(card.getByRole('link', { name: 'Call' })).toHaveAttribute('href', 'tel:08031112222');
  const steps = page.getByRole('list', { name: 'Delivery progress' });
  await expect(steps.getByRole('listitem')).toHaveText([
    /Booked.*\(done\)/,
    /Rider assigned.*\(done\)/,
    /At your pickup.*\(done\)/,
    /Picked up.*\(not yet\)/,
    /Delivered.*\(not yet\)/,
  ]);
  await expect(page.getByRole('button', { name: 'Cancel the rider' })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/rider-owner.png` });
});

test('before Chowdeck names a rider the owner is told it is finding one', async ({ page }) => {
  await ownerOrder(page, {
    id: 'job_1',
    status: 'preparing',
    price: 220000,
    driver: {},
    booked_at: '2026-12-28T09:01:00Z',
  });
  await expect(page.getByText('Chowdeck is finding a rider.')).toBeVisible();
  await expect(page.getByTestId('rider-card')).toHaveCount(0);
});

// ── The customer's order page ────────────────────────────────────────────────

const PLACED = {
  shop: { name: 'Naomi’s Prestige', logo: '' },
  channel: 'whatsapp',
  order_number: 'ORD-00012',
  status: 'confirmed',
  payment_status: 'paid',
  fulfilment_status: 'unfulfilled',
  currency: 'NGN',
  subtotal: 500_000,
  discount_total: 0,
  fees_total: 236_500,
  payment_fee: 19_100,
  tax_total: 0,
  total: 755_600,
  paid_amount: 755_600,
  due_amount: 0,
  refunded_amount: 0,
  lines: [
    {
      id: 'l1',
      name: 'Tote bag',
      variant: '',
      quantity: 1,
      unit_amount: 500_000,
      was_amount: null,
      line_total: 500_000,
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
  delivery: { method: 'delivery', address: '12 Akoka Road, Yaba, Lagos', landmark: '' },
  delivery_options: [],
  needs_address: false,
  returns: '',
  payment_due_at: null,
  newer: '',
  progress: [
    { key: 'placed', label: 'Order placed', done: true, now: false, at: '2026-12-28T09:00:00Z' },
    { key: 'paid', label: 'Payment confirmed', done: true, now: false, at: '2026-12-28T09:00:30Z' },
    { key: 'packed', label: 'Packed', done: false, now: true, at: null },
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
  pay: { state: 'paid', online: null, on_delivery: '', methods: [], note: '', reference: '' },
};

async function customerPage(page: Page, rider: object) {
  await page.route(`${API}/**`, (r) =>
    r.request().url().includes('/checkout/tok_1') && r.request().method() === 'GET'
      ? r.fulfill({ json: { ...PLACED, rider } })
      : r.fulfill({ json: {} })
  );
  await page.goto('/order/?t=tok_1');
  await expect(page.getByText('ORD-00012').first()).toBeVisible();
}

test('the customer sees who their rider is and can call them', async ({ page }) => {
  await customerPage(page, {
    tracking_url: 'https://track.example/1',
    code: '4821',
    has_code: true,
    step: 'at_pickup',
    assigned: true,
    rider: TUNDE,
  });
  const card = page.getByTestId('rider');
  await expect(card).toContainText('Your rider is picking up your order');
  await expect(card).toContainText('Tunde Bello');
  await expect(card).toContainText('Motorbike · LAG-123XY');
  await expect(card.getByRole('link', { name: 'Call Tunde Bello' })).toHaveAttribute('href', 'tel:08031112222');
  await expect(card.getByRole('link', { name: 'Follow the rider' })).toBeVisible();
  await expect(card).toContainText('4821');
  await noSidewaysScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/rider-customer.png`, fullPage: true });
});

test('a shared link shows the rider but not their phone, and before assignment says one is being found', async ({
  page,
}) => {
  await customerPage(page, {
    tracking_url: 'https://track.example/1',
    code: '',
    has_code: true,
    step: 'on_the_way',
    assigned: true,
    rider: { name: 'Tunde Bello', vehicle: 'Motorbike' },
  });
  const card = page.getByTestId('rider');
  await expect(card).toContainText('Your rider is bringing your order');
  await expect(card.getByRole('link', { name: /^Call/ })).toHaveCount(0);

  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await customerPage(page, {
    tracking_url: 'https://track.example/1',
    code: '4821',
    has_code: true,
    step: 'booked',
    assigned: false,
  });
  await expect(page.getByTestId('rider')).toContainText('A rider is being found for your order');
});

// ── When Uri couldn't book the rider ─────────────────────────────────────────

async function notBooked(page: Page, auto: object, balance: number) {
  await ownerOrder(
    page,
    { id: 'job_1', status: 'failed', failure: 'low_balance', price: 693000, created_at: '2026-12-28T09:19:41Z' },
    balance,
    auto
  );
}

test('a low balance is explained with the rider price and a top-up for the difference', async ({ page }) => {
  await notBooked(
    page,
    { state: 'waiting', problem: 'low_balance', tries: 0, most_tries: 3, next_at: '2026-12-28T09:49:41Z', error: '' },
    351500
  );
  const box = page.getByRole('alert').filter({ hasText: 'Rider not booked' });
  await expect(box).toContainText('your delivery balance is too low');
  await expect(box).toContainText('This rider costs ₦6,930 and your balance is ₦3,515');
  await expect(box).toContainText('Uri books the rider by itself within seconds');
  await expect(page.getByRole('button', { name: 'Top up ₦3,415' })).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/rider-low-balance.png` });
});

test('chowdeck refusing says which try it was, when the next is, and lets the shop try now', async ({ page }) => {
  await notBooked(
    page,
    {
      state: 'retrying',
      problem: '',
      tries: 1,
      most_tries: 3,
      next_at: '2026-12-28T09:30:00Z',
      error: 'no riders nearby',
    },
    900000
  );
  const box = page.getByRole('alert').filter({ hasText: 'Chowdeck couldn’t take it' });
  await expect(box).toContainText('try 1 of 3');
  await expect(box).toContainText('Chowdeck said: no riders nearby');
  await expect(box).toContainText('Uri tries again at');
  await expect(page.getByRole('button', { name: 'Try again: get a rider price' })).toBeVisible();
});

test('after Uri gives up the shop is told and can try again', async ({ page }) => {
  await notBooked(
    page,
    { state: 'gave_up', problem: '', tries: 3, most_tries: 3, next_at: null, error: 'no riders nearby' },
    900000
  );
  const box = page.getByRole('alert').filter({ hasText: 'Chowdeck refused 3 times' });
  await expect(box).toContainText('Uri has stopped trying by itself');
  await expect(page.getByRole('button', { name: 'Try again: get a rider price' })).toBeVisible();
});

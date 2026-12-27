import { test, expect, Page, Route } from '@playwright/test';

/**
 * Delivery priced by distance: for a shop that delivers through Chowdeck, the order page works out the delivery fee
 * from the shop's pickup point to the address the customer types, shows it as "From … to …", and the review shows it
 * as a line in the totals with the same route.
 *
 *   NEXT_PUBLIC_URI_API_BASE_URL=https://api-social-dev.urisocial.com npx next dev -p 3100
 *   BASE_URL=http://localhost:3100 npx playwright test e2e/onebox-delivery-by-distance.spec.ts --project=mobile
 */

const API = 'https://api-social-dev.urisocial.com';
const SHOTS = process.env.SHOTS_DIR || '';
const ADDRESS = '12 Admiralty Way, Lekki, Lagos';
const FAR = '9 Bode Thomas Street, Surulere, Lagos';

const LINE = {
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
};

const BAG = {
  shop: { name: 'Naomi’s Prestige', logo: '' },
  channel: 'whatsapp',
  order_number: 'ORD-00031',
  test: false,
  status: 'awaiting_customer',
  payment_status: 'unpaid',
  fulfilment_status: 'unfulfilled',
  currency: 'NGN',
  subtotal: 4_500_000,
  discount_total: 0,
  fees_total: 0,
  payment_fee: 0,
  tax_total: 0,
  total: 4_500_000,
  paid_amount: 0,
  due_amount: 4_500_000,
  refunded_amount: 0,
  lines: [LINE],
  editable: true,
  can_place: true,
  stopped: '',
  details_editable: true,
  has_details: false,
  mine: true,
  customer: { name: '', phone: '', email: '' },
  delivery: { method: '', address: '', landmark: '', pickup_at: null, pickup_label: '' },
  delivery_options: [
    { method: 'delivery', fee: 0, by_distance: true, from: 'Lekki Phase 1, Lagos', areas: '', fees: '', time: '' },
    { method: 'pickup', fee: 0, where: 'Lekki Phase 1, 9 to 6', times: [] },
  ],
  rider: null,
  needs_address: true,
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

const PRICES: Record<string, number> = { [ADDRESS]: 165_000, [FAR]: 297_000 };

async function open(page: Page) {
  const asked: string[] = [];
  let order: Record<string, unknown> = BAG;
  await page.route(`${API}/**`, async (r: Route) => {
    const req = r.request();
    const url = req.url();
    if (url.endsWith('/delivery-price')) {
      const address = (req.postDataJSON() as { address: string }).address;
      asked.push(address);
      return PRICES[address]
        ? r.fulfill({ json: { price: PRICES[address], from: 'Lekki Phase 1, Lagos', to: address } })
        : r.fulfill({
            status: 422,
            json: {
              detail: {
                message: 'We couldn’t find that address. Add the street, area and city.',
                reason: 'unpriced',
                fields: { address: 'We couldn’t find that address. Add the street, area and city.' },
              },
            },
          });
    }
    if (url.endsWith('/details') && req.method() === 'PUT') {
      const d = req.postDataJSON() as { name: string; phone: string; address: string };
      const fee = PRICES[d.address] ?? 0;
      order = {
        ...BAG,
        has_details: true,
        customer: { name: d.name, phone: d.phone, email: '' },
        delivery: { method: 'delivery', address: d.address, landmark: '', pickup_at: null, pickup_label: '' },
        delivery_options: [{ ...BAG.delivery_options[0], fee }, BAG.delivery_options[1]],
        fees_total: fee,
        total: 4_500_000 + fee,
        due_amount: 4_500_000 + fee,
        key: 'k1',
      };
      return r.fulfill({ json: order });
    }
    return url.includes('/checkout/tok_1') ? r.fulfill({ json: order }) : r.fulfill({ json: {} });
  });
  await page.goto('/order/?t=tok_1');
  await expect(page.getByText('ORD-00031').first()).toBeVisible();
  return asked;
}

async function noSidewaysScroll(page: Page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(extra).toBeLessThanOrEqual(0);
}

test('the delivery fee is worked out from the shop to the address typed, and shown in the totals', async ({ page }) => {
  const asked = await open(page);
  await expect(page.getByText('The delivery fee is added once you enter your address.')).toBeVisible();
  await page.getByRole('button', { name: 'Continue' }).click();

  const deliver = page.getByRole('radio', { name: /Deliver it/ });
  await expect(deliver).toContainText('By distance');
  await deliver.click();
  const price = page.getByTestId('delivery-price');
  await expect(price).toContainText('Worked out from Lekki Phase 1, Lagos to your address');

  await page.getByLabel('Full name').fill('Ada Obi');
  await page.getByLabel('Phone number for the rider').fill('0803 123 4567');
  await page.getByLabel('Delivery address').fill(FAR);
  await expect(price).toContainText(`From Lekki Phase 1, Lagos to ${FAR}`);
  await expect(price).toContainText('₦2,970');
  await expect(deliver).toContainText('₦2,970');

  // A nearer address costs less
  await page.getByLabel('Delivery address').fill(ADDRESS);
  await expect(price).toContainText(`From Lekki Phase 1, Lagos to ${ADDRESS}`);
  await expect(price).toContainText('₦1,650');
  expect(asked).toEqual([FAR, ADDRESS]);
  await noSidewaysScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/distance-details.png`, fullPage: true });

  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByText(`From Lekki Phase 1, Lagos to ${ADDRESS}`)).toBeVisible();
  const totals = (await page.getByText('Total', { exact: true }).locator('xpath=../..').innerText()).replace(
    /\s+/g,
    ' '
  );
  expect(totals).toContain('Items total ₦45,000 Delivery fee ₦1,650');
  expect(totals).toContain('Total ₦46,650');
  await noSidewaysScroll(page);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/distance-review.png`, fullPage: true });
});

test('an address that can’t be priced says what to fix', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('radio', { name: /Deliver it/ }).click();
  await page.getByLabel('Delivery address').fill('Somewhere unknown');
  await expect(page.getByTestId('delivery-price')).toContainText('We couldn’t find that address');
  await noSidewaysScroll(page);
});

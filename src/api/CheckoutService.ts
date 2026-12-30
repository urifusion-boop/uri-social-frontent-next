// The customer's checkout page. Public: no account and no sign-in, so it never uses the workspace's http client.
// Money is in minor units; the server sets every price.

export type LineProblem = '' | 'gone' | 'sold_out' | 'not_enough' | 'needs_quote' | 'pick_time' | 'no_times';

export interface CheckoutLine {
  id: string;
  name: string;
  variant: string;
  quantity: number;
  unit_amount: number | null;
  was_amount: number | null;
  line_total: number;
  image: string;
  max_quantity: number;
  problem: LineProblem;
  needs_time?: boolean;
  start_at: string | null;
  timezone?: string;
  slots?: { start_at: string; remaining: number }[];
}

export interface PayMethod {
  type: 'bank' | 'link' | 'mobile' | 'cash' | 'other';
  preferred?: boolean;
  bank_name?: string;
  account_name?: string;
  account_number?: string;
  extra?: string;
  provider?: string;
  url?: string;
  number?: string;
  when?: string;
  name?: string;
  details?: string;
}

// 'any' opens the gateway's own page, where card, bank transfer, OPay, PalmPay and USSD are all offered.
export type OnlineMethod = 'card' | 'transfer' | 'ussd' | 'any';

export interface OnlinePay {
  /** no real money moves */
  test: boolean;
  methods: OnlineMethod[];
  /** how the last try ended, when it ended badly */
  last: '' | 'failed' | 'returned';
  /** a payment was started and hasn't been settled yet */
  waiting: boolean;
  /** test mode: a Squad page is open, so its test transfer can be sent from here */
  test_page?: boolean;
  account: {
    bank_name: string;
    account_name: string;
    account_number: string;
    amount: number;
    expires_at: string;
  } | null;
}

export interface DeliveryOption {
  method: 'delivery' | 'pickup';
  /** delivery priced by distance: the price for the address on the order, 0 until there is one */
  fee: number;
  /** The shop delivers through Chowdeck: the price is worked out from `from` to the customer's own address. */
  by_distance?: boolean;
  /** by_distance: the area of the shop's pickup point, never its house number */
  from?: string;
  /** pickup: the times a customer can choose, soonest first; absent or empty when the shop set no hours */
  times?: { at: string; label: string }[];
  areas?: string;
  fees?: string;
  time?: string;
  where?: string;
}

/** The rider the shop booked. The code and the rider's phone show only on the browser that placed the order. */
export interface Rider {
  tracking_url: string;
  code: string;
  has_code: boolean;
  /** booked: Chowdeck is finding a rider · at_pickup: at the shop · on_the_way: carrying it */
  step?: 'booked' | 'at_pickup' | 'on_the_way';
  /** Chowdeck has named a rider */
  assigned?: boolean;
  rider?: { name?: string; phone?: string; vehicle?: string; plate?: string; photo?: string };
}

export interface ProgressStep {
  key: string;
  label: string;
  done: boolean;
  /** what is happening at this moment */
  now: boolean;
  at: string | null;
}

export interface MyReturn {
  id: string;
  item: string;
  reason: string;
  status: 'requested' | 'approved' | 'rejected' | 'received' | 'resolved';
  note: string;
  at: string;
  wants?: '' | 'exchange' | 'refund';
  /** only on the browser that placed the order */
  photos?: string[];
}

export interface ReturnRequest {
  line_id: string;
  quantity: number;
  reason: string;
  note: string;
  wants: string;
  photos: string[];
}

export interface Checkout {
  shop: { name: string; logo: string; color: string };
  channel: string;
  order_number: string;
  status: string;
  payment_status: string;
  fulfilment_status: string;
  currency: string;
  subtotal: number;
  discount_total: number;
  fees_total: number;
  /** Squad's and Uri's fees, added to the total when the shop lets customers pay them. */
  payment_fee?: number;
  tax_total: number;
  total: number;
  paid_amount: number;
  due_amount: number;
  refunded_amount: number;
  lines: CheckoutLine[];
  editable: boolean;
  can_place: boolean;
  /** why an order can't be placed right now: the shop paused checkout, or turned buying off on this chat app */
  stopped?: '' | 'paused' | 'channel_off';
  details_editable: boolean;
  has_details: boolean;
  /** this browser typed the details, so it may see them */
  mine: boolean;
  customer: { name: string; phone: string; email: string };
  delivery: { method: string; address: string; landmark: string; pickup_at?: string | null; pickup_label?: string };
  /** the shop's own test order: nothing real happens */
  test?: boolean;
  delivery_options: DeliveryOption[];
  updates?: UpdateChoice | null;
  rider: Rider | null;
  needs_address: boolean;
  returns: string;
  pay: {
    /**
     * Customers pay only through Squad. "unavailable": the shop hasn't set Squad up yet. "claimed", "on_delivery" and
     * "shop_sends" only come from orders made before paying the shop directly and paying on delivery were taken away.
     */
    state: 'ready' | 'unavailable' | 'claimed' | 'shop_sends' | 'shop_first' | 'on_delivery' | 'test';
    /** set only on an order that chose to pay on delivery before it was taken away */
    on_delivery?: '' | 'delivery' | 'pickup';
    /** always empty now: customers are never given a shop's own account */
    methods: PayMethod[];
    note: string;
    reference: string;
    /** paying by card, transfer or USSD, when the shop takes it */
    online?: OnlinePay | null;
  } | null;
  /** the page to open next, right after choosing how to pay */
  pay_url?: string;
  payment_due_at: string | null;
  newer: string;
  progress: ProgressStep[];
  /** what the shop said about the delivery, such as the rider's number */
  delivery_note: string;
  delivery_failed: boolean;
  /** line id to how many of it can still be sent back */
  returnable: Record<string, number>;
  return_reasons: { key: string; label: string }[];
  my_returns: MyReturn[];
  refund_pending: number;
  /** the discount code on the order; amount is 0 while the bag is below its smallest order */
  code: { code: string; amount: number; min_total: number } | null;
  /** "now" closes it at once, "ask" lets the shop decide */
  cancel: '' | 'now' | 'ask';
  cancel_request: { status: 'asked' | 'declined'; note: string; at: string } | null;
  /** Once the shop marks it delivered: the customer says it arrived ("confirmed") or hasn't ("disputed"). */
  receipt?: Receipt | null;
}

export interface Receipt {
  state: 'waiting' | 'confirmed' | 'disputed';
  by: '' | 'customer' | 'chat' | 'code' | 'auto';
  note: string;
  asked_at: string | null;
  at: string | null;
  /** waiting: when it counts as received if the customer says nothing */
  auto_at: string | null;
}

export interface CheckoutDetails {
  name: string;
  phone: string;
  email: string;
  method: string;
  address: string;
  landmark: string;
  /** pickup: one of the option's times */
  pickup_at: string;
  /** Instagram and Messenger buyers: where later updates go */
  updates?: UpdateWay;
}

export type UpdateWay = 'chat' | 'whatsapp' | 'email';

/** Instagram and Messenger only let a shop write for a day, so the buyer picks where later updates go. */
export interface UpdateChoice {
  options: UpdateWay[];
  default: UpdateWay;
  chosen: UpdateWay;
  channel: 'instagram' | 'messenger';
}

export class CheckoutProblem extends Error {
  constructor(
    message: string,
    /** 0 when the request never reached the server */
    readonly status: number,
    readonly reason = '',
    readonly fields: Record<string, string> = {}
  ) {
    super(message);
  }
}

const keyName = (token: string) => `uri-checkout-${token}`;
const savedKey = (token: string) => {
  try {
    return localStorage.getItem(keyName(token)) ?? '';
  } catch {
    return '';
  }
};

async function call(token: string, path = '', method = 'GET', body?: object): Promise<Checkout> {
  const base = process.env.NEXT_PUBLIC_URI_API_BASE_URL ?? '';
  const key = savedKey(token);
  let res: Response;
  try {
    res = await fetch(`${base}/checkout/${encodeURIComponent(token)}${path}`, {
      method,
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', ...(key ? { 'X-Checkout-Key': key } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CheckoutProblem('No internet connection. Your order is safe, so try again in a moment.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = data?.detail;
    throw new CheckoutProblem(
      typeof d?.message === 'string' ? d.message : 'That did not work. Try again.',
      res.status,
      d?.reason ?? '',
      d?.fields ?? {}
    );
  }
  if (data.key) {
    try {
      localStorage.setItem(keyName(token), data.key);
    } catch {
      /* private browsing: the page still works, it just can't show the details again later */
    }
  }
  return data as Checkout;
}

/** Delivery to an address, from the shop's pickup point: what it costs, before the details are saved. */
export interface DeliveryPrice {
  price: number;
  from: string;
  to: string;
}

/** One photo for a return. Gives back its id, to send with the request. */
async function addPhoto(token: string, file: File): Promise<string> {
  const body = new FormData();
  body.append('file', file);
  let res: Response;
  try {
    res = await fetch(
      `${process.env.NEXT_PUBLIC_URI_API_BASE_URL ?? ''}/checkout/${encodeURIComponent(token)}/photos`,
      {
        method: 'POST',
        body,
      }
    );
  } catch {
    throw new CheckoutProblem('No internet connection. Try that photo again in a moment.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new CheckoutProblem(data?.detail?.message ?? 'That photo didn’t upload. Try again.', res.status);
  return data.id;
}

export const CheckoutService = {
  addPhoto,
  setCode: (token: string, code: string) => call(token, '/code', 'PUT', { code }),
  cancel: (token: string, reason: string) => call(token, '/cancel', 'POST', { reason }),
  /** "Add more items": reopen a placed-but-unpaid order so it can be changed again */
  reopen: (token: string) => call(token, '/reopen', 'POST'),
  received: (token: string, got: boolean, note = '') => call(token, '/received', 'POST', { got, note }),
  get: (token: string) => call(token),
  setLine: (token: string, id: string, change: { quantity?: number; start_at?: string }) =>
    call(token, '/lines', 'PATCH', { lines: [{ id, ...change }] }),
  saveDetails: (token: string, details: CheckoutDetails) => call(token, '/details', 'PUT', details),
  deliveryPrice: (token: string, address: string) =>
    call(token, '/delivery-price', 'POST', { address }) as unknown as Promise<DeliveryPrice>,
  place: (token: string, expectedTotal: number) => call(token, '/place', 'POST', { expected_total: expectedTotal }),
  testPay: (token: string) => call(token, '/test-pay', 'POST'),
  pay: (token: string, method: OnlineMethod) => call(token, '/pay', 'POST', { method }),
  askReturn: (token: string, body: ReturnRequest) => call(token, '/returns', 'POST', body),
  /** test mode only: Squad's test bank pays our own account number, or the one Squad's page showed when given */
  testTransfer: (token: string, accountNumber?: string) =>
    call(token, '/pay/test-transfer', 'POST', accountNumber ? { account_number: accountNumber } : undefined),
};

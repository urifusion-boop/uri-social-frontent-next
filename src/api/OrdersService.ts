import { UriHttpClient } from '@/src/configs/http.config';

// Orders. Money is in minor units (kobo, cents); the server sets every price and total.

export type OrderStatus =
  | 'draft'
  | 'awaiting_customer'
  | 'confirmed'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'expired';
export type PaymentStatus =
  | 'unpaid'
  | 'pending'
  | 'partially_paid'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'partially_refunded';
export type FulfilmentStatus =
  | 'not_started'
  | 'queued'
  | 'processing'
  | 'packed'
  | 'on_the_way'
  | 'partially_fulfilled'
  | 'fulfilled'
  | 'delivery_failed';
export type LineFulfilment = 'queued' | 'processing' | 'packed' | 'on_the_way' | 'fulfilled' | 'delivery_failed';

export interface OrderLine {
  id: string;
  catalog_item_id: string;
  variant_id: string | null;
  quantity: number;
  currency: string;
  unit_amount: number | null;
  line_total: number;
  needs_quote: boolean;
  fulfilment_status: string;
  fulfilment_reference?: string;
  snapshot: { name: string; variant: string; sku: string };
}

export interface OrderPayment {
  id: string;
  reference: string;
  amount: number;
  status: string;
  currency?: string;
  source: string;
  method?: string;
  /** started on the customer's checkout page */
  online?: { provider: string; method: string; state: string; test: boolean };
  created_at: string;
  confirmed_at?: string;
}

/** Where a business's online payments go. Fees are in kobo. */
export interface Payouts {
  available: boolean;
  test: boolean;
  on: boolean;
  bank_code: string;
  account_number: string;
  account_name: string;
  linked: boolean;
  problem: string;
  can_edit: boolean;
  banks: { code: string; name: string }[];
  fee_percent: number;
  fee_most: number;
}

export interface FeeLine {
  id: string;
  kind: 'sale' | 'payment';
  order_number: string;
  sale: number;
  fee: number;
  /** kept from an online payment already */
  taken: number;
  /** what this line adds to the balance; a payment takes away */
  amount: number;
  at: string;
}

/** What the business owes Uri. Money is in kobo. */
export interface UriFees {
  available: boolean;
  balance: number;
  limit: number;
  days: number;
  /** customers aren't shown the shop's own bank details until it's paid */
  paused: boolean;
  /** when that happens if nothing is paid */
  pause_at: string | null;
  /** shops may be paid directly at all */
  direct: boolean;
  can_pay: boolean;
  test: boolean;
  lines: FeeLine[];
  next: string | null;
}

export interface DiscountCode {
  code: string;
  kind: 'percent' | 'amount';
  /** a percentage, or kobo */
  value: number;
  min_total: number;
  max_uses: number | null;
  once: boolean;
  ends_on: string;
  currency: string;
  used: number;
  state: 'on' | 'off' | 'ended' | 'used_up';
}

export interface NewCode {
  code: string;
  kind: 'percent' | 'amount';
  value: number | null;
  min_total: number | null;
  max_uses: number | null;
  once: boolean;
  ends_on: string;
}

/** Buy buttons in the chat, pausing checkout, buying on each chat app, pay on delivery, and the discount codes. */
export interface Selling {
  buttons: boolean;
  paused: boolean;
  on_delivery: boolean;
  channels_off: string[];
  channels: { key: string; name: string; on: boolean }[];
  codes: DiscountCode[];
  can_edit: boolean;
}

export type SellingSwitches = Partial<Pick<Selling, 'buttons' | 'paused' | 'on_delivery' | 'channels_off'>>;

/** Updates sent on WhatsApp once 24 hours have passed. Meta approves each message for the business's own number. */
export interface OrderUpdates {
  connected: boolean;
  numbers: string[];
  on: boolean;
  updates: { key: string; text: string; state: 'approved' | 'waiting' | 'not_sent' | 'refused'; reason: string }[];
  problem: string;
  can_edit: boolean;
}

export interface OrderRevision {
  number: number;
  reason: string;
  created_at: string;
  before: { total: number };
  after: { total: number };
}

export interface OrderRider {
  /** price: it costs more than the customer paid, so nothing is booked until the shop agrees */
  state:
    | 'booking'
    | 'unsure'
    | 'finding'
    | 'coming'
    | 'out'
    | 'delivered'
    | 'cancelled'
    | 'stopped'
    | 'failed'
    | 'price';
  company: string;
  /** no real rider moves */
  test: boolean;
  name: string;
  phone: string;
  track: string;
  code: string;
  problem: string;
  /** what the rider costs, and what the customer paid for delivery that is still unspent */
  fee: number;
  paid: number;
}

/** Riders customers can choose at checkout, and where they collect from. */
export interface RiderSettings {
  available: boolean;
  test: boolean;
  real_prices: boolean;
  on: boolean;
  address: string;
  contact_name: string;
  contact_phone: string;
  can_edit: boolean;
}

export interface Order {
  id: string;
  order_number: string;
  public_token: string;
  source: string;
  source_ref: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  fulfilment_status: FulfilmentStatus;
  currency: string;
  subtotal: number;
  discount_total: number;
  fees_total: number;
  total: number;
  paid_amount: number;
  due_amount: number;
  customer: { name?: string; phone?: string; email?: string; handle?: string; channel?: string };
  delivery: { method?: string; address?: string; recipient?: string; phone?: string; instructions?: string };
  internal_notes: string;
  assignee: string;
  refund_due?: boolean;
  overpaid_amount?: number;
  /** the customer tapped “I've sent the payment”; nothing is paid until it is recorded or confirmed */
  payment_claimed_at?: string;
  /** the customer pays when it is handed over */
  pay_on_delivery?: boolean;
  cancel_reason?: string;
  exception_flags?: { line_id: string; reason: string }[];
  created_at: string;
  confirmed_at?: string;
  payment_due_at?: string | null;
  line_count?: number;
  way?: 'delivery' | 'pickup' | 'service';
  /** how far the undelivered part has got, and the step that comes after it; empty when nothing is left */
  stage?: string;
  next_step?: '' | 'packed' | 'on_the_way' | 'fulfilled';
  delivery_note?: string;
  /** the customer chose a rider and one can be sent now */
  can_send_rider?: boolean;
  rider?: OrderRider | null;
  /** the customer asked to cancel from their order page */
  cancel_request?: { status: 'asked' | 'declined'; reason: string; note?: string; at: string };
  code?: { code: string; amount: number } | null;
  /** the customer asked to return something and nobody has answered yet */
  return_asked?: boolean;
  lines: OrderLine[];
  payments?: OrderPayment[];
  refunds?: OrderRefund[];
  refunded_amount?: number;
  /** what Uri keeps from the part paid online */
  uri_fee?: number;
  revisions?: OrderRevision[];
}

export interface OrderRefund {
  id: string;
  amount: number;
  reason: string;
  status: 'requested' | 'completed';
  created_at: string;
}

export interface OrderReturn {
  id: string;
  line_id: string;
  quantity: number;
  reason: string;
  status: 'requested' | 'approved' | 'rejected' | 'received' | 'resolved';
  disposition?: string;
  requested_by?: string;
  decision_note?: string;
  wants?: '' | 'exchange' | 'refund';
  photos?: string[];
  created_at: string;
}

export interface OrderNotification {
  id: string;
  kind: string;
  text: string;
  channel: string;
  result: string;
  created_at: string;
}

export interface OrderEvent {
  id: string;
  type: string;
  actor: string;
  created_at: string;
  payload: Record<string, unknown>;
}

export interface NewOrder {
  source: 'dashboard' | 'onebox';
  source_ref?: string;
  customer: { name?: string; phone?: string; email?: string; channel?: string };
  items: { catalog_item_id: string; variant_id?: string; quantity: number }[];
  delivery?: { method?: string; address?: string; fee?: number };
  internal_notes?: string;
}

const http = () => UriHttpClient.getClient();

const list = async (p: {
  q?: string;
  status?: string;
  payment_status?: string;
  fulfilment_status?: string;
  source_ref?: string;
  limit?: number;
  skip?: number;
}): Promise<{ orders: Order[]; total: number }> => (await http().get('/orders', { params: p })).data;
const get = async (id: string): Promise<Order> => (await http().get(`/orders/${id}`)).data;
const create = async (body: NewOrder): Promise<Order> => (await http().post('/orders', body)).data;
const post = async (id: string, path: string, body: object = {}): Promise<Order> =>
  (await http().post(`/orders/${id}/${path}`, body)).data;
const events = async (id: string): Promise<OrderEvent[]> => (await http().get(`/orders/${id}/events`)).data.events;
const returnsOf = async (id: string): Promise<OrderReturn[]> =>
  (await http().get(`/orders/${id}/returns`)).data.returns;
const notificationsOf = async (id: string): Promise<OrderNotification[]> =>
  (await http().get(`/orders/${id}/notifications`)).data.notifications;
const exportCsv = async (): Promise<string> => (await http().get('/orders/export', { responseType: 'text' })).data;

export const OrdersService = {
  list,
  get,
  create,
  events,
  returnsOf,
  notificationsOf,
  exportCsv,
  requestReturn: async (id: string, lineId: string, quantity: number, reason: string) =>
    (await http().post(`/orders/${id}/returns`, { line_id: lineId, quantity, reason })).data,
  returnAction: async (returnId: string, action: 'approve' | 'reject' | 'receive' | 'resolve', body: object = {}) =>
    (await http().post(`/orders/returns/${returnId}/${action}`, body)).data,
  completeRefund: async (id: string, refundId: string, reference: string) =>
    (await http().post(`/orders/${id}/refunds/${refundId}/complete`, { reference })).data,
  send: (id: string) => post(id, 'quote'),
  quote: (id: string, lineId: string, unitPrice: number) =>
    post(id, 'quote', { line_id: lineId, unit_price: unitPrice }),
  confirm: (id: string) => post(id, 'confirm', { customer_accepted: true }),
  requestPayment: (id: string, amount?: number) => post(id, 'payment-requests', { amount }),
  recordPayment: (id: string, amount: number, method: string, note: string) =>
    post(id, 'payments', { amount, method, note }),
  fulfil: (id: string, lineId: string, status: LineFulfilment, reference = '') =>
    post(id, 'fulfilments', { line_id: lineId, status, reference }),
  /** the whole order takes one step; the customer gets one message */
  nextStep: (id: string, status: LineFulfilment, note = '') => post(id, 'next-step', { status, note }),
  adjust: (id: string, kind: 'discount' | 'fee', amount: number, reason: string) =>
    post(id, 'adjustments', { kind, amount, reason }),
  cancel: (id: string, reason: string) => post(id, 'cancel', { reason }),
  refund: async (id: string, amount: number, reason: string) =>
    (await http().post(`/orders/${id}/refund-requests`, { amount, reason })).data,
  keep: (id: string, note: string) => post(id, 'keep', { note }),
  sendRider: (id: string, upTo?: number) => post(id, 'rider', upTo ? { up_to: upTo } : {}),
  cancelRider: (id: string) => post(id, 'rider/cancel'),
  practiceRider: (id: string) => post(id, 'rider/practice'),
  riders: async (): Promise<RiderSettings> => (await http().get('/checkout-settings/riders')).data,
  saveRiders: async (
    body: Pick<RiderSettings, 'on' | 'address' | 'contact_name' | 'contact_phone'>
  ): Promise<RiderSettings> => (await http().put('/checkout-settings/riders', body)).data,
  fees: async (before?: string): Promise<UriFees> =>
    (await http().get('/checkout-settings/fees', { params: before ? { before } : {} })).data,
  payFees: async (): Promise<string> => (await http().post('/checkout-settings/fees/pay')).data.url,
  selling: async (): Promise<Selling> => (await http().get('/checkout-settings/selling')).data,
  /** Only the switches sent change. */
  saveSelling: async (switches: SellingSwitches): Promise<Selling> =>
    (await http().put('/checkout-settings/selling', switches)).data,
  addCode: async (body: NewCode): Promise<Selling> => (await http().post('/checkout-settings/codes', body)).data,
  turnCode: async (code: string, on: boolean): Promise<Selling> =>
    (await http().patch(`/checkout-settings/codes/${encodeURIComponent(code)}`, { on })).data,
  deleteCode: async (code: string): Promise<Selling> =>
    (await http().delete(`/checkout-settings/codes/${encodeURIComponent(code)}`)).data,
  updates: async (): Promise<OrderUpdates> => (await http().get('/checkout-settings/order-updates')).data,
  switchUpdates: async (on: boolean): Promise<OrderUpdates> =>
    (await http().put('/checkout-settings/order-updates', { on })).data,
  payouts: async (): Promise<Payouts> => (await http().get('/checkout-settings/payouts')).data,
  savePayouts: async (body: {
    on: boolean;
    bank_code: string;
    account_number: string;
    account_name: string;
  }): Promise<Payouts> => (await http().put('/checkout-settings/payouts', body)).data,
  assign: (id: string, assignee: string) =>
    http()
      .patch(`/orders/${id}`, { assignee })
      .then((r) => r.data as Order),
};

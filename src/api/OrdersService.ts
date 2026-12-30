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

/** One order's money in one month. Money is in minor units (kobo). */
export interface MoneyInRow {
  order_id: string;
  order_number: string;
  customer: string;
  currency: string;
  at: string | null;
  /** which way the money came: "Squad, card", "cash", "Recorded by you"… */
  how: string[];
  paid: number;
  refunded: number;
  payment_fee: number;
  /** the payment company didn't say what it kept */
  fee_unknown: boolean;
  uri_fee: number;
  you_get: number;
}

/** A month of money in: what customers paid, what came off, what the shop keeps. */
export interface MoneyIn {
  month: string;
  /** months there is anything to show for, newest first */
  months: string[];
  currency: string;
  total: { paid: number; refunded: number; payment_fees: number; uri_fees: number; you_get: number };
  fee_unknown: boolean;
  /** Uri fees owed right now; null where they aren't charged */
  fees_owed: number | null;
  rows: MoneyInRow[];
  more: boolean;
}

/** Sales from chats over the last days. Money is in minor units (kobo). */
export interface SalesInsights {
  days: 7 | 30 | 90;
  currency: string;
  /** more bags than were read; the numbers cover the latest ones */
  more: boolean;
  total: {
    paid_orders: number;
    sales: number;
    payment_fees: number;
    uri_fees: number;
    you_got: number;
    refunded_orders: number;
  };
  steps: { key: 'asked' | 'bag' | 'opened' | 'paid' | 'delivered'; count: number }[];
  /** paid orders per chat app; facebook is Messenger */
  channels: { channel: string; orders: number }[];
  why: { left: number; failed: number; cancelled: number; paused: number; waiting: number };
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
  bag_reminder: boolean;
  /** Customers pay Squad's and Uri's fees on top of the price (default), or the shop takes them from its price. */
  fees_on_customer: boolean;
  channels_off: string[];
  channels: { key: string; name: string; on: boolean }[];
  codes: DiscountCode[];
  can_edit: boolean;
}

export type SellingSwitches = Partial<
  Pick<Selling, 'buttons' | 'paused' | 'on_delivery' | 'channels_off' | 'bag_reminder' | 'fees_on_customer'>
>;

/** The days (Monday is 0) and hours customers can come for a pickup. No days: customers aren't asked for a time. */
export interface PickupHours {
  days: number[];
  from: string;
  to: string;
  can_edit?: boolean;
}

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
  /** Squad's and Uri's fees, added to the total when the shop lets customers pay them. */
  payment_fee?: number;
  total: number;
  paid_amount: number;
  due_amount: number;
  customer: {
    name?: string;
    phone?: string;
    email?: string;
    handle?: string;
    channel?: string;
    /** Instagram and Messenger buyers: where updates go once the chat's day is over */
    updates_via?: 'chat' | 'whatsapp' | 'email';
  };
  delivery: {
    method?: string;
    address?: string;
    recipient?: string;
    phone?: string;
    instructions?: string;
    /** pickup: when the customer said they'd come */
    pickup_at?: string;
    /** a Chowdeck rider booked for it */
    tracking_url?: string;
    pin?: string;
  };
  internal_notes: string;
  assignee: string;
  refund_due?: boolean;
  /** money that came in after the order closed: reopened (still in stock), sold_out, or closed (owed back) */
  late_payment?: { outcome: 'reopened' | 'sold_out' | 'closed'; amount: number; at: string };
  overpaid_amount?: number;
  /** the customer tapped “I've sent the payment”; nothing is paid until it is recorded or confirmed */
  payment_claimed_at?: string;
  /** the shop's own test order: nothing real happens */
  test?: boolean;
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
  /** marked delivered: the customer confirms it arrived, or says it hasn't ("disputed") */
  receipt?: {
    state: 'waiting' | 'confirmed' | 'disputed';
    by?: string;
    note?: string;
    asked_at?: string;
    at?: string;
  } | null;
  /** the customer asked to cancel from their order page */
  cancel_request?: { status: 'asked' | 'declined'; reason: string; note?: string; at: string };
  /** items set to "You confirm each order first" that still wait for the shop's yes; the customer can't pay until then */
  waiting_for_ok?: { line_id: string; name: string; reservation_id: string; until?: string | null }[];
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
  /** asking: above the limit of whoever asked, waiting for someone allowed to approve it */
  status: 'asking' | 'requested' | 'completed' | 'declined';
  requested_by?: string;
  decision_note?: string;
  created_at: string;
}

export type RefundMode = 'any' | 'upto' | 'ask';
export interface RefundRule {
  mode: RefundMode;
  /** kobo, when mode is upto */
  limit: number;
}

/** Who can do what. Everyone can read it; only the owner changes it. */
export interface TeamRules {
  manager_refund: RefundRule;
  staff_refund: RefundRule;
  /** managers may change where money goes */
  manager_payments: boolean;
  role: 'owner' | 'manager' | 'staff';
  user_id: string;
  can_edit: boolean;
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
export interface WaitingOrder {
  order_id: string;
  order_number: string;
  items: string[];
  until?: string | null;
}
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

export type CaseState = 'needs_action' | 'in_progress' | 'closed';
export type CaseType = 'cancel' | 'return' | 'refund' | 'not_received' | 'delivery_failed' | 'cancelled';
export type CaseAction =
  | 'cancel'
  | 'keep'
  | 'refund'
  | 'ask_again'
  | 'approve_return'
  | 'reject_return'
  | 'receive_return'
  | 'resolve_return'
  | 'approve_refund'
  | 'decline_refund'
  | 'refund_sent'
  | 'open';

/** One thing to sort out after a sale: a cancel, return, refund, "not received" or failed delivery. */
export interface OrderCase {
  id: string;
  type: CaseType;
  state: CaseState;
  title: string;
  reason: string;
  note: string;
  photos: string[];
  /** the shop's own photos behind its answer */
  evidence: string[];
  evidence_shared: boolean;
  /** minor units */
  amount: number;
  currency: string;
  /** the return or refund this case is about */
  ref: string;
  status: string;
  order_id: string;
  order_number: string;
  order_status: string;
  order_total: number;
  paid_amount: number;
  customer_name: string;
  customer_phone: string;
  conversation_id: string;
  opened_at: string | null;
  updated_at: string | null;
  /** when it settles by itself, e.g. the customer's 3 days to confirm */
  due_at: string | null;
  actions: CaseAction[];
}

export interface CaseList {
  cases: OrderCase[];
  counts: Record<CaseState, number>;
  by_type: Record<CaseType, number>;
  /** everything that needs the shop, whatever the filters */
  needs_action: number;
}

export const OrdersService = {
  /** a photo backing a decision; name it in the decision's `evidence` */
  addEvidence: async (orderId: string, file: File): Promise<{ id: string; url: string }> => {
    const form = new FormData();
    form.append('file', file);
    return (
      await http().post(`/orders/${orderId}/evidence`, form, { headers: { 'Content-Type': 'multipart/form-data' } })
    ).data;
  },
  /** the exact text the customer would get for an action, or '' when they get nothing */
  preview: async (
    orderId: string,
    body: { action: string; note?: string; return_id?: string; refund_id?: string }
  ): Promise<{ text: string; to: string }> => (await http().post(`/orders/${orderId}/message-preview`, body)).data,
  cases: async (params: { state?: CaseState; type?: CaseType; q?: string } = {}): Promise<CaseList> =>
    (await http().get('/orders/cases', { params })).data,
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
  /** after the customer said it hasn't arrived and the shop sorted it out: ask them once more */
  askReceiptAgain: (id: string) => post(id, 'receipt/ask-again', {}),
  refund: async (id: string, amount: number, reason: string) =>
    (await http().post(`/orders/${id}/refund-requests`, { amount, reason })).data,
  keep: (id: string, note: string, evidence: string[] = [], share = false) =>
    post(id, 'keep', { note, evidence, share }),
  /** yes to everything waiting for the shop's OK; the customer gets the link to pay */
  approve: (id: string) => post(id, 'approve', {}),
  /** open orders held for the shop's OK (items set to "You confirm each order first") */
  waiting: async (): Promise<{ orders: WaitingOrder[]; total: number }> => (await http().get('/orders/waiting')).data,
  /** yes to every order waiting for the shop's OK; each customer gets the link to pay */
  approveAll: async (): Promise<{ approved: string[]; failed: { order_number: string; detail: string }[] }> =>
    (await http().post('/orders/approve-all', {})).data,
  /** no: the order is cancelled and the customer told */
  decline: (id: string, reason: string) => post(id, 'decline', { reason }),
  decideRefund: async (
    id: string,
    refundId: string,
    decision: 'approve' | 'decline',
    note = '',
    evidence: string[] = []
  ) => (await http().post(`/orders/${id}/refunds/${refundId}/${decision}`, { note, evidence })).data,
  teamRules: async (): Promise<TeamRules> => (await http().get('/checkout-settings/team-rules')).data,
  saveTeamRules: async (
    body: Partial<Pick<TeamRules, 'manager_refund' | 'staff_refund' | 'manager_payments'>>
  ): Promise<TeamRules> => (await http().put('/checkout-settings/team-rules', body)).data,
  fees: async (before?: string): Promise<UriFees> =>
    (await http().get('/checkout-settings/fees', { params: before ? { before } : {} })).data,
  salesInsights: async (days: number): Promise<SalesInsights> =>
    (await http().get('/checkout-settings/insights', { params: { days } })).data,
  moneyIn: async (month?: string): Promise<MoneyIn> =>
    (await http().get('/checkout-settings/money-in', { params: month ? { month } : {} })).data,
  payFees: async (): Promise<string> => (await http().post('/checkout-settings/fees/pay')).data.url,
  selling: async (): Promise<Selling> => (await http().get('/checkout-settings/selling')).data,
  pickupHours: async (): Promise<PickupHours> => (await http().get('/checkout-settings/pickup-hours')).data,
  savePickupHours: async (body: PickupHours): Promise<PickupHours> =>
    (await http().put('/checkout-settings/pickup-hours', body)).data,
  /** a real order page for one of the shop's products, where nothing real happens */
  testOrder: async (): Promise<{ id: string; url: string }> =>
    (await http().post('/checkout-settings/test-order')).data,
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
  unlinkPayouts: async (): Promise<Payouts> =>
    (await http().delete('/checkout-settings/payouts')).data,
  resolveAccount: async (
    bank_code: string,
    account_number: string,
  ): Promise<{ account_name: string }> =>
    (
      await http().get('/checkout-settings/payouts/resolve', {
        params: { bank_code, account_number },
      })
    ).data,
  assign: (id: string, assignee: string) =>
    http()
      .patch(`/orders/${id}`, { assignee })
      .then((r) => r.data as Order),
};

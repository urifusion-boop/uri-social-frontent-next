'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CatalogService, type CatalogItem } from '@/src/api/CatalogService';
import {
  OrdersService,
  type LineFulfilment,
  type Order,
  type OrderEvent,
  type OrderNotification,
  type OrderRefund,
  type OrderReturn,
  type OrderStatus,
  type PaymentStatus,
  type TeamRules,
  type WaitingOrder,
} from '@/src/api/OrdersService';
import RiderPanel from './RiderPanel';
import { canRefundAlone } from './TeamRules';
import { Btn, Field, Muted, Pane, Pill, Title, apiError } from './ui';
import { Modal, NumberInput, Select, TONE, Table, cell, money, when } from './catalogUi';

type Tone = keyof typeof TONE;

const ORDER_TONE: Record<OrderStatus, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'grey' },
  awaiting_customer: { label: 'Awaiting customer', tone: 'amber' },
  confirmed: { label: 'Confirmed', tone: 'blue' },
  in_progress: { label: 'In progress', tone: 'blue' },
  completed: { label: 'Completed', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'red' },
  expired: { label: 'Expired', tone: 'grey' },
};

const PAYMENT_TONE: Record<PaymentStatus, { label: string; tone: Tone }> = {
  unpaid: { label: 'Unpaid', tone: 'amber' },
  pending: { label: 'Payment pending', tone: 'amber' },
  partially_paid: { label: 'Part paid', tone: 'blue' },
  paid: { label: 'Paid', tone: 'green' },
  failed: { label: 'Payment failed', tone: 'red' },
  refunded: { label: 'Refunded', tone: 'grey' },
  partially_refunded: { label: 'Part refunded', tone: 'grey' },
};

const FULFILMENT_LABEL: Record<string, string> = {
  not_started: 'Not started',
  queued: 'Queued',
  processing: 'Processing',
  packed: 'Packed',
  on_the_way: 'On the way',
  partially_fulfilled: 'Part fulfilled',
  fulfilled: 'Fulfilled',
  delivery_failed: 'Delivery failed',
};

/** The next thing the team does to an order, in the words for how the customer gets it. */
const stepLabel = (o: Order) =>
  o.next_step === 'packed'
    ? o.way === 'pickup'
      ? 'Ready to pick up'
      : 'Mark as packed'
    : o.next_step === 'on_the_way'
      ? o.stage === 'delivery_failed'
        ? 'Send it out again'
        : 'It’s on the way'
      : o.way === 'pickup'
        ? 'Picked up'
        : o.way === 'service'
          ? 'Mark as done'
          : 'Delivered';

const noteResult = (n: OrderNotification) =>
  n.result === 'sent'
    ? `Sent on ${channelName(n.channel)}`
    : n.result === 'sent:email'
      ? 'Sent by email'
      : n.result === 'sent:whatsapp'
        ? 'Sent on WhatsApp, as they asked'
        : n.result === 'no_channel'
          ? 'No chat on file'
          : n.result === 'not_sent:window_closed'
            ? 'Not sent: they last wrote over 24 hours ago'
            : "Couldn't send";

const CHANNEL_NAME: Record<string, string> = {
  whatsapp: 'WhatsApp',
  facebook: 'Messenger',
  messenger: 'Messenger',
  instagram: 'Instagram',
  email: 'Email',
  sms: 'SMS',
};
const channelName = (c?: string) =>
  c ? (CHANNEL_NAME[c.toLowerCase()] ?? c.charAt(0).toUpperCase() + c.slice(1)) : '';

const PAYMENT_STATE: Record<string, string> = {
  paid: 'Paid',
  pending: 'Waiting for payment',
  closed: 'Replaced by a newer link',
  review: 'Not counted',
  failed: 'Failed',
  refunded: 'Refunded',
};

const EVENT_LABEL: Record<string, string> = {
  created: 'Order started',
  updated: 'Order details updated',
  awaiting_customer: 'Sent to the customer',
  confirmed: 'Order confirmed',
  completed: 'Order completed',
  cancelled: 'Order cancelled',
  cancel_asked: 'Customer asked to cancel',
  cancel_declined: 'You kept the order',
  payment_requested: 'Payment link created',
  payment_status_changed: 'Payment status changed',
  payment_claimed: 'Customer said they paid',
  payment_failed: 'A payment failed',
  payment_overpaid: 'Customer paid too much',
  payment_mismatch: 'Payment in a different currency',
  payment_after_cancel: 'Paid after it was cancelled',
  paid_late: 'Paid after the time ran out',
  pay_on_delivery: 'Pay on delivery chosen',
  fulfilment_updated: 'Delivery step changed',
  delivery_booked: 'Rider booked',
  delivery_status: 'Rider update',
  refund_status_changed: 'Refund update',
  return_status_changed: 'Return update',
  needs_attention: 'Needs your attention',
  quote_priced: 'Price quoted',
  adjusted: 'Order changed',
  assigned: 'Assigned',
  receipt_asked: 'Asked the customer if it arrived',
  receipt_reminder: 'Reminded the customer to confirm',
  receipt_confirmed: 'Customer got the order',
  receipt_disputed: 'Customer says it has not arrived',
};
export const eventLabel = (type: string) => {
  const plain = type.replace(/_/g, ' ');
  return EVENT_LABEL[type] ?? plain.charAt(0).toUpperCase() + plain.slice(1);
};
/** Repeats in a row (two "payment link created" in the same minute) show once, with a count. */
const groupEvents = (events: OrderEvent[]) =>
  events.reduce<{ e: OrderEvent; n: number }[]>((acc, e) => {
    const last = acc[acc.length - 1];
    if (last && last.e.type === e.type && last.e.created_at.slice(0, 16) === e.created_at.slice(0, 16)) last.n += 1;
    else acc.push({ e, n: 1 });
    return acc;
  }, []);

/** A refund already asked for and not finished yet: waiting for approval, or to be paid out. */
const refundUnderway = (o: Order) => o.refunds?.find((r) => r.status === 'asking' || r.status === 'requested');

/** Something on this order is waiting for the shop: a cancel or return request, money owed back, or a claimed payment. */
const needsYou = (o: Order) => {
  const open = o.status === 'confirmed' || o.status === 'in_progress';
  return (
    (open && o.cancel_request?.status === 'asked') ||
    (open && o.receipt?.state === 'disputed') ||
    !!o.return_asked ||
    !!o.refund_due ||
    (open && !!o.payment_claimed_at && o.due_amount > 0) ||
    !!o.exception_flags?.length
  );
};

const FILTERS = [
  { id: '', label: 'All' },
  { id: 'draft,awaiting_customer', label: 'Not confirmed' },
  { id: 'confirmed,in_progress', label: 'Open' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled,expired', label: 'Cancelled' },
];

const major = (minor: number, currency: string) => money(minor / 100, currency);
/** The customer's own page for this order: checkout first, then payment and progress. */
export const customerLink = (order: Order) =>
  typeof window !== 'undefined' ? `${window.location.origin}/order/?t=${order.public_token}` : '';
const flagText = (reason: string) => {
  if (reason === 'currency_mismatch')
    return 'A payment came in a different currency, so it was not counted. See Payments below and settle it with the customer.';
  if (reason === 'needs_approval') return 'A line is paid but still needs your approval before it can be released.';
  if (reason === 'paid_late_sold_out')
    return 'Paid after the time to pay ran out, and it has sold out since. The customer has been told their money is coming back. Request the refund in the red note, or offer something similar in the chat.';
  return 'An item is paid for but no longer available. Refund the customer or offer something else.';
};
const toMinor = (value: string) => Math.round(Number(value) * 100);

const REFUND_STATE: Record<string, string> = {
  asking: 'Waiting for approval',
  requested: 'To pay out',
  completed: 'Paid out',
  declined: 'Declined',
};

export const statusTone = (o: { status: OrderStatus; payment_status: string }) =>
  (o.status === 'confirmed' || o.status === 'in_progress') && o.payment_status === 'paid'
    ? { label: 'Paid · to fulfil', tone: 'amber' as Tone }
    : ORDER_TONE[o.status];

function Tag({ tone }: { tone: { label: string; tone: Tone } }) {
  const t = TONE[tone.tone];
  return (
    <Pill fg={t.fg} bg={t.bg}>
      {tone.label}
    </Pill>
  );
}

function Row({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '4px 0', fontSize: 12.5 }}>
      {/* A long tracking link in the label wraps inside the box instead of pushing the value into a sliver. */}
      <span style={{ color: '#6D6572', flex: '1 1 0', minWidth: 0, overflowWrap: 'anywhere' }}>{label}</span>
      <span style={{ textAlign: 'right', maxWidth: '60%', overflowWrap: 'anywhere' }}>{children}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ border: '1px solid #F1EBEE', borderRadius: 12, padding: 12 }}>
      <div style={{ fontWeight: 700, fontSize: 12.5, marginBottom: 6 }}>{title}</div>
      {children}
    </div>
  );
}

// ── new order ────────────────────────────────────────────────────────────────

interface Draft {
  itemId: string;
  variantId: string;
  quantity: string;
}

export function NewOrderModal({
  chat,
  onClose,
  onCreated,
}: {
  /** set when the order starts from a chat, so its updates go back there */
  chat?: { id: string; customer: string; channel: string };
  onClose: () => void;
  onCreated: (o: Order) => void;
}) {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [details, setDetails] = useState<Record<string, CatalogItem>>({});
  const [lines, setLines] = useState<Draft[]>([{ itemId: '', variantId: '', quantity: '1' }]);
  const [name, setName] = useState(chat?.customer ?? '');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [fee, setFee] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    CatalogService.listItems({ status: 'active', limit: 200 })
      .then((r) => setCatalog(r.items))
      .catch((e) => setError(apiError(e, 'Could not load your items.')));
  }, []);

  const pick = async (index: number, itemId: string) => {
    setLines((ls) => ls.map((l, i) => (i === index ? { ...l, itemId, variantId: '' } : l)));
    if (itemId && !details[itemId]) {
      const full = await CatalogService.getItem(itemId);
      setDetails((d) => ({ ...d, [itemId]: full }));
    }
  };

  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const items = lines
        .filter((l) => l.itemId)
        .map((l) => ({
          catalog_item_id: l.itemId,
          variant_id: l.variantId || undefined,
          quantity: Math.max(1, parseInt(l.quantity, 10) || 1),
        }));
      if (!items.length) throw new Error('Add at least one item.');
      onCreated(
        await OrdersService.create({
          source: chat ? 'onebox' : 'dashboard',
          source_ref: chat?.id,
          customer: { name, phone, channel: chat?.channel },
          items,
          delivery: address || fee ? { method: 'delivery', address, fee: fee ? Number(fee) : undefined } : undefined,
        })
      );
    } catch (e) {
      setError(apiError(e, 'Could not create the order.'));
      setBusy(false);
    }
  };

  return (
    <Modal title="New order" onClose={onClose} width={620}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Muted>Prices and totals come from your catalog, so you only choose what and how many.</Muted>
        {lines.map((l, i) => {
          const variants = details[l.itemId]?.variants?.filter((v) => v.status === 'active') ?? [];
          return (
            <div
              key={i}
              style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 80px 30px', gap: 6, alignItems: 'end' }}
            >
              <Select
                value={l.itemId}
                onChange={(v) => pick(i, v)}
                options={[
                  { value: '', label: 'Choose an item…' },
                  ...catalog.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
              {variants.length ? (
                <Select
                  value={l.variantId}
                  onChange={(v) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, variantId: v } : x)))}
                  options={[
                    { value: '', label: 'Choose an option…' },
                    ...variants.map((v) => ({ value: v.id, label: v.name })),
                  ]}
                />
              ) : (
                <span />
              )}
              <NumberInput
                value={l.quantity}
                min={1}
                onChange={(v) => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, quantity: v } : x)))}
              />
              <Btn
                kind="ghost"
                onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                disabled={lines.length === 1}
              >
                ×
              </Btn>
            </div>
          );
        })}
        <div>
          <Btn kind="outline" onClick={() => setLines((ls) => [...ls, { itemId: '', variantId: '', quantity: '1' }])}>
            Add another item
          </Btn>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <Field value={name} onChange={setName} placeholder="Customer name" />
          <Field value={phone} onChange={setPhone} placeholder="Phone" />
          <Field value={address} onChange={setAddress} placeholder="Delivery address (optional)" />
          <NumberInput value={fee} onChange={setFee} placeholder="Delivery fee (optional)" />
        </div>
        {error && <div style={{ color: '#C62828', fontSize: 12.5 }}>{error}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Btn kind="outline" onClick={onClose}>
            Cancel
          </Btn>
          <Btn onClick={save} disabled={busy}>
            Create draft
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

// ── order detail ─────────────────────────────────────────────────────────────

type Panel = '' | 'payment' | 'discount' | 'cancel' | 'refund' | 'quote' | 'return';

/** Re-runs `fn` every `ms` while the tab is visible, and as soon as the tab comes back, so a change the customer
 * makes on their phone (a cancel request, a payment) shows without a reload. */
export function useLiveRefresh(fn: () => void, ms = 20000) {
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  }, [fn]);
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === 'visible') latest.current();
    };
    const timer = window.setInterval(tick, ms);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('focus', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('focus', tick);
    };
  }, [ms]);
}

function Frame({
  title,
  onClose,
  docked,
  children,
}: {
  title: string;
  onClose: () => void;
  docked: boolean;
  children: React.ReactNode;
}) {
  return docked ? (
    <DockedFrame title={title} onClose={onClose}>
      {children}
    </DockedFrame>
  ) : (
    <Modal title={title} onClose={onClose} width={760}>
      {children}
    </Modal>
  );
}

/** The order window, docked in a side panel (the chat stays readable beside it) instead of a pop-up over everything. */
function DockedFrame({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <b style={{ fontSize: 15, letterSpacing: -0.2 }}>{title}</b>
        <button
          type="button"
          aria-label="Close the order"
          onClick={onClose}
          style={{
            marginLeft: 'auto',
            width: 28,
            height: 28,
            border: '1px solid #ECE6EA',
            borderRadius: 8,
            background: '#fff',
            cursor: 'pointer',
            fontSize: 15,
            lineHeight: 1,
            color: '#5C5460',
          }}
        >
          ×
        </button>
      </div>
      {children}
    </div>
  );
}

export function OrderDetail({
  id,
  onClose,
  onChanged,
  docked = false,
}: {
  id: string;
  onClose: () => void;
  onChanged: () => void;
  /** in the inbox's side panel rather than a pop-up */
  docked?: boolean;
}) {
  const [order, setOrder] = useState<Order | null>(null);
  const [events, setEvents] = useState<OrderEvent[]>([]);
  const [returns, setReturns] = useState<OrderReturn[]>([]);
  const [notes, setNotes] = useState<OrderNotification[]>([]);
  const [assignee, setAssignee] = useState('');
  const [panel, setPanel] = useState<Panel>('');
  const [amount, setAmount] = useState('');
  const [text, setText] = useState('');
  const [lineId, setLineId] = useState('');
  const [stepNote, setStepNote] = useState('');
  const [keepNote, setKeepNote] = useState('');
  const [declineNote, setDeclineNote] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState<TeamRules | null>(null);

  useEffect(() => {
    OrdersService.teamRules()
      .then(setRules)
      .catch(() => undefined);
  }, []);

  const load = useCallback(() => {
    OrdersService.get(id)
      .then(setOrder)
      .catch((e) => setError(apiError(e, 'Could not load this order.')));
    OrdersService.events(id)
      .then(setEvents)
      .catch(() => undefined);
    OrdersService.returnsOf(id)
      .then(setReturns)
      .catch(() => undefined);
    OrdersService.notificationsOf(id)
      .then(setNotes)
      .catch(() => undefined);
  }, [id]);
  useEffect(load, [load]);
  useLiveRefresh(load);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      setPanel('');
      setAmount('');
      setText('');
      load();
      onChanged();
    } catch (e) {
      setError(apiError(e, 'That did not work.'));
    } finally {
      setBusy(false);
    }
  };

  if (!order)
    return (
      <Frame title="Order" onClose={onClose} docked={docked}>
        {error ? <div style={{ color: '#C62828' }}>{error}</div> : <Muted>Loading…</Muted>}
      </Frame>
    );

  const cur = order.currency;
  const refundedSoFar = (order.refunds ?? [])
    .filter((r) => r.status === 'asking' || r.status === 'requested' || r.status === 'completed')
    .reduce((n, r) => n + r.amount, 0);
  /** Only someone who could have sent it alone answers, and never the person who asked, unless they own the shop. */
  const canAnswer = (r: OrderRefund) =>
    !!rules && (rules.role === 'owner' || r.requested_by !== rules.user_id) && canRefundAlone(rules, refundedSoFar);
  const editable = order.status === 'draft' || order.status === 'awaiting_customer';
  const open = order.status === 'confirmed' || order.status === 'in_progress';
  const quoteLine = order.lines.find((l) => l.needs_quote);
  const publicLink = customerLink(order);

  return (
    <Frame title={order.order_number} onClose={onClose} docked={docked}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <Tag tone={statusTone(order)} />
          <Tag tone={PAYMENT_TONE[order.payment_status]} />
          <Pill fg="#5C5460" bg="#F3F2EF">
            {FULFILMENT_LABEL[order.fulfilment_status] ?? order.fulfilment_status}
          </Pill>
          <Muted>
            {order.source === 'onebox' ? 'Started by Jane' : order.source} · {when(order.created_at)}
          </Muted>
        </div>

        {order.exception_flags?.length ? (
          <div style={{ background: '#FFF4E5', color: '#B26A00', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
            {Array.from(new Set(order.exception_flags.map((f) => flagText(f.reason)))).map((t) => (
              <div key={t}>{t}</div>
            ))}
          </div>
        ) : null}
        {order.payment_claimed_at &&
        order.due_amount > 0 &&
        (order.status === 'confirmed' || order.status === 'in_progress') ? (
          <div style={{ background: '#FFF4E5', color: '#8F5400', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
            The customer says they’ve paid. Check your account, then use “Record a payment”.
          </div>
        ) : null}
        {order.pay_on_delivery &&
        order.due_amount > 0 &&
        (order.status === 'confirmed' || order.status === 'in_progress') ? (
          <div style={{ background: '#FFF4E5', color: '#8F5400', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
            Pay on delivery: collect {major(order.due_amount, cur)}
            {order.way === 'pickup' ? ' when they pick it up' : ' when it’s handed over'}, then use “Record a payment”
            before marking it delivered.
          </div>
        ) : null}
        {order.late_payment?.outcome === 'reopened' && order.status !== 'expired' && (
          <Muted>Paid after the time to pay ran out. Everything was still in stock, so the order went ahead.</Muted>
        )}
        {order.refund_due && (
          <div
            style={{
              background: '#FDECEA',
              color: '#C62828',
              borderRadius: 10,
              padding: 10,
              fontSize: 12.5,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ flex: '1 1 260px' }}>
              {order.overpaid_amount
                ? `The customer paid ${major(order.overpaid_amount, cur)} more than they owed.`
                : order.status === 'expired'
                  ? `${major(order.paid_amount, cur)} was paid after the order ran out of time.`
                  : `Cancelled after ${major(order.paid_amount, cur)} was paid.`}{' '}
              {refundUnderway(order)
                ? `A refund of ${major(refundUnderway(order)!.amount, cur)} is under way: ${(REFUND_STATE[refundUnderway(order)!.status] ?? '').toLowerCase()}. See Refunds below.`
                : 'Request the refund here; it completes when the payment provider confirms it.'}
            </span>
            {!refundUnderway(order) && panel !== 'refund' && (
              <Btn
                style={{ height: 28, flexShrink: 0 }}
                onClick={() => {
                  setAmount(String((order.overpaid_amount || order.paid_amount) / 100));
                  setText(order.overpaid_amount ? 'Paid more than they owed' : 'Order cancelled');
                  setPanel('refund');
                }}
              >
                Request the refund
              </Btn>
            )}
          </div>
        )}

        {open && !!order.waiting_for_ok?.length && (
          <div style={{ background: '#FFF4E5', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
            <b style={{ color: '#8F5400' }}>Waiting for your OK:</b>{' '}
            {order.waiting_for_ok.map((w) => w.name).join(', ')}. The customer can’t pay until you approve.
            {order.waiting_for_ok[0].until && (
              <>
                {' '}
                Answer by{' '}
                {new Date(order.waiting_for_ok[0].until).toLocaleString('en-GB', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
                .
              </>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
              <Btn disabled={busy} onClick={() => run(() => OrdersService.approve(order.id))}>
                Approve
              </Btn>
              <Field
                value={declineNote}
                onChange={setDeclineNote}
                placeholder="If you can’t take it, say why (optional)"
                style={{ flex: 1, minWidth: 180 }}
              />
              <Btn
                kind="outline"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await OrdersService.decline(order.id, declineNote);
                    setDeclineNote('');
                  })
                }
              >
                Decline
              </Btn>
            </div>
            <Muted style={{ marginTop: 6 }}>
              Approve sends the customer the link to pay. Decline cancels the order and tells them.
            </Muted>
          </div>
        )}
        {open && order.cancel_request?.status === 'asked' && (
          <div style={{ background: '#FFF4E5', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
            <b style={{ color: '#8F5400' }}>The customer wants to cancel:</b> {order.cancel_request.reason}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
              <Field
                value={keepNote}
                onChange={setKeepNote}
                placeholder="If you’re keeping it, say why (optional)"
                style={{ flex: 1, minWidth: 180 }}
              />
              <Btn
                disabled={busy}
                onClick={() => run(() => OrdersService.cancel(order.id, order.cancel_request!.reason))}
              >
                Cancel the order
              </Btn>
              <Btn
                kind="outline"
                disabled={busy || !keepNote.trim()}
                onClick={() =>
                  run(async () => {
                    await OrdersService.keep(order.id, keepNote);
                    setKeepNote('');
                  })
                }
              >
                Keep it
              </Btn>
            </div>
            {order.paid_amount > 0 && (
              <Muted style={{ marginTop: 6 }}>
                If you cancel, a button to refund {major(order.paid_amount, cur)} shows here straight after.
              </Muted>
            )}
          </div>
        )}
        {open && order.receipt?.state === 'waiting' && (
          <div style={{ background: '#F4F8FF', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
            <b>Delivered. Waiting for the customer to confirm they got it.</b>
            <Muted style={{ marginTop: 4 }}>
              They were asked in the chat and on their order page. If they don’t answer, it completes by itself 3 days
              after you marked it delivered.
            </Muted>
          </div>
        )}
        {open && order.receipt?.state === 'disputed' && (
          <div style={{ background: '#FDECEC', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
            <b style={{ color: '#A12A22' }}>The customer says it hasn’t arrived</b>
            {order.receipt.note ? `: “${order.receipt.note}”` : '.'}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 8 }}>
              <Btn disabled={busy} onClick={() => run(() => OrdersService.askReceiptAgain(order.id))}>
                Sorted. Ask them again
              </Btn>
            </div>
            <Muted style={{ marginTop: 6 }}>
              Check with your rider first. Once it has reached them, ask again and they confirm it. To give their money
              back instead, use Refunds below.
            </Muted>
          </div>
        )}
        {open && order.way === 'delivery' && <RiderPanel order={order} onChanged={load} />}
        {open && order.next_step && (
          <div style={{ background: '#FDF5F8', borderRadius: 10, padding: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {order.next_step === 'on_the_way' && (
                <Field
                  value={stepNote}
                  onChange={setStepNote}
                  placeholder="Rider’s name and number (optional)"
                  style={{ flex: 1, minWidth: 180 }}
                />
              )}
              <Btn
                disabled={busy || (order.next_step === 'fulfilled' && order.payment_status !== 'paid')}
                onClick={() =>
                  run(async () => {
                    await OrdersService.nextStep(order.id, order.next_step as LineFulfilment, stepNote);
                    setStepNote('');
                  })
                }
              >
                {stepLabel(order)}
              </Btn>
              {order.stage === 'on_the_way' && (
                <Btn
                  kind="outline"
                  disabled={busy}
                  onClick={() => run(() => OrdersService.nextStep(order.id, 'delivery_failed'))}
                >
                  Delivery failed
                </Btn>
              )}
            </div>
            <Muted style={{ marginTop: 6 }}>
              {order.next_step === 'fulfilled' && order.payment_status !== 'paid'
                ? 'Record the payment first, then you can finish the order.'
                : order.next_step === 'on_the_way'
                  ? 'The customer gets one message, with the rider’s details if you add them.'
                  : order.next_step === 'fulfilled' && order.way !== 'service'
                    ? 'The customer is asked to confirm they got it. The order completes once they do.'
                    : 'The customer gets one message, and their order page updates.'}
            </Muted>
          </div>
        )}

        {panel && (
          <Section
            title={
              {
                payment: 'Record a payment you received',
                discount: 'Add a discount',
                cancel: 'Cancel this order',
                refund: 'Request a refund',
                return: 'Request a return',
                quote: 'Set the quoted price',
                '': '',
              }[panel]
            }
          >
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              {panel !== 'cancel' && (
                <NumberInput
                  value={amount}
                  onChange={setAmount}
                  placeholder={panel === 'return' ? 'How many?' : `Amount (${cur})`}
                  step={0.01}
                  style={{ width: 150 }}
                />
              )}
              <Field
                value={text}
                onChange={setText}
                style={{ flex: 1, minWidth: 180 }}
                placeholder={
                  panel === 'payment'
                    ? 'How was it paid? (cash, transfer…)'
                    : panel === 'quote'
                      ? 'Note (optional)'
                      : 'Reason'
                }
              />
              <Btn
                disabled={busy}
                onClick={() =>
                  run(() => {
                    if (panel === 'payment') return OrdersService.recordPayment(order.id, toMinor(amount), text, '');
                    if (panel === 'discount') return OrdersService.adjust(order.id, 'discount', toMinor(amount), text);
                    if (panel === 'refund') return OrdersService.refund(order.id, toMinor(amount), text);
                    if (panel === 'return')
                      return OrdersService.requestReturn(order.id, lineId, Math.max(1, Number(amount) || 1), text);
                    if (panel === 'quote')
                      return OrdersService.quote(order.id, lineId || quoteLine!.id, Number(amount));
                    return OrdersService.cancel(order.id, text);
                  })
                }
              >
                Confirm
              </Btn>
              <Btn kind="outline" onClick={() => setPanel('')}>
                Never mind
              </Btn>
            </div>
            {panel === 'refund' &&
              rules &&
              rules.role !== 'owner' &&
              amount &&
              !canRefundAlone(rules, refundedSoFar + toMinor(amount)) && (
                <Muted style={{ marginTop: 6 }}>
                  This is above what you can refund alone, so it goes to the owner to approve first.
                </Muted>
              )}
          </Section>
        )}
        {error && <div style={{ color: '#C62828', fontSize: 12.5 }}>{error}</div>}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {editable && quoteLine && (
            <Btn
              onClick={() => {
                setLineId(quoteLine.id);
                setPanel('quote');
              }}
            >
              Set quoted price
            </Btn>
          )}
          {order.status === 'draft' && !quoteLine && (
            <Btn kind="outline" disabled={busy} onClick={() => run(() => OrdersService.send(order.id))}>
              Mark as sent to customer
            </Btn>
          )}
          {editable && !quoteLine && (
            <Btn disabled={busy} onClick={() => run(() => OrdersService.confirm(order.id))}>
              Customer accepted: confirm
            </Btn>
          )}
          {open && order.due_amount > 0 && (
            <Btn kind="outline" disabled={busy} onClick={() => run(() => OrdersService.requestPayment(order.id))}>
              Create payment reference
            </Btn>
          )}
          {open && order.due_amount > 0 && (
            <Btn kind="outline" onClick={() => setPanel('payment')}>
              Record a payment
            </Btn>
          )}
          {(editable || open) && (
            <Btn kind="outline" onClick={() => setPanel('discount')}>
              Add discount
            </Btn>
          )}
          {open && order.payment_status === 'paid' && order.lines.some((l) => l.fulfilment_status !== 'fulfilled') && (
            <Btn
              disabled={busy}
              onClick={() =>
                run(async () => {
                  for (const l of order.lines.filter((x) => x.fulfilment_status !== 'fulfilled')) {
                    await OrdersService.fulfil(order.id, l.id, 'fulfilled');
                  }
                })
              }
            >
              Mark all fulfilled
            </Btn>
          )}
          {!order.refund_due && order.paid_amount > 0 && order.payment_status !== 'refunded' && (
            <Btn kind="outline" onClick={() => setPanel('refund')}>
              Request refund
            </Btn>
          )}
          {order.status !== 'cancelled' && order.status !== 'expired' && order.status !== 'completed' && (
            <Btn kind="danger" onClick={() => setPanel('cancel')}>
              Cancel order
            </Btn>
          )}
          {order.lines.some((l) => l.fulfilment_status === 'fulfilled') && (
            <Btn
              kind="outline"
              onClick={() => {
                setLineId(order.lines.find((l) => l.fulfilment_status === 'fulfilled')!.id);
                setPanel('return');
              }}
            >
              Request a return
            </Btn>
          )}
          <Btn
            kind="ghost"
            onClick={() => {
              if (publicLink) navigator.clipboard?.writeText(publicLink);
            }}
          >
            Copy customer link
          </Btn>
        </div>

        <Section title="Items">
          <Table head={['Item', 'Qty', 'Price', 'Total', 'Fulfilment']}>
            {order.lines.map((l) => (
              <tr key={l.id}>
                <td style={cell}>
                  {l.snapshot.name}
                  {l.snapshot.variant && <Muted>{l.snapshot.variant}</Muted>}
                </td>
                <td style={cell}>{l.quantity}</td>
                <td style={cell}>{l.unit_amount === null ? 'Quote needed' : major(l.unit_amount, cur)}</td>
                <td style={cell}>{major(l.line_total, cur)}</td>
                <td style={cell}>
                  {open && order.payment_status === 'paid' && l.fulfilment_status !== 'fulfilled' ? (
                    <Select
                      value={l.fulfilment_status as LineFulfilment}
                      onChange={(v) => run(() => OrdersService.fulfil(order.id, l.id, v))}
                      options={[
                        { value: 'queued', label: 'Queued' },
                        { value: 'processing', label: 'Processing' },
                        { value: 'packed', label: 'Packed' },
                        { value: 'on_the_way', label: 'On the way' },
                        { value: 'fulfilled', label: 'Fulfilled' },
                        { value: 'delivery_failed', label: 'Delivery failed' },
                      ]}
                    />
                  ) : (
                    (FULFILMENT_LABEL[l.fulfilment_status] ?? l.fulfilment_status)
                  )}
                </td>
              </tr>
            ))}
          </Table>
          <div style={{ marginTop: 8 }}>
            <Row label="Items total">{major(order.subtotal, cur)}</Row>
            {order.discount_total > 0 && (
              <Row label={order.code?.amount ? `Discount, code ${order.code.code}` : 'Discount'}>
                −{major(order.discount_total, cur)}
              </Row>
            )}
            {order.fees_total > 0 && <Row label="Delivery fee">{major(order.fees_total, cur)}</Row>}
            {(order.payment_fee ?? 0) > 0 && (
              <Row label="Processing fee, paid by the customer">{major(order.payment_fee ?? 0, cur)}</Row>
            )}
            <Row label="Total">
              <b>{major(order.total, cur)}</b>
            </Row>
            <Row label="Paid">{major(order.paid_amount, cur)}</Row>
            <Row label="Still due">
              <b>{major(order.due_amount, cur)}</b>
            </Row>
          </div>
        </Section>

        <Section title="Customer">
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
            <Field
              value={assignee || order.assignee}
              onChange={setAssignee}
              placeholder="Assigned to"
              style={{ maxWidth: 200 }}
            />
            <Btn
              kind="outline"
              style={{ height: 30 }}
              onClick={() => run(() => OrdersService.assign(order.id, assignee))}
            >
              Assign
            </Btn>
          </div>
          <Row label="Name">{order.customer.name || '—'}</Row>
          <Row label="Phone">{order.customer.phone || '—'}</Row>
          {order.customer.channel && <Row label="Channel">{channelName(order.customer.channel)}</Row>}
          {order.customer.email && <Row label="Email">{order.customer.email}</Row>}
          {order.customer.updates_via && order.customer.updates_via !== 'chat' && (
            <Row label="Updates">
              {order.customer.updates_via === 'whatsapp'
                ? 'WhatsApp, after the chat goes quiet'
                : 'Email, after the chat goes quiet'}
            </Row>
          )}
          {order.delivery.method === 'pickup' && (
            <Row label="Delivery">
              {order.delivery.pickup_at
                ? `Customer will pick it up ${new Date(order.delivery.pickup_at).toLocaleString('en-GB', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                    timeZone: 'Africa/Lagos',
                  })}`
                : 'Customer will pick it up'}
            </Row>
          )}
          {order.test && <Row label="Test">A test order: no stock was held and no money moved</Row>}
          {order.delivery.address && <Row label="Delivery">{order.delivery.address}</Row>}
          {order.delivery.instructions && <Row label="Landmark">{order.delivery.instructions}</Row>}
        </Section>

        {!!order.payments?.length && (
          <Section title="Payments">
            {order.payments.map((p) => (
              <Row
                key={p.id}
                label={
                  <>
                    {PAYMENT_STATE[p.status] ?? p.status}
                    <span style={{ color: '#A39BA8', fontSize: 11, marginLeft: 6 }}>{p.reference}</span>
                  </>
                }
              >
                {major(p.amount, p.currency || cur)}
                {p.source === 'merchant_recorded' && <Muted>Recorded by you, not verified by the provider</Muted>}
                {p.online && (
                  <Muted>
                    {{ card: 'Card', transfer: 'Bank transfer', ussd: 'USSD' }[p.online.method] ?? p.online.method} on
                    the checkout page{p.status === 'paid' ? ', confirmed by Squad' : ''}
                    {p.online.test ? ' (test)' : ''}
                  </Muted>
                )}
              </Row>
            ))}
            {!!order.uri_fee && <Row label="Uri’s fee">{major(order.uri_fee, cur)}</Row>}
          </Section>
        )}

        {!!order.revisions?.length && (
          <Section title="Changes after confirmation">
            {order.revisions.map((r) => (
              <Row key={r.number} label={`#${r.number} ${r.reason}`}>
                {major(r.before.total, cur)} → {major(r.after.total, cur)}
              </Row>
            ))}
          </Section>
        )}

        {!!order.refunds?.length && (
          <Section title="Refunds">
            {order.refunds.map((r) => (
              <Row key={r.id} label={`${REFUND_STATE[r.status] ?? r.status} · ${r.reason || 'no reason'}`}>
                {major(r.amount, cur)}
                {r.status === 'requested' && rules && rules.role !== 'staff' && (
                  <Btn
                    kind="outline"
                    style={{ marginLeft: 8, height: 26 }}
                    onClick={() => run(() => OrdersService.completeRefund(order.id, r.id, 'paid out by business'))}
                  >
                    I paid this out
                  </Btn>
                )}
                {r.status === 'asking' && canAnswer(r) && (
                  <>
                    <Btn
                      style={{ marginLeft: 8, height: 26 }}
                      disabled={busy}
                      onClick={() => run(() => OrdersService.decideRefund(order.id, r.id, 'approve'))}
                    >
                      Approve
                    </Btn>
                    <Field
                      value={answers[r.id] ?? ''}
                      onChange={(v) => setAnswers((a) => ({ ...a, [r.id]: v }))}
                      placeholder="Why decline?"
                      style={{ marginLeft: 6, width: 150 }}
                    />
                    <Btn
                      kind="outline"
                      style={{ marginLeft: 6, height: 26 }}
                      disabled={busy || !(answers[r.id] ?? '').trim()}
                      onClick={() =>
                        run(() => OrdersService.decideRefund(order.id, r.id, 'decline', answers[r.id] ?? ''))
                      }
                    >
                      Decline
                    </Btn>
                  </>
                )}
                {r.status === 'asking' && !canAnswer(r) && (
                  <Muted>
                    {rules?.user_id === r.requested_by ? 'Waiting for the owner' : 'The owner can approve this'}
                  </Muted>
                )}
                {r.decision_note && <Muted>{r.decision_note}</Muted>}
              </Row>
            ))}
          </Section>
        )}

        {!!returns.length && (
          <Section title="Returns">
            {returns.map((r) => {
              const line = order.lines.find((l) => l.id === r.line_id);
              return (
                <div key={r.id} style={{ padding: '6px 0', borderBottom: '1px solid #F7F2F5' }}>
                  <Row label={`${r.quantity} × ${line?.snapshot.name ?? 'item'} · ${r.status}`}>
                    {r.reason}
                    {r.requested_by === 'customer:checkout' && <Muted>Asked by the customer on their order page</Muted>}
                    {r.decision_note && <Muted>You said: {r.decision_note}</Muted>}
                    {r.wants && <Muted>Wants {r.wants === 'exchange' ? 'an exchange' : 'their money back'}</Muted>}
                  </Row>
                  {!!r.photos?.length && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                      {r.photos.map((src, i) => (
                        <a key={src} href={src} target="_blank" rel="noopener noreferrer">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={src}
                            alt={`Photo ${i + 1} from the customer`}
                            style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 8, display: 'block' }}
                          />
                        </a>
                      ))}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {r.status === 'requested' && (
                      <>
                        <Field
                          value={answers[r.id] ?? ''}
                          onChange={(v) => setAnswers((a) => ({ ...a, [r.id]: v }))}
                          placeholder="Message to the customer (needed to reject)"
                          style={{ flex: '1 1 100%', minWidth: 180 }}
                        />
                        <Btn
                          style={{ height: 28 }}
                          disabled={busy}
                          onClick={() =>
                            run(() => OrdersService.returnAction(r.id, 'approve', { note: answers[r.id] ?? '' }))
                          }
                        >
                          Approve
                        </Btn>
                        <Btn
                          kind="danger"
                          style={{ height: 28 }}
                          disabled={busy || !(answers[r.id] ?? '').trim()}
                          onClick={() =>
                            run(() => OrdersService.returnAction(r.id, 'reject', { note: answers[r.id] ?? '' }))
                          }
                        >
                          Reject
                        </Btn>
                      </>
                    )}
                    {r.status === 'approved' && (
                      <Btn
                        style={{ height: 28 }}
                        onClick={() => run(() => OrdersService.returnAction(r.id, 'receive'))}
                      >
                        Mark received
                      </Btn>
                    )}
                    {r.status === 'received' &&
                      (['restock', 'damaged', 'write_off'] as const).map((d) => (
                        <Btn
                          key={d}
                          kind="outline"
                          style={{ height: 28 }}
                          onClick={() => run(() => OrdersService.returnAction(r.id, 'resolve', { disposition: d }))}
                        >
                          {{ restock: 'Resellable: back in stock', damaged: 'Damaged', write_off: 'Write off' }[d]}
                        </Btn>
                      ))}
                    {r.status === 'resolved' && <Muted>Outcome: {r.disposition?.replace('_', ' ')}</Muted>}
                  </div>
                </div>
              );
            })}
          </Section>
        )}

        {!!notes.length && (
          <Section title="Messages to the customer">
            {notes.map((n) => (
              <Row key={n.id} label={n.text}>
                {noteResult(n)}
              </Row>
            ))}
          </Section>
        )}

        <Section title="Timeline">
          {groupEvents(events).map(({ e, n }) => (
            <Row key={e.id} label={n > 1 ? `${eventLabel(e.type)} (×${n})` : eventLabel(e.type)}>
              {when(e.created_at)}
            </Row>
          ))}
        </Section>
      </div>
    </Frame>
  );
}

// ── list ─────────────────────────────────────────────────────────────────────

export default function OrdersPage({ isMobile }: { isMobile?: boolean }) {
  const [rows, setRows] = useState<Order[] | null>(null);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState('');
  const [creating, setCreating] = useState(false);
  const [waiting, setWaiting] = useState<WaitingOrder[]>([]);
  const [approving, setApproving] = useState(false);
  const [approvedNote, setApprovedNote] = useState('');

  const load = useCallback(() => {
    OrdersService.list({ status: status || undefined, q: q || undefined, limit: 100 })
      .then((r) => {
        setRows(r.orders);
        setTotal(r.total);
      })
      .catch((e) => setError(apiError(e, 'Could not load orders.')));
    OrdersService.waiting()
      .then((r) => setWaiting(Array.isArray(r?.orders) ? r.orders : []))
      .catch(() => setWaiting([]));
  }, [status, q]);
  const waitingIds = new Set(waiting.map((w) => w.order_id));
  const approveAll = async () => {
    setApproving(true);
    setError('');
    setApprovedNote('');
    try {
      const r = await OrdersService.approveAll();
      const done = r.approved.length;
      const parts = [
        done === 1
          ? '1 order approved. The customer was sent the link to pay.'
          : `${done} orders approved. Each customer was sent the link to pay.`,
      ];
      if (r.failed.length)
        parts.push(`Couldn't approve ${r.failed.map((f) => `${f.order_number} (${f.detail})`).join(', ')}.`);
      setApprovedNote(parts.join(' '));
      load();
    } catch (e) {
      setError(apiError(e, "Couldn't approve. Try again."));
    } finally {
      setApproving(false);
    }
  };
  useEffect(load, [load]);
  useLiveRefresh(load);

  const download = async () => {
    const csv = await OrdersService.exportCsv();
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'orders.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Pane style={{ padding: isMobile ? 12 : 20, gap: 14, flexDirection: 'column', overflowY: 'auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <Title sub="Every order from Jane and from you, with payment and fulfilment tracked separately.">Orders</Title>
        <div style={{ display: 'flex', gap: 6 }}>
          <Btn kind="outline" onClick={download}>
            Export CSV
          </Btn>
          <Btn onClick={() => setCreating(true)}>New order</Btn>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        {FILTERS.map((f) => (
          <Btn
            key={f.id}
            kind={status === f.id ? 'primary' : 'outline'}
            style={{ height: 30 }}
            onClick={() => setStatus(f.id)}
          >
            {f.label}
          </Btn>
        ))}
        <Field value={q} onChange={setQ} placeholder="Search number, name, phone or item" style={{ maxWidth: 280 }} />
      </div>
      {error && <div style={{ color: '#C62828', fontSize: 12.5 }}>{error}</div>}
      {waiting.length > 0 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
            background: '#FFF7E8',
            border: '1px solid #F5D9A8',
            borderRadius: 10,
            padding: '9px 12px',
            fontSize: 12.5,
            color: '#8F5400',
          }}
        >
          <span>
            <b>{waiting.length === 1 ? '1 order is' : `${waiting.length} orders are`} waiting for your OK</b> (
            {Array.from(new Set(waiting.flatMap((w) => w.items)))
              .slice(0, 3)
              .join(', ')}
            {new Set(waiting.flatMap((w) => w.items)).size > 3 ? ' and more' : ''}). Customers can&apos;t pay until you
            approve.
          </span>
          <Btn style={{ height: 30 }} disabled={approving} onClick={approveAll}>
            {approving ? 'Approving…' : waiting.length === 1 ? 'Approve' : `Approve all ${waiting.length}`}
          </Btn>
        </div>
      )}
      {approvedNote && <div style={{ color: '#2E7D32', fontSize: 12.5 }}>{approvedNote}</div>}
      {!rows ? (
        <Muted>Loading…</Muted>
      ) : rows.length === 0 ? (
        <Muted>No orders yet. When a customer tells Jane they want something, the order appears here.</Muted>
      ) : (
        <>
          <style>{`.uri-order-row:hover td { background: #FDF5F8; }`}</style>
          {rows.some(needsYou) && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: '#8F5400' }}>
              <span style={{ width: 7, height: 7, borderRadius: 99, background: '#E08A00', display: 'inline-block' }} />
              {rows.filter(needsYou).length === 1
                ? '1 order needs you. Open it to see what to do.'
                : `${rows.filter(needsYou).length} orders need you. Open them to see what to do.`}
            </div>
          )}
          <Table head={['Order', 'Customer', 'Total', 'Status', 'Payment', 'Fulfilment', 'Created']}>
            {rows.map((o) => (
              <tr
                key={o.id}
                onClick={() => setOpenId(o.id)}
                title="Open this order"
                className="uri-order-row"
                style={{ cursor: 'pointer', background: needsYou(o) ? '#FFFBF3' : undefined }}
              >
                <td style={{ ...cell, whiteSpace: 'nowrap' }}>
                  {needsYou(o) && (
                    <span
                      aria-label="Needs you"
                      style={{
                        display: 'inline-block',
                        width: 7,
                        height: 7,
                        borderRadius: 99,
                        background: '#E08A00',
                        marginRight: 6,
                        verticalAlign: 'middle',
                      }}
                    />
                  )}
                  <b>{o.order_number}</b>
                  {o.source === 'onebox' && <Muted>Jane</Muted>}
                </td>
                <td style={cell}>
                  {o.customer.name || '—'}
                  <Muted>{o.customer.phone}</Muted>
                </td>
                <td style={cell}>{major(o.total, o.currency)}</td>
                <td style={cell}>
                  <Tag tone={statusTone(o)} />
                  {o.test && <Tag tone={{ label: 'Test', tone: 'blue' }} />}
                </td>
                <td style={cell}>
                  <Tag
                    tone={
                      o.pay_on_delivery && o.payment_status !== 'paid'
                        ? { label: 'On delivery', tone: 'amber' }
                        : PAYMENT_TONE[o.payment_status]
                    }
                  />
                  {o.refund_due && (
                    <Tag
                      tone={
                        refundUnderway(o)
                          ? { label: 'Refund under way', tone: 'amber' }
                          : { label: 'Refund due', tone: 'red' }
                      }
                    />
                  )}
                </td>
                <td style={cell}>
                  {o.cancel_request?.status === 'asked' && ['confirmed', 'in_progress'].includes(o.status) ? (
                    <Tag tone={{ label: 'Wants to cancel', tone: 'amber' }} />
                  ) : o.status === 'in_progress' && o.receipt?.state === 'disputed' ? (
                    <Tag tone={{ label: 'Not received', tone: 'red' }} />
                  ) : o.status === 'in_progress' && o.receipt?.state === 'waiting' ? (
                    <Tag tone={{ label: 'Customer to confirm', tone: 'amber' }} />
                  ) : o.return_asked ? (
                    <Tag tone={{ label: 'Return asked', tone: 'amber' }} />
                  ) : waitingIds.has(o.id) ? (
                    <Tag tone={{ label: 'Waiting for your OK', tone: 'amber' }} />
                  ) : (
                    (FULFILMENT_LABEL[o.fulfilment_status] ?? o.fulfilment_status)
                  )}
                </td>
                <td style={cell}>{when(o.created_at)}</td>
              </tr>
            ))}
          </Table>
          <Muted>{total} orders</Muted>
        </>
      )}
      {creating && (
        <NewOrderModal
          onClose={() => setCreating(false)}
          onCreated={(o) => {
            setCreating(false);
            setOpenId(o.id);
            load();
          }}
        />
      )}
      {openId && <OrderDetail id={openId} onClose={() => setOpenId('')} onChanged={load} />}
    </Pane>
  );
}

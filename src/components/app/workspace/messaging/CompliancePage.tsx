'use client';

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  AlertTriangle,
  Ban,
  ChevronRight,
  Clock,
  MessageCircle,
  PackageX,
  RotateCcw,
  Search,
  Truck,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  OrdersService,
  type CaseAction,
  type CaseState,
  type CaseType,
  type Order,
  type OrderCase,
  type OrderEvent,
} from '@/src/api/OrdersService';
import { MSG_FONT, MSG_INK, MSG_LINE, MSG_MUTED, MSG_PINK } from './MessagingHeader';
import { OrderDetail, eventLabel, useLiveRefresh } from './OrdersPage';
import { Btn, Muted, Pane, apiError } from './ui';
import { money, when } from './catalogUi';

const STATES: { id: CaseState; label: string }[] = [
  { id: 'needs_action', label: 'Needs action' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'closed', label: 'Closed' },
];

const TYPES: { id: CaseType; label: string; icon: LucideIcon; fg: string; bg: string }[] = [
  { id: 'cancel', label: 'Cancel requests', icon: Ban, fg: '#B3261E', bg: '#FDECEC' },
  { id: 'return', label: 'Returns', icon: RotateCcw, fg: '#8A5A00', bg: '#FFF4DE' },
  { id: 'refund', label: 'Refunds', icon: Wallet, fg: '#5B3FA8', bg: '#F1ECFB' },
  { id: 'not_received', label: 'Not received', icon: PackageX, fg: '#B3261E', bg: '#FDECEC' },
  { id: 'delivery_failed', label: 'Failed deliveries', icon: Truck, fg: '#8A5A00', bg: '#FFF4DE' },
  { id: 'cancelled', label: 'Cancelled', icon: AlertTriangle, fg: '#5C5460', bg: '#F3F1F4' },
];
const typeOf = (t: CaseType) => TYPES.find((x) => x.id === t) ?? TYPES[0];

const STATE_LOOK: Record<CaseState, { fg: string; bg: string; label: string }> = {
  needs_action: { fg: '#B3261E', bg: '#FDECEC', label: 'Needs action' },
  in_progress: { fg: '#8A5A00', bg: '#FFF4DE', label: 'In progress' },
  closed: { fg: '#2E7D32', bg: '#EAF5EC', label: 'Closed' },
};

/** Who did it, in words: never a raw user id. */
function whoDid(actor: string): string {
  if (!actor || actor === 'system') return '';
  if (actor.startsWith('customer')) return ' · Customer';
  if (actor === 'jane' || actor === 'onebox') return ' · Jane';
  if (actor === 'uri-auto') return ' · Automatic';
  if (actor.startsWith('chowdeck')) return ' · Rider';
  return ' · Your team';
}

const STEP_WORDS: Record<string, string> = {
  requested: 'asked for',
  asking: 'waiting for approval',
  approved: 'approved',
  rejected: 'turned down',
  declined: 'declined',
  received: 'item back',
  resolved: 'finished',
  completed: 'money sent',
};
/** "Return update" alone says little: add what it moved to. */
function eventText(e: OrderEvent): string {
  const status = typeof e.payload?.status === 'string' ? e.payload.status : '';
  const base = e.type === 'return_status_changed' ? 'Return' : e.type === 'refund_status_changed' ? 'Refund' : '';
  if (base && status) return `${base} ${STEP_WORDS[status] ?? status.replace(/_/g, ' ')}`;
  return eventLabel(e.type);
}

const naira = (minor: number, currency: string) => money(minor / 100, currency);

function ago(iso: string | null): string {
  if (!iso) return '';
  const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 60) return `${mins || 1}m ago`;
  const h = Math.round(mins / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)}d ago`;
}

function dueIn(iso: string | null): string {
  if (!iso) return '';
  const h = Math.round((Date.parse(iso) - Date.now()) / 3600000);
  if (h <= 0) return 'Settles any moment';
  return h < 48 ? `Settles by itself in ${h}h` : `Settles by itself in ${Math.round(h / 24)} days`;
}

const chip = (on: boolean): CSSProperties => ({
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  height: 30,
  padding: '0 12px',
  borderRadius: 999,
  border: `1px solid ${on ? MSG_PINK : '#ECE6EA'}`,
  background: on ? '#FDF1F6' : '#fff',
  color: on ? MSG_PINK : '#3A3240',
  fontSize: 12.5,
  fontWeight: 600,
  fontFamily: MSG_FONT,
  cursor: 'pointer',
  whiteSpace: 'nowrap',
});

function Count({ n, strong }: { n: number; strong?: boolean }) {
  if (!n) return null;
  return (
    <span
      style={{
        minWidth: 18,
        height: 18,
        padding: '0 5px',
        borderRadius: 9,
        background: strong ? '#E0156B' : '#F1EBEE',
        color: strong ? '#fff' : '#5C5460',
        fontSize: 11,
        fontWeight: 700,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {n}
    </span>
  );
}

function TypeIcon({ type, size = 34 }: { type: CaseType; size?: number }) {
  const t = typeOf(type);
  const Icon = t.icon;
  return (
    <span
      style={{
        width: size,
        height: size,
        borderRadius: 10,
        background: t.bg,
        color: t.fg,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={1.9} />
    </span>
  );
}

/** Cancels, returns, refunds, "not received" and failed deliveries: everything to sort out after a sale. */
export default function CompliancePage({
  isMobile,
  onOpenConversation,
}: {
  isMobile?: boolean;
  onOpenConversation?: (id: string) => void;
}) {
  const [state, setState] = useState<CaseState>('needs_action');
  const [type, setType] = useState<CaseType | ''>('');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<OrderCase[] | null>(null);
  const [counts, setCounts] = useState<Record<CaseState, number>>({ needs_action: 0, in_progress: 0, closed: 0 });
  const [byType, setByType] = useState<Partial<Record<CaseType, number>>>({});
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState('');

  const load = useCallback(() => {
    OrdersService.cases({ state, type: type || undefined, q: q.trim() || undefined })
      .then((r) => {
        setRows(r.cases);
        setCounts(r.counts);
        setByType(r.by_type);
        setError('');
      })
      .catch((e) => setError(apiError(e, 'Could not load cases.')));
  }, [state, type, q]);
  useEffect(load, [load]);
  useLiveRefresh(load);

  const open = rows?.find((c) => c.id === openId) ?? null;

  return (
    <Pane style={{ padding: isMobile ? 12 : 20, gap: 14, flexDirection: 'column', overflowY: 'auto' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 700, color: MSG_INK, letterSpacing: -0.2 }}>Compliance</div>
          <Muted>Cancels, returns, refunds and delivery problems, in one place.</Muted>
        </div>
        <label
          style={{
            marginLeft: 'auto',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            height: 36,
            padding: '0 12px',
            border: '1px solid #ECE6EA',
            borderRadius: 10,
            background: '#fff',
            width: isMobile ? '100%' : 280,
            boxSizing: 'border-box',
          }}
        >
          <Search size={15} color="#8A8190" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Order number, customer or reason"
            aria-label="Search cases"
            style={{ border: 'none', outline: 'none', flex: 1, fontSize: 13, fontFamily: MSG_FONT, minWidth: 0 }}
          />
        </label>
      </div>

      <div style={{ display: 'flex', gap: 6, borderBottom: `1px solid ${MSG_LINE}` }} role="tablist">
        {STATES.map((s) => {
          const on = s.id === state;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setState(s.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                height: 36,
                padding: '0 12px',
                border: 'none',
                borderBottom: `2px solid ${on ? MSG_PINK : 'transparent'}`,
                background: 'transparent',
                color: on ? MSG_PINK : '#3A3240',
                fontWeight: on ? 700 : 500,
                fontSize: 13.5,
                fontFamily: MSG_FONT,
                cursor: 'pointer',
                marginBottom: -1,
              }}
            >
              {s.label}
              <Count n={counts[s.id]} strong={s.id === 'needs_action'} />
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
        <button type="button" onClick={() => setType('')} style={chip(type === '')}>
          All
        </button>
        {TYPES.map((t) => (
          <button key={t.id} type="button" onClick={() => setType(t.id)} style={chip(type === t.id)}>
            {t.label}
            {!!byType[t.id] && <Count n={byType[t.id] ?? 0} />}
          </button>
        ))}
      </div>

      {error && <div style={{ color: '#C62828', fontSize: 13 }}>{error}</div>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {rows === null ? (
          <Muted>Loading…</Muted>
        ) : rows.length === 0 ? (
          <div
            style={{
              padding: '40px 16px',
              textAlign: 'center',
              border: `1px dashed ${MSG_LINE}`,
              borderRadius: 14,
              background: '#fff',
            }}
          >
            <div style={{ fontWeight: 700, color: MSG_INK, marginBottom: 4 }}>
              {state === 'needs_action' ? 'Nothing needs you right now' : 'Nothing here'}
            </div>
            <Muted>Cancel requests, returns, refunds and delivery problems will show here as they come in.</Muted>
          </div>
        ) : (
          rows.map((c) => <CaseRow key={c.id} c={c} on={c.id === openId} onOpen={() => setOpenId(c.id)} />)
        )}
      </div>

      {open && (
        <CasePanel
          key={open.id}
          c={open}
          isMobile={!!isMobile}
          onClose={() => setOpenId('')}
          onChanged={load}
          onOpenConversation={onOpenConversation}
        />
      )}
    </Pane>
  );
}

function CaseRow({ c, on, onOpen }: { c: OrderCase; on: boolean; onOpen: () => void }) {
  const look = STATE_LOOK[c.state];
  return (
    <button
      type="button"
      onClick={onOpen}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 14px',
        border: `1px solid ${on ? MSG_PINK : '#F1EBEE'}`,
        borderRadius: 12,
        background: '#fff',
        textAlign: 'left',
        cursor: 'pointer',
        fontFamily: MSG_FONT,
        width: '100%',
        boxShadow: on ? '0 4px 14px rgba(224,21,107,.08)' : 'none',
      }}
    >
      <TypeIcon type={c.type} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
          <b
            style={{
              fontSize: 13.5,
              color: MSG_INK,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {c.title}
          </b>
          {c.photos.length > 0 && (
            <span style={{ fontSize: 11, color: MSG_MUTED, whiteSpace: 'nowrap' }}>
              · {c.photos.length} photo{c.photos.length > 1 ? 's' : ''}
            </span>
          )}
        </span>
        <span
          style={{
            display: 'block',
            fontSize: 12,
            color: MSG_MUTED,
            marginTop: 3,
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {c.order_number}
          {c.customer_name ? ` · ${c.customer_name}` : ''}
          {c.reason ? ` · ${c.reason}` : c.note ? ` · ${c.note}` : ''}
        </span>
      </span>
      <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
        <span
          style={{
            fontSize: 11,
            fontWeight: 700,
            color: look.fg,
            background: look.bg,
            borderRadius: 6,
            padding: '2px 8px',
          }}
        >
          {look.label}
        </span>
        <span style={{ fontSize: 11, color: MSG_MUTED, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          {c.due_at && c.state !== 'closed' ? (
            <>
              <Clock size={11} />
              {dueIn(c.due_at)}
            </>
          ) : (
            <>
              {c.amount > 0 ? `${naira(c.amount, c.currency)} · ` : ''}
              {ago(c.updated_at || c.opened_at)}
            </>
          )}
        </span>
      </span>
      <ChevronRight size={16} color="#B9B0BD" />
    </button>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ borderTop: `1px solid ${MSG_LINE}`, paddingTop: 14, marginTop: 14 }}>
      <div
        style={{
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: 0.4,
          textTransform: 'uppercase',
          color: '#8A8190',
          marginBottom: 8,
        }}
      >
        {title}
      </div>
      {children}
    </div>
  );
}

const input: CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  border: '1px solid #ECE6EA',
  borderRadius: 9,
  padding: '8px 10px',
  fontSize: 13,
  fontFamily: MSG_FONT,
  outline: 'none',
};

type Ask = '' | 'cancel' | 'keep' | 'refund' | 'reject_return' | 'decline_refund' | 'refund_sent' | 'resolve_return';

function CasePanel({
  c,
  isMobile,
  onClose,
  onChanged,
  onOpenConversation,
}: {
  c: OrderCase;
  isMobile: boolean;
  onClose: () => void;
  onChanged: () => void;
  onOpenConversation?: (id: string) => void;
}) {
  const [order, setOrder] = useState<Order | null>(null);
  const [events, setEvents] = useState<OrderEvent[]>([]);
  const [ask, setAsk] = useState<Ask>('');
  const [text, setText] = useState('');
  const [amount, setAmount] = useState(c.amount ? String(c.amount / 100) : '');
  const [disposition, setDisposition] = useState('restock');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  const [photo, setPhoto] = useState('');
  const [fullOrder, setFullOrder] = useState(false);

  const loadOrder = useCallback(() => {
    OrdersService.get(c.order_id)
      .then(setOrder)
      .catch(() => setOrder(null));
    OrdersService.events(c.order_id)
      .then((e) => setEvents(e.slice().reverse()))
      .catch(() => setEvents([]));
  }, [c.order_id]);
  useEffect(loadOrder, [loadOrder]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (photo) setPhoto('');
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photo, onClose]);

  const act = async (run: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setError('');
    try {
      await run();
      setDone(ok);
      setAsk('');
      setText('');
      onChanged();
      loadOrder();
    } catch (e) {
      setError(apiError(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const minor = Math.round(Number(amount) * 100);
  const go = (a: CaseAction) => {
    setDone('');
    setError('');
    if (a === 'ask_again')
      return act(
        () => OrdersService.askReceiptAgain(c.order_id),
        'Asked the customer again. They have 3 days to answer.'
      );
    if (a === 'approve_return')
      return act(
        () => OrdersService.returnAction(c.ref, 'approve'),
        'Return approved. The customer is told to send it back.'
      );
    if (a === 'receive_return') return act(() => OrdersService.returnAction(c.ref, 'receive'), 'Marked as received.');
    if (a === 'approve_refund')
      return act(
        () => OrdersService.decideRefund(c.order_id, c.ref, 'approve'),
        'Refund approved. Now send the money.'
      );
    if (a === 'open') return setFullOrder(true);
    setAsk(a as Ask);
  };

  const confirmAsk = () => {
    if (ask === 'cancel')
      return act(
        () => OrdersService.cancel(c.order_id, text.trim() || c.reason || 'The customer asked'),
        'Order cancelled.'
      );
    if (ask === 'keep')
      return act(() => OrdersService.keep(c.order_id, text.trim()), 'Order kept. The customer is told.');
    if (ask === 'refund')
      return act(
        () => OrdersService.refund(c.order_id, minor, text.trim() || c.title),
        'Refund started. It shows under Refunds until the money is sent.'
      );
    if (ask === 'reject_return')
      return act(() => OrdersService.returnAction(c.ref, 'reject', { note: text.trim() }), 'Return turned down.');
    if (ask === 'decline_refund')
      return act(() => OrdersService.decideRefund(c.order_id, c.ref, 'decline', text.trim()), 'Refund declined.');
    if (ask === 'refund_sent')
      return act(
        () => OrdersService.completeRefund(c.order_id, c.ref, text.trim()),
        'Marked as sent. The customer is told.'
      );
    if (ask === 'resolve_return')
      return act(() => OrdersService.returnAction(c.ref, 'resolve', { disposition }), 'Return finished.');
  };

  const BUTTONS: Record<CaseAction, { label: string; kind: 'primary' | 'outline' | 'danger' }> = {
    cancel: { label: 'Cancel the order', kind: 'danger' },
    keep: { label: 'Keep the order', kind: 'outline' },
    refund: { label: 'Refund', kind: 'primary' },
    ask_again: { label: 'Ask the customer again', kind: 'outline' },
    approve_return: { label: 'Approve return', kind: 'primary' },
    reject_return: { label: 'Turn down', kind: 'danger' },
    receive_return: { label: 'Item is back', kind: 'primary' },
    resolve_return: { label: 'Decide what happens to it', kind: 'outline' },
    approve_refund: { label: 'Approve refund', kind: 'primary' },
    decline_refund: { label: 'Decline', kind: 'danger' },
    refund_sent: { label: 'Mark refund sent', kind: 'primary' },
    open: { label: 'Open the order to rebook', kind: 'primary' },
  };
  const ASK_TEXT: Record<Exclude<Ask, ''>, { label: string; hint: string; button: string; needs?: boolean }> = {
    cancel: { label: 'Reason (the customer sees it)', hint: c.reason || 'The customer asked', button: 'Cancel order' },
    keep: { label: 'Tell the customer why', hint: "It's already on its way", button: 'Keep it' },
    refund: { label: 'Reason', hint: 'Not received', button: 'Start refund' },
    reject_return: { label: 'Why (the customer sees it)', hint: 'Outside the return window', button: 'Turn down' },
    decline_refund: { label: 'Why', hint: 'Already refunded by transfer', button: 'Decline' },
    refund_sent: { label: 'Transfer reference', hint: 'e.g. bank reference', button: 'Mark sent', needs: true },
    resolve_return: { label: '', hint: '', button: 'Finish return' },
  };

  const t = typeOf(c.type);
  const look = STATE_LOOK[c.state];
  const width = isMobile ? '100%' : 'min(520px, 100vw)';

  return (
    <>
      {!fullOrder && (
        <>
          <div
            onClick={onClose}
            style={{ position: 'fixed', inset: 0, background: 'rgba(20,10,15,.22)', zIndex: 1000 }}
            aria-hidden
          />
          <aside
            role="dialog"
            aria-label={c.title}
            style={{
              position: 'fixed',
              top: 0,
              right: 0,
              bottom: 0,
              width,
              background: '#fff',
              zIndex: 1001,
              boxShadow: '-12px 0 32px rgba(20,10,15,.14)',
              display: 'flex',
              flexDirection: 'column',
              fontFamily: MSG_FONT,
              color: MSG_INK,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '16px 18px',
                borderBottom: `1px solid ${MSG_LINE}`,
              }}
            >
              <TypeIcon type={c.type} size={38} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 11.5, color: MSG_MUTED, fontWeight: 600 }}>
                  {t.label.replace(/s$/, '')} · {c.order_number}
                </div>
                <div style={{ fontSize: 16, fontWeight: 700, letterSpacing: -0.2, marginTop: 2 }}>{c.title}</div>
              </div>
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  color: look.fg,
                  background: look.bg,
                  borderRadius: 6,
                  padding: '3px 8px',
                }}
              >
                {look.label}
              </span>
              <button
                type="button"
                aria-label="Close"
                onClick={onClose}
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 9,
                  border: '1px solid #ECE6EA',
                  background: '#fff',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px 24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700 }}>{c.customer_name || 'Customer'}</div>
                  <div style={{ fontSize: 12, color: MSG_MUTED }}>{c.customer_phone}</div>
                </div>
                {c.conversation_id && onOpenConversation && (
                  <Btn kind="outline" onClick={() => onOpenConversation(c.conversation_id)}>
                    <MessageCircle size={15} />
                    Open chat
                  </Btn>
                )}
              </div>

              {(c.reason || c.note || c.amount > 0 || c.due_at) && (
                <div
                  style={{
                    marginTop: 14,
                    background: '#FBF8FA',
                    border: `1px solid ${MSG_LINE}`,
                    borderRadius: 12,
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    fontSize: 13,
                  }}
                >
                  {c.reason && (
                    <div>
                      <span style={{ color: MSG_MUTED }}>Reason: </span>
                      {c.reason}
                    </div>
                  )}
                  {c.note && (
                    <div>
                      <span style={{ color: MSG_MUTED }}>
                        {c.type === 'not_received' ? 'Customer said: ' : 'Note: '}
                      </span>
                      {c.note}
                    </div>
                  )}
                  {c.amount > 0 && (
                    <div>
                      <span style={{ color: MSG_MUTED }}>Amount: </span>
                      <b>{naira(c.amount, c.currency)}</b>
                    </div>
                  )}
                  {c.due_at && c.state !== 'closed' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#8A5A00' }}>
                      <Clock size={13} />
                      {dueIn(c.due_at)} ({when(c.due_at)})
                    </div>
                  )}
                  <div style={{ fontSize: 11.5, color: MSG_MUTED }}>Opened {when(c.opened_at)}</div>
                </div>
              )}

              {c.photos.length > 0 && (
                <Section title="Photos from the customer">
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {c.photos.map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setPhoto(u)}
                        aria-label="See the photo bigger"
                        style={{
                          width: 92,
                          height: 92,
                          padding: 0,
                          border: `1px solid ${MSG_LINE}`,
                          borderRadius: 10,
                          overflow: 'hidden',
                          cursor: 'zoom-in',
                          background: '#F7F4F6',
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={u} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </button>
                    ))}
                  </div>
                </Section>
              )}

              {c.actions.length > 0 && (
                <Section title="What to do">
                  {!ask && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {c.actions.map((a) => (
                        <Btn key={a} kind={BUTTONS[a].kind} disabled={busy} onClick={() => go(a)}>
                          {BUTTONS[a].label}
                        </Btn>
                      ))}
                    </div>
                  )}
                  {ask && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                        border: `1px solid ${MSG_LINE}`,
                        borderRadius: 12,
                        padding: 12,
                      }}
                    >
                      {ask === 'refund' && (
                        <label
                          style={{ fontSize: 12, color: MSG_MUTED, display: 'flex', flexDirection: 'column', gap: 5 }}
                        >
                          Amount to give back ({c.currency === 'NGN' ? '₦' : c.currency})
                          <input
                            type="number"
                            min={0}
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            style={input}
                          />
                          {order && (
                            <span>Paid {naira(order.paid_amount, order.currency)}. You can give back part of it.</span>
                          )}
                        </label>
                      )}
                      {ask === 'resolve_return' ? (
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {[
                            ['restock', 'Back on sale'],
                            ['damaged', 'Damaged'],
                            ['write_off', 'Write it off'],
                          ].map(([k, l]) => (
                            <button
                              key={k}
                              type="button"
                              onClick={() => setDisposition(k)}
                              style={chip(disposition === k)}
                            >
                              {l}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <label
                          style={{ fontSize: 12, color: MSG_MUTED, display: 'flex', flexDirection: 'column', gap: 5 }}
                        >
                          {ASK_TEXT[ask].label}
                          <input
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                            placeholder={ASK_TEXT[ask].hint}
                            style={input}
                            autoFocus
                          />
                        </label>
                      )}
                      <div style={{ display: 'flex', gap: 8 }}>
                        <Btn
                          kind={
                            ask === 'cancel' || ask === 'reject_return' || ask === 'decline_refund'
                              ? 'danger'
                              : 'primary'
                          }
                          disabled={
                            busy || (ask === 'refund' && !(minor > 0)) || (!!ASK_TEXT[ask].needs && !text.trim())
                          }
                          onClick={confirmAsk}
                        >
                          {busy ? 'Working…' : ASK_TEXT[ask].button}
                        </Btn>
                        <Btn kind="ghost" onClick={() => setAsk('')}>
                          Back
                        </Btn>
                      </div>
                    </div>
                  )}
                </Section>
              )}
              {done && (
                <div
                  style={{
                    marginTop: 10,
                    fontSize: 13,
                    color: '#2E7D32',
                    background: '#EAF5EC',
                    borderRadius: 9,
                    padding: '8px 10px',
                  }}
                >
                  {done}
                </div>
              )}
              {error && <div style={{ marginTop: 10, fontSize: 13, color: '#C62828' }}>{error}</div>}

              <Section title="Order">
                {!order ? (
                  <Muted>Loading…</Muted>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                    {order.lines.map((l) => (
                      <div key={l.id} style={{ display: 'flex', gap: 8 }}>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          {l.quantity} × {l.snapshot.name}
                          {l.snapshot.variant ? (
                            <span style={{ color: MSG_MUTED }}> · {l.snapshot.variant}</span>
                          ) : null}
                        </span>
                        <span>{naira(l.line_total, order.currency)}</span>
                      </div>
                    ))}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        borderTop: `1px solid ${MSG_LINE}`,
                        paddingTop: 6,
                        marginTop: 2,
                      }}
                    >
                      <span style={{ color: MSG_MUTED }}>Total · paid {naira(order.paid_amount, order.currency)}</span>
                      <b>{naira(order.total, order.currency)}</b>
                    </div>
                    <div>
                      <Btn kind="ghost" style={{ padding: 0, height: 28 }} onClick={() => setFullOrder(true)}>
                        Open the full order
                      </Btn>
                    </div>
                  </div>
                )}
              </Section>

              <Section title="What happened">
                {events.length === 0 ? (
                  <Muted>Nothing yet.</Muted>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    {events.slice(0, 30).map((e, i) => (
                      <div key={e.id} style={{ display: 'flex', gap: 10 }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: 10 }}>
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: 4,
                              marginTop: 5,
                              background: i === 0 ? MSG_PINK : '#D9D1DC',
                            }}
                          />
                          {i < Math.min(events.length, 30) - 1 && (
                            <span style={{ flex: 1, width: 1, background: MSG_LINE }} />
                          )}
                        </div>
                        <div style={{ paddingBottom: 10, fontSize: 12.5 }}>
                          <div style={{ fontWeight: 600 }}>{eventText(e)}</div>
                          <div style={{ fontSize: 11.5, color: MSG_MUTED }}>
                            {when(e.created_at)}
                            {whoDid(e.actor)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Section>
            </div>
          </aside>
        </>
      )}

      {photo && (
        <div
          onClick={() => setPhoto('')}
          role="dialog"
          aria-label="Photo"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10,5,8,.82)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            cursor: 'zoom-out',
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 12 }} />
        </div>
      )}
      {fullOrder && (
        <OrderDetail
          id={c.order_id}
          onClose={() => setFullOrder(false)}
          onChanged={() => {
            onChanged();
            loadOrder();
          }}
        />
      )}
    </>
  );
}

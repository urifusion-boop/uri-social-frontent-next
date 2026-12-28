'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronRight,
  ImagePlus,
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
  // The open case, kept while it moves between tabs after an answer.
  const [held, setHeld] = useState<OrderCase | null>(null);

  // Only the newest answer counts: a slow, older reply never overwrites the list for the tab you're on now.
  const latest = useRef(0);
  const load = useCallback(() => {
    const mine = ++latest.current;
    OrdersService.cases({ state, type: type || undefined, q: q.trim() || undefined })
      .then((r) => {
        if (mine !== latest.current) return;
        setRows(r.cases);
        setCounts(r.counts);
        setByType(r.by_type);
        setError('');
      })
      .catch((e) => setError(apiError(e, 'Could not load cases.')));
  }, [state, type, q]);
  useEffect(load, [load]);
  useLiveRefresh(load);

  const open = rows?.find((c) => c.id === openId) ?? (held?.id === openId ? held : null);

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
          rows.map((c) => (
            <CaseRow
              key={c.id}
              c={c}
              on={c.id === openId}
              onOpen={() => {
                setHeld(c);
                setOpenId(c.id);
              }}
            />
          ))
        )}
      </div>

      {open && (
        <CasePanel
          key={open.id}
          c={open}
          isMobile={!!isMobile}
          onClose={() => setOpenId('')}
          onChanged={load}
          onMoved={(next) => {
            // after an answer the case shows under its new tab, still open and highlighted
            setHeld(next);
            setType('');
            setState(next.state);
          }}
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

type Step = {
  /** the button that opens this step */
  label: string;
  kind: 'primary' | 'outline' | 'danger';
  /** the confirm button */
  confirm: string;
  reason: 'required' | 'optional' | 'none';
  reasonLabel?: string;
  quick?: string[];
  /** the shop can attach photos */
  evidence?: boolean;
  /** those photos can go to the customer with the answer */
  share?: boolean;
  amount?: boolean;
  reference?: boolean;
  disposition?: boolean;
  /** what the message preview asks the server for; '' when the customer isn't messaged */
  preview: string;
  /** said when nobody is messaged */
  quiet?: string;
};

const STEPS: Record<CaseAction, Step> = {
  cancel: {
    label: 'Cancel the order',
    kind: 'danger',
    confirm: 'Cancel the order',
    reason: 'optional',
    reasonLabel: 'Reason',
    preview: 'cancel',
  },
  keep: {
    label: 'Keep the order',
    kind: 'outline',
    confirm: 'Keep the order',
    reason: 'required',
    reasonLabel: 'Why you are going ahead',
    quick: ["It's already on its way", "It's already been made for you", "It's past the time to cancel"],
    evidence: true,
    share: true,
    preview: 'keep',
  },
  refund: {
    label: 'Refund',
    kind: 'primary',
    confirm: 'Start the refund',
    reason: 'optional',
    reasonLabel: 'Reason (for your records)',
    quick: ['Not received', 'Arrived damaged', 'Cancelled', 'Goodwill'],
    amount: true,
    preview: '',
    quiet: 'The customer is messaged once the money is sent.',
  },
  ask_again: {
    label: 'Ask the customer again',
    kind: 'outline',
    confirm: 'Ask again',
    reason: 'none',
    preview: 'ask_again',
  },
  approve_return: {
    label: 'Approve return',
    kind: 'primary',
    confirm: 'Approve return',
    reason: 'optional',
    reasonLabel: 'How to send it back (optional)',
    quick: ['A rider will pick it up', 'Drop it at our shop'],
    preview: 'approve_return',
  },
  reject_return: {
    label: 'Turn down',
    kind: 'danger',
    confirm: 'Turn down the return',
    reason: 'required',
    reasonLabel: 'Why (the customer reads this)',
    quick: [
      'Outside the return window',
      'The item has been used',
      "The photos don't show a fault",
      'It left us sealed and undamaged',
    ],
    evidence: true,
    share: true,
    preview: 'reject_return',
  },
  receive_return: {
    label: 'Item is back',
    kind: 'primary',
    confirm: "Yes, it's back",
    reason: 'none',
    preview: 'receive_return',
  },
  resolve_return: {
    label: 'Decide what happens to it',
    kind: 'outline',
    confirm: 'Finish the return',
    reason: 'none',
    disposition: true,
    preview: 'resolve_return',
  },
  approve_refund: {
    label: 'Approve refund',
    kind: 'primary',
    confirm: 'Approve refund',
    reason: 'none',
    preview: '',
    quiet: 'Nobody is messaged yet. The customer hears once the money is sent.',
  },
  decline_refund: {
    label: 'Decline',
    kind: 'danger',
    confirm: 'Decline the refund',
    reason: 'required',
    reasonLabel: 'Why (stays in your team)',
    quick: ['Already refunded another way', 'Not eligible for a refund', 'Asked for by mistake'],
    evidence: true,
    preview: '',
    quiet: 'The customer is not messaged. This stays in your team.',
  },
  refund_sent: {
    label: 'Mark refund sent',
    kind: 'primary',
    confirm: 'Mark as sent',
    reason: 'none',
    reference: true,
    preview: 'refund_sent',
  },
  open: { label: 'Open the order to rebook', kind: 'primary', confirm: '', reason: 'none', preview: '' },
};

function Thumb({ src, onOpen, onRemove }: { src: string; onOpen: () => void; onRemove?: () => void }) {
  return (
    <span style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={onOpen}
        aria-label="See the photo bigger"
        style={{
          width: 72,
          height: 72,
          padding: 0,
          border: `1px solid ${MSG_LINE}`,
          borderRadius: 10,
          overflow: 'hidden',
          cursor: 'zoom-in',
          background: '#F7F4F6',
          display: 'block',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
      </button>
      {onRemove && (
        <button
          type="button"
          aria-label="Remove this photo"
          onClick={onRemove}
          style={{
            position: 'absolute',
            top: -6,
            right: -6,
            width: 20,
            height: 20,
            borderRadius: 10,
            border: 'none',
            background: MSG_INK,
            color: '#fff',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <X size={12} />
        </button>
      )}
    </span>
  );
}

/** One answer to a case: reason (quick picks or own words), photos, and the exact message before it goes. */
function Decide({
  c,
  action,
  order,
  onDone,
  onBack,
  onPhoto,
}: {
  c: OrderCase;
  action: CaseAction;
  order: Order | null;
  onDone: (message: string) => void;
  onBack: () => void;
  onPhoto: (src: string) => void;
}) {
  const step = STEPS[action];
  const [text, setText] = useState(action === 'cancel' ? c.reason : '');
  const [amount, setAmount] = useState(() => {
    if (c.amount) return String(c.amount / 100);
    return order ? String(Math.max(0, order.paid_amount - (order.refunded_amount ?? 0)) / 100) : '';
  });
  const [reference, setReference] = useState('');
  const [disposition, setDisposition] = useState('restock');
  const [shots, setShots] = useState<{ id: string; url: string }[]>([]);
  const [share, setShare] = useState(true);
  const [uploading, setUploading] = useState(0);
  const [preview, setPreview] = useState<{ text: string; to: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!step.preview) return;
    let gone = false;
    const timer = window.setTimeout(() => {
      OrdersService.preview(c.order_id, {
        action: step.preview,
        note: text,
        return_id: c.type === 'return' ? c.ref : undefined,
        refund_id: c.type === 'refund' ? c.ref : undefined,
      })
        .then((p) => !gone && setPreview(p))
        .catch(() => !gone && setPreview(null));
    }, 350);
    return () => {
      gone = true;
      window.clearTimeout(timer);
    };
  }, [step.preview, text, c.order_id, c.type, c.ref]);

  const addPhotos = async (files: FileList | null) => {
    const list = Array.from(files ?? []).slice(0, Math.max(0, 6 - shots.length));
    for (const f of list) {
      setUploading((n) => n + 1);
      try {
        const got = await OrdersService.addEvidence(c.order_id, f);
        setShots((s) => [...s, got]);
      } catch (e) {
        setError(apiError(e, "That photo didn't upload. Try another."));
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const minor = Math.round(Number(amount) * 100);
  const paidLeft = order ? order.paid_amount - (order.refunded_amount ?? 0) : Infinity;
  const missing =
    (step.reason === 'required' && !text.trim()) ||
    (step.amount && (!(minor > 0) || minor > paidLeft)) ||
    (step.reference && !reference.trim()) ||
    uploading > 0;
  const ids = shots.map((s) => s.id);
  const sharing = !!step.share && share && ids.length > 0;

  const submit = async () => {
    setBusy(true);
    setError('');
    const note = text.trim();
    try {
      const run: Record<CaseAction, () => Promise<unknown>> = {
        cancel: () => OrdersService.cancel(c.order_id, note || 'The customer asked'),
        keep: () => OrdersService.keep(c.order_id, note, ids, sharing),
        refund: () => OrdersService.refund(c.order_id, minor, note || c.title),
        ask_again: () => OrdersService.askReceiptAgain(c.order_id),
        approve_return: () => OrdersService.returnAction(c.ref, 'approve', { note }),
        reject_return: () => OrdersService.returnAction(c.ref, 'reject', { note, evidence: ids, share: sharing }),
        receive_return: () => OrdersService.returnAction(c.ref, 'receive'),
        resolve_return: () => OrdersService.returnAction(c.ref, 'resolve', { disposition }),
        approve_refund: () => OrdersService.decideRefund(c.order_id, c.ref, 'approve'),
        decline_refund: () => OrdersService.decideRefund(c.order_id, c.ref, 'decline', note, ids),
        refund_sent: () => OrdersService.completeRefund(c.order_id, c.ref, reference.trim()),
        open: async () => undefined,
      };
      await run[action]();
      onDone(
        preview?.text
          ? `Done. ${preview.to || 'The customer'} was sent the message${sharing ? ` and ${ids.length} photo${ids.length > 1 ? 's' : ''}` : ''}.`
          : step.quiet
            ? `Done. ${step.quiet}`
            : 'Done.'
      );
    } catch (e) {
      setError(apiError(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        border: `1px solid ${MSG_LINE}`,
        borderRadius: 12,
        padding: 14,
        background: '#fff',
      }}
    >
      <div style={{ fontWeight: 700, fontSize: 14 }}>{step.confirm}</div>

      {step.amount && (
        <label style={{ fontSize: 12, color: MSG_MUTED, display: 'flex', flexDirection: 'column', gap: 5 }}>
          Amount to give back ({c.currency === 'NGN' ? '₦' : c.currency})
          <input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} style={input} />
          {order && (
            <span style={{ color: minor > paidLeft ? '#C62828' : MSG_MUTED }}>
              {minor > paidLeft
                ? `That's more than the ${naira(paidLeft, order.currency)} left to give back.`
                : `Up to ${naira(paidLeft, order.currency)}. You can give back part of it.`}
            </span>
          )}
        </label>
      )}

      {step.disposition && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, color: MSG_MUTED }}>What happens to the item</span>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[
              ['restock', 'Back on sale', 'It goes back into stock'],
              ['damaged', 'Damaged', 'Kept out of stock'],
              ['write_off', 'Write it off', 'Counted as lost'],
            ].map(([k, l, hint]) => (
              <button
                key={k}
                type="button"
                title={hint}
                onClick={() => setDisposition(k)}
                style={chip(disposition === k)}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
      )}

      {step.reference && (
        <label style={{ fontSize: 12, color: MSG_MUTED, display: 'flex', flexDirection: 'column', gap: 5 }}>
          Transfer reference
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. the bank reference"
            style={input}
            autoFocus
          />
        </label>
      )}

      {step.reason !== 'none' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, color: MSG_MUTED }}>
            {step.reasonLabel}
            {step.reason === 'required' && <span style={{ color: '#C62828' }}> *</span>}
          </span>
          {!!step.quick?.length && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {step.quick.map((q) => (
                <button key={q} type="button" onClick={() => setText(q)} style={chip(text === q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Or write your own"
            rows={2}
            maxLength={300}
            style={{ ...input, resize: 'vertical' }}
          />
        </div>
      )}

      {step.evidence && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontSize: 12, color: MSG_MUTED }}>
            Evidence (optional): a dispatch photo, the rider&apos;s proof, a screenshot
          </span>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            {shots.map((s) => (
              <Thumb
                key={s.id}
                src={s.url}
                onOpen={() => onPhoto(s.url)}
                onRemove={() => setShots((all) => all.filter((x) => x.id !== s.id))}
              />
            ))}
            {shots.length < 6 && (
              <label
                style={{
                  width: 72,
                  height: 72,
                  borderRadius: 10,
                  border: '1.5px dashed #D9CFD6',
                  display: 'inline-flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  fontSize: 11,
                  color: MSG_MUTED,
                  cursor: 'pointer',
                  background: '#FBF8FA',
                }}
              >
                <ImagePlus size={18} />
                {uploading ? 'Uploading…' : 'Add photo'}
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    addPhotos(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
            )}
          </div>
          {step.share && shots.length > 0 && (
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
              <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
              Send these photos to the customer with the message
            </label>
          )}
        </div>
      )}

      {step.preview ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span style={{ fontSize: 12, color: MSG_MUTED }}>
            What {preview?.to || 'the customer'} gets{c.conversation_id ? ' on WhatsApp' : ''}
          </span>
          <div
            style={{
              alignSelf: 'flex-start',
              maxWidth: '100%',
              background: '#E7F8DC',
              border: '1px solid #D2EFC1',
              borderRadius: '12px 12px 12px 4px',
              padding: '9px 12px',
              fontSize: 13,
              lineHeight: 1.45,
              whiteSpace: 'pre-wrap',
              color: '#14210E',
            }}
          >
            {preview === null ? 'Writing the message…' : preview.text || 'Nothing is sent for this step.'}
            {sharing && (
              <div style={{ marginTop: 6, fontSize: 11.5, color: '#3D6B2A' }}>
                + {ids.length} photo{ids.length > 1 ? 's' : ''}
              </div>
            )}
          </div>
        </div>
      ) : (
        step.quiet && <Muted>{step.quiet}</Muted>
      )}

      {error && <div style={{ fontSize: 13, color: '#C62828' }}>{error}</div>}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <Btn kind={step.kind === 'danger' ? 'danger' : 'primary'} disabled={busy || !!missing} onClick={submit}>
          {busy ? 'Working…' : step.confirm}
        </Btn>
        <Btn kind="ghost" onClick={onBack} disabled={busy}>
          Back
        </Btn>
        {step.reason === 'required' && !text.trim() && <Muted>Pick or write a reason first.</Muted>}
      </div>
    </div>
  );
}

function CasePanel({
  c,
  isMobile,
  onClose,
  onChanged,
  onMoved,
  onOpenConversation,
}: {
  c: OrderCase;
  isMobile: boolean;
  onClose: () => void;
  onChanged: () => void;
  onMoved: (next: OrderCase) => void;
  onOpenConversation?: (id: string) => void;
}) {
  const [order, setOrder] = useState<Order | null>(null);
  const [events, setEvents] = useState<OrderEvent[]>([]);
  const [action, setAction] = useState<CaseAction | ''>('');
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
      else if (!fullOrder) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [photo, fullOrder, onClose]);

  /** After an answer: the case's new state, its next step, and the timeline, without closing anything. */
  const refreshCase = async (message: string) => {
    setAction('');
    setDone(message);
    loadOrder();
    try {
      const r = await OrdersService.cases({ q: c.order_number });
      const next = r.cases.find((x) => x.id === c.id);
      if (next) onMoved(next);
    } catch {
      /* the list refresh below still runs */
    }
    onChanged();
  };

  const start = (a: CaseAction) => {
    setDone('');
    if (a === 'open') setFullOrder(true);
    else setAction(a);
  };

  const t = typeOf(c.type);
  const look = STATE_LOOK[c.state];
  const width = isMobile ? '100%' : 'min(540px, 100vw)';
  const answered = !!c.note && c.type !== 'not_received' && c.status !== 'asked';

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
              {done && (
                <div
                  role="status"
                  style={{
                    marginBottom: 14,
                    fontSize: 13,
                    color: '#1F5E24',
                    background: '#EAF5EC',
                    border: '1px solid #CFE8D3',
                    borderRadius: 10,
                    padding: '10px 12px',
                    display: 'flex',
                    gap: 8,
                    alignItems: 'flex-start',
                  }}
                >
                  <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    {done}
                    {c.actions.length > 0 && c.state !== 'closed' ? ' Next step below.' : ''}
                  </span>
                </div>
              )}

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
                    <span style={{ color: MSG_MUTED }}>
                      {c.type === 'cancel' || c.type === 'return' ? 'Customer said: ' : 'Reason: '}
                    </span>
                    {c.reason}
                  </div>
                )}
                {c.type === 'not_received' && c.note && (
                  <div>
                    <span style={{ color: MSG_MUTED }}>Customer said: </span>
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

              {c.photos.length > 0 && (
                <Section title="Photos from the customer">
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {c.photos.map((u) => (
                      <Thumb key={u} src={u} onOpen={() => setPhoto(u)} />
                    ))}
                  </div>
                </Section>
              )}

              {answered && (
                <Section title="Your answer">
                  <div style={{ fontSize: 13, lineHeight: 1.45 }}>{c.note}</div>
                  {c.evidence.length > 0 && (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                      {c.evidence.map((u) => (
                        <Thumb key={u} src={u} onOpen={() => setPhoto(u)} />
                      ))}
                    </div>
                  )}
                  {c.evidence.length > 0 && (
                    <Muted style={{ marginTop: 6 }}>
                      {c.evidence_shared ? 'These photos were sent to the customer.' : 'Kept in your records only.'}
                    </Muted>
                  )}
                </Section>
              )}

              {c.actions.length > 0 && (
                <Section title={c.state === 'needs_action' ? 'What to do' : 'Next step'}>
                  {action ? (
                    <Decide
                      key={action}
                      c={c}
                      action={action}
                      order={order}
                      onDone={refreshCase}
                      onBack={() => setAction('')}
                      onPhoto={setPhoto}
                    />
                  ) : (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {c.actions.map((a) => (
                        <Btn key={a} kind={STEPS[a].kind} onClick={() => start(a)}>
                          {STEPS[a].label}
                        </Btn>
                      ))}
                    </div>
                  )}
                </Section>
              )}
              {c.actions.length === 0 && c.state === 'closed' && (
                <Section title="Status">
                  <Muted>This case is closed. Nothing more to do.</Muted>
                </Section>
              )}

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
                      <span style={{ color: MSG_MUTED }}>
                        Total · paid {naira(order.paid_amount, order.currency)}
                        {order.refunded_amount ? ` · refunded ${naira(order.refunded_amount, order.currency)}` : ''}
                      </span>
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
                    {events.slice(0, 30).map((e, i) => {
                      const note = typeof e.payload?.note === 'string' ? e.payload.note : '';
                      const shotsHere = Array.isArray(e.payload?.evidence) ? (e.payload.evidence as string[]) : [];
                      return (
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
                          <div style={{ paddingBottom: 10, fontSize: 12.5, minWidth: 0 }}>
                            <div style={{ fontWeight: 600 }}>{eventText(e)}</div>
                            {note && <div style={{ color: '#3A3240', marginTop: 2 }}>&ldquo;{note}&rdquo;</div>}
                            {shotsHere.length > 0 && (
                              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                                {shotsHere.map((u) => (
                                  <button
                                    key={u}
                                    type="button"
                                    onClick={() => setPhoto(u)}
                                    aria-label="See the photo"
                                    style={{
                                      width: 36,
                                      height: 36,
                                      padding: 0,
                                      border: `1px solid ${MSG_LINE}`,
                                      borderRadius: 6,
                                      overflow: 'hidden',
                                      cursor: 'zoom-in',
                                    }}
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={u} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                  </button>
                                ))}
                              </div>
                            )}
                            <div style={{ fontSize: 11.5, color: MSG_MUTED }}>
                              {when(e.created_at)}
                              {whoDid(e.actor)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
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

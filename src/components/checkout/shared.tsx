import { useState } from 'react';
import { Checkout } from '@/src/api/CheckoutService';
import s from './checkout.module.css';

const SYMBOL: Record<string, string> = { NGN: '₦', USD: '$', GBP: '£', EUR: '€' };

export const money = (minor: number, currency: string) =>
  `${SYMBOL[currency] ?? `${currency} `}${(minor / 100).toLocaleString('en-NG', {
    minimumFractionDigits: minor % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;

/** The server's times are UTC, with or without saying so. */
export const utc = (iso: string) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);

/** Times are stored in UTC; the shop's own clock is the one that matters. */
export const when = (iso: string, timeZone = 'Africa/Lagos') => {
  return utc(iso).toLocaleString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone,
  });
};

export function Totals({ order }: { order: Checkout }) {
  const cur = order.currency;
  const later = order.needs_address && order.delivery.method !== 'pickup' && !order.fees_total && !order.paid_amount;
  const route = order.delivery_options.find((o) => o.method === 'delivery' && o.by_distance);
  const where = order.mine && order.delivery.method === 'delivery' ? order.delivery.address : '';
  return (
    <div>
      {/* The one place the processing fee shows: a line in the totals, never a message in the chat. */}
      {(order.discount_total > 0 || order.fees_total > 0 || order.tax_total > 0 || (order.payment_fee ?? 0) > 0) && (
        <Row label="Items total" value={money(order.subtotal, cur)} />
      )}
      {order.discount_total > 0 && <Row label="Discount" value={`−${money(order.discount_total, cur)}`} />}
      {(order.payment_fee ?? 0) > 0 && <Row label="Processing fee" value={money(order.payment_fee ?? 0, cur)} />}
      {order.fees_total > 0 && <Row label="Delivery fee" value={money(order.fees_total, cur)} />}
      {order.fees_total > 0 && route?.from && where && (
        <p className={s.route}>
          From {route.from} to {where}
        </p>
      )}
      {order.tax_total > 0 && <Row label="Tax" value={money(order.tax_total, cur)} />}
      <div className={`${s.row} ${s.total}`}>
        <span>Total</span>
        <span>{money(order.total, cur)}</span>
      </div>
      {later && (
        <p className={s.mute}>
          {route
            ? 'The delivery fee is added once you enter your address.'
            : 'Delivery isn’t included yet. The shop will confirm it in the chat.'}
        </p>
      )}
    </div>
  );
}

export function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className={s.row}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export function Items({ order }: { order: Checkout }) {
  return (
    <>
      {order.lines.map((l) => (
        <div key={l.id} className={s.row}>
          <span style={{ overflowWrap: 'anywhere' }}>
            {l.quantity} × {l.name}
            {l.variant ? `, ${l.variant}` : ''}
            {l.start_at ? `, ${when(l.start_at, l.timezone)}` : ''}
          </span>
          <span>{money(l.line_total, order.currency)}</span>
        </div>
      ))}
    </>
  );
}

export function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={s.number}>
      <b>{value}</b>
      <button
        type="button"
        className={s.copy}
        aria-label={`Copy ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            /* some in-app browsers block copying; the number is there to select */
          }
        }}
      >
        <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
}

import { useState } from 'react';
import { Checkout } from '@/src/api/CheckoutService';
import s from './checkout.module.css';

const REASONS = [
  ['mistake', 'I ordered the wrong thing'],
  ['slow', 'It’s taking too long'],
  ['other_shop', 'I found another one'],
  ['changed', 'I changed my mind'],
  ['other', 'Something else'],
] as const;

/** Cancelling a placed order. Unpaid, it closes at once; once money or work is in it, the shop decides. */
export function Cancel({
  order,
  busy,
  onCancel,
}: {
  order: Checkout;
  busy: boolean;
  onCancel: (reason: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  if (!order.cancel) return null;
  if (!open)
    return (
      <button type="button" className={s.remove} style={{ margin: '8px 0 0' }} onClick={() => setOpen(true)}>
        Cancel this order
      </button>
    );
  return (
    <section className={s.box} style={{ background: '#fff', marginTop: 12 }} aria-label="Cancel this order">
      <fieldset className={s.chips}>
        <legend>Why are you cancelling?</legend>
        {REASONS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={reason === key} onClick={() => setReason(key)}>
            {label}
          </button>
        ))}
      </fieldset>
      <p className={s.mute} style={{ marginBottom: 10 }}>
        {order.cancel === 'ask'
          ? `${order.shop.name} decides, because the order is already paid or being prepared.`
          : 'Nothing has been charged, so it closes straight away.'}
      </p>
      <button
        type="button"
        className={s.cta}
        disabled={busy || !reason}
        onClick={async () => (await onCancel(reason)) && setOpen(false)}
      >
        {busy ? 'Sending…' : order.cancel === 'ask' ? 'Ask to cancel' : 'Cancel my order'}
      </button>
      <button type="button" className={s.second} disabled={busy} onClick={() => setOpen(false)}>
        Keep my order
      </button>
    </section>
  );
}

import { useState } from 'react';
import { Checkout } from '@/src/api/CheckoutService';
import s from './checkout.module.css';

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Africa/Lagos',
  });

/** The shop marked it delivered: the customer, not the shop, says whether it arrived. */
export function Received({
  order,
  busy,
  onReceived,
}: {
  order: Checkout;
  busy: boolean;
  onReceived: (got: boolean, note?: string) => Promise<boolean>;
}) {
  const [telling, setTelling] = useState(false);
  const [note, setNote] = useState('');
  const r = order.receipt;
  if (!r || r.state === 'confirmed') return null;
  const shop = order.shop.name;
  const pickup = order.delivery.method === 'pickup';

  if (r.state === 'disputed')
    return (
      <section className={`${s.note} ${s.warn}`} role="status" aria-label="Your order hasn't arrived">
        <b>You told {shop} it hasn’t arrived.</b> They’ll check and sort it out with you in the chat.
        {r.note && <span style={{ display: 'block', marginTop: 4 }}>You said: “{r.note}”</span>}
        <button
          type="button"
          className={s.second}
          style={{ marginTop: 10 }}
          disabled={busy}
          onClick={() => onReceived(true)}
        >
          It’s arrived now
        </button>
      </section>
    );

  return (
    <section className={s.box} style={{ background: '#fff', marginBottom: 14 }} aria-label="Did you get your order?">
      <b style={{ fontSize: 16 }}>Did you get your order?</b>
      <p className={s.mute} style={{ margin: '4px 0 12px' }}>
        {shop} marked it {pickup ? 'collected' : 'delivered'}
        {r.asked_at ? ` on ${day(r.asked_at)}` : ''}. Only you can confirm it.
      </p>
      {!telling ? (
        <>
          <button type="button" className={s.cta} disabled={busy} onClick={() => onReceived(true)}>
            {busy ? 'Saving…' : 'Yes, I’ve received it'}
          </button>
          <button type="button" className={s.second} disabled={busy} onClick={() => setTelling(true)}>
            No, I haven’t received it
          </button>
        </>
      ) : (
        <>
          <label className={s.field}>
            What happened? (optional)
            <input
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              placeholder="For example: the rider never came"
            />
          </label>
          <button
            type="button"
            className={s.cta}
            style={{ marginTop: 10 }}
            disabled={busy}
            onClick={async () => (await onReceived(false, note.trim())) && setTelling(false)}
          >
            {busy ? 'Sending…' : `Tell ${shop}`}
          </button>
          <button type="button" className={s.second} disabled={busy} onClick={() => setTelling(false)}>
            Back
          </button>
        </>
      )}
      {r.auto_at && (
        <p className={s.mute} style={{ marginTop: 10, fontSize: 12.5 }}>
          If we don’t hear from you by {day(r.auto_at)}, we’ll take it that it arrived safely.
        </p>
      )}
    </section>
  );
}

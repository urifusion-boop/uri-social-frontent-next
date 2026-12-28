import { useState } from 'react';
import { Checkout } from '@/src/api/CheckoutService';
import { money } from './shared';
import s from './checkout.module.css';

/** A discount code: one line until it's needed. */
export function Code({
  order,
  busy,
  error,
  onCode,
}: {
  order: Checkout;
  busy: boolean;
  error?: string;
  onCode: (code: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');

  if (order.code)
    return (
      <div className={s.row} style={{ marginTop: 10, alignItems: 'center' }}>
        <span>
          <b>{order.code.code}</b>
          <span className={s.mute} style={{ display: 'block', whiteSpace: 'normal' }}>
            {order.code.amount > 0
              ? `${money(order.code.amount, order.currency)} off`
              : `Spend ${money(order.code.min_total, order.currency)} or more to use it`}
          </span>
        </span>
        <button type="button" className={s.remove} disabled={busy} onClick={() => onCode('')}>
          Remove code
        </button>
      </div>
    );
  if (!open)
    return (
      <button type="button" className={s.remove} style={{ margin: '6px 0 0' }} onClick={() => setOpen(true)}>
        Have a discount code?
      </button>
    );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (typed.trim() && (await onCode(typed))) {
          setOpen(false);
          setTyped('');
        }
      }}
    >
      <div className={s.code}>
        <input
          aria-label="Discount code"
          aria-invalid={!!error}
          placeholder="Discount code"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={30}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
        <button type="submit" className={s.copy} disabled={busy || !typed.trim()} style={{ minHeight: 44 }}>
          Use it
        </button>
      </div>
      {error && (
        <span className={s.bad} role="alert">
          {error}
        </span>
      )}
    </form>
  );
}

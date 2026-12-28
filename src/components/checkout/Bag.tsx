import { Checkout, CheckoutLine } from '@/src/api/CheckoutService';
import { Code } from './Code';
import { Totals, money, when } from './shared';
import s from './checkout.module.css';

const problemText = (l: CheckoutLine) =>
  ({
    '': '',
    gone: 'No longer for sale. Remove it to go on.',
    sold_out: 'Sold out. Remove it to go on, or ask in the chat when it’s back.',
    not_enough: `Only ${l.max_quantity} left. Lower the number to go on.`,
    needs_quote: 'The shop is still working out this price. You’ll hear back in the chat.',
    pick_time: 'Pick a time:',
    no_times: 'No free times right now. Ask in the chat.',
  })[l.problem];

export function Bag({
  order,
  busy,
  onChange,
  onNext,
  onMore,
  onCode,
  errors,
}: {
  order: Checkout;
  busy: boolean;
  onChange: (id: string, change: { quantity?: number; start_at?: string }) => void;
  onNext: () => void;
  /** opens the shop's items, to add more to this order */
  onMore: () => void;
  onCode: (code: string) => Promise<boolean>;
  errors: Record<string, string>;
}) {
  const repriced = order.lines.some((l) => l.was_amount !== null);
  return (
    <>
      <div className={s.body}>
        <h1>Your bag</h1>
        {repriced && (
          <p className={`${s.note} ${s.warn}`}>A price changed since this was sent to you. The new price is shown.</p>
        )}
        {order.lines.map((l) => (
          <div key={l.id} className={s.item}>
            {l.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={s.pic} src={l.image} alt="" />
            )}
            <div className={s.what}>
              <b>{l.name}</b>
              {l.variant && <small>{l.variant}</small>}
              {l.start_at && l.problem !== 'pick_time' && <small>{when(l.start_at, l.timezone)}</small>}
              {l.problem && <span className={l.problem === 'pick_time' ? undefined : s.bad}>{problemText(l)}</span>}
              {l.problem === 'pick_time' && (
                <div className={s.slots}>
                  {l.slots?.map((x) => (
                    <button
                      key={x.start_at}
                      type="button"
                      disabled={busy}
                      onClick={() => onChange(l.id, { start_at: x.start_at })}
                    >
                      {when(x.start_at, l.timezone)}
                    </button>
                  ))}
                </div>
              )}
              <div>
                {l.problem !== 'gone' && l.problem !== 'sold_out' && (
                  <span className={s.qty}>
                    <button
                      type="button"
                      aria-label={`One less ${l.name}`}
                      disabled={busy || l.quantity <= 1}
                      onClick={() => onChange(l.id, { quantity: Math.min(l.quantity - 1, l.max_quantity || 1) })}
                    >
                      −
                    </button>
                    <span aria-live="polite">{l.quantity}</span>
                    <button
                      type="button"
                      aria-label={`One more ${l.name}`}
                      disabled={busy || l.quantity >= l.max_quantity}
                      onClick={() => onChange(l.id, { quantity: l.quantity + 1 })}
                    >
                      +
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  className={s.remove}
                  disabled={busy}
                  aria-label={`Remove ${l.name}`}
                  onClick={() => onChange(l.id, { quantity: 0 })}
                >
                  Remove
                </button>
              </div>
            </div>
            <div className={s.price}>
              {l.was_amount !== null && <s>{money(l.was_amount * l.quantity, order.currency)}</s>}
              {l.unit_amount === null ? '' : money(l.line_total, order.currency)}
            </div>
          </div>
        ))}
        <button type="button" className={s.more} disabled={busy} onClick={onMore}>
          + Add more items
        </button>
        {order.lines.length > 0 && <Code order={order} busy={busy} error={errors.code} onCode={onCode} />}
        {order.returns && (
          <>
            <h2>Returns</h2>
            <p className={s.mute}>{order.returns}</p>
          </>
        )}
      </div>
      <div className={s.foot}>
        <Totals order={order} />
        <button
          type="button"
          className={s.cta}
          style={{ marginTop: 8 }}
          disabled={busy || !order.can_place}
          onClick={onNext}
        >
          Continue
        </button>
      </div>
    </>
  );
}

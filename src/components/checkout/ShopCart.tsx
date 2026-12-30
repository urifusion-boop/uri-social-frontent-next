import { useState } from 'react';
import { ShopBag } from '@/src/api/ShopService';
import { money } from './shared';
import s from './checkout.module.css';

/**
 * The live cart on the shop page: a compact bar that shows the running count + total and, when tapped,
 * a sheet listing every line with quantity steppers, a Clear (behind a confirm) and a Checkout button
 * that goes to the order page. It mirrors the real order, so the numbers always match the chat.
 */
export function ShopCart({
  bag,
  busy,
  open,
  onOpen,
  onSetQty,
  onClear,
}: {
  bag: ShopBag;
  busy: boolean;
  open: boolean;
  onOpen: (open: boolean) => void;
  onSetQty: (lineId: string, quantity: number) => Promise<void>;
  onClear: () => Promise<void>;
}) {
  const [asking, setAsking] = useState(false);
  const count = bag.count;

  const close = () => {
    setAsking(false);
    onOpen(false);
  };
  const clear = async () => {
    await onClear();
    close();
  };

  return (
    <>
      <button
        type="button"
        className={`${s.cartBar} ${count > 0 ? s.cartBarShow : ''}`}
        onClick={() => onOpen(true)}
        aria-label="View cart"
      >
        <span className={s.cartLeft}>
          <span className={s.cartCount}>{count}</span>
          <span>{count === 1 ? 'item' : 'items'}</span>
        </span>
        <span className={s.cartRight}>
          View cart · {money(bag.items_total, bag.currency)} ›
        </span>
      </button>

      {open && (
        <div className={s.cartScrim} role="dialog" aria-label="Your cart" onClick={close}>
          <div className={s.cartSheet} onClick={(e) => e.stopPropagation()}>
            <div className={s.cartGrab} aria-hidden="true" />
            <div className={s.cartHead}>
              <b>Your cart</b>
              <div className={s.cartHeadRight}>
                {count > 0 && (
                  <button type="button" className={s.cartClear} onClick={() => setAsking(true)}>
                    Clear cart
                  </button>
                )}
                <button type="button" className={s.cartX} aria-label="Close" onClick={close}>
                  ✕
                </button>
              </div>
            </div>

            <div className={s.cartLines}>
              {bag.lines.length === 0 ? (
                <p className={s.cartEmpty}>Your cart is empty. Tap a product to add it.</p>
              ) : (
                bag.lines.map((l) => (
                  <div key={l.id} className={s.cartLine}>
                    {l.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className={s.cartThumb} src={l.image} alt="" />
                    ) : (
                      <div className={s.cartThumb} aria-hidden="true" />
                    )}
                    <div className={s.cartMid}>
                      <b>{l.name}</b>
                      <small>
                        {l.variant ? `${l.variant} · ` : ''}
                        {money(l.unit_amount, l.currency)} each
                      </small>
                    </div>
                    <div className={s.step}>
                      <button
                        type="button"
                        aria-label="One less"
                        disabled={busy}
                        onClick={() => onSetQty(l.id, l.quantity - 1)}
                      >
                        −
                      </button>
                      <span>{l.quantity}</span>
                      <button
                        type="button"
                        aria-label="One more"
                        disabled={busy}
                        onClick={() => onSetQty(l.id, l.quantity + 1)}
                      >
                        +
                      </button>
                    </div>
                    <div className={s.cartLineTotal}>{money(l.line_total, l.currency)}</div>
                  </div>
                ))
              )}
            </div>

            {count > 0 && (
              <div className={s.cartFoot}>
                <div className={s.cartRow}>
                  <span>Items</span>
                  <span>{money(bag.items_total, bag.currency)}</span>
                </div>
                <div className={s.cartRow}>
                  <span>Delivery</span>
                  <span className={s.mute}>Quoted next</span>
                </div>
                <div className={`${s.cartRow} ${s.cartRowBig}`}>
                  <span>Subtotal</span>
                  <span>{money(bag.items_total, bag.currency)}</span>
                </div>
                <a className={s.cta} href={`/order/?t=${encodeURIComponent(bag.token)}`}>
                  Checkout · {money(bag.items_total, bag.currency)} ›
                </a>
              </div>
            )}

            {asking && (
              <div className={s.cartConfirm}>
                <div className={s.cartConfirmCard}>
                  <b>Empty your cart?</b>
                  <p>
                    This removes all {count} {count === 1 ? 'item' : 'items'}. You can’t undo it.
                  </p>
                  <div className={s.cartConfirmRow}>
                    <button type="button" className={s.btnKeep} onClick={() => setAsking(false)}>
                      Keep them
                    </button>
                    <button type="button" className={s.btnEmpty} disabled={busy} onClick={clear}>
                      Yes, empty
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

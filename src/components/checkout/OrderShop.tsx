import { useEffect, useState } from 'react';
import { CheckoutProblem } from '@/src/api/CheckoutService';
import { ShopBag, ShopItem, ShopService, ShopView } from '@/src/api/ShopService';
import { ShopGrid } from './ShopGrid';
import { ShopCart } from './ShopCart';
import s from './checkout.module.css';

const emptyBag: ShopBag = { count: 0, items_total: 0, currency: 'NGN', token: '', lines: [] };

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** "Add more items" on the order page: the shop's items with the same live cart as the shop link Jane
 *  shares — the tiles highlight what's picked, a cart icon shows the count, and the sheet lets you
 *  change quantities or empty it. Everything writes to this order, so the numbers always match. */
export function OrderShop({ token, onDone }: { token: string; onDone: () => Promise<void> }) {
  const [view, setView] = useState<ShopView | null>(null);
  const [bag, setBag] = useState<ShopBag>(emptyBag);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  const [note, setNote] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let live = true;
    ShopService.forOrder(token).then(
      (got) => {
        if (!live) return;
        setView(got);
        setBag(got.bag);
      },
      (e) => live && setFailed(e instanceof CheckoutProblem ? e.message : 'The shop didn’t open. Try again.')
    );
    return () => {
      live = false;
    };
  }, [token]);

  const add = async (item: ShopItem, variantId: string) => {
    setBusy(true);
    setNote('');
    try {
      const got = await ShopService.addToOrder(token, {
        item_id: item.id,
        variant_id: variantId || undefined,
        quantity: 1,
        key: newKey(),
      });
      setBag(got.bag);
    } catch (e) {
      setNote(e instanceof CheckoutProblem ? e.message : 'That didn’t add. Try again.');
    } finally {
      setBusy(false);
    }
  };

  // the cart mirrors the real order: every change writes to the server
  const setQty = async (lineId: string, quantity: number) => {
    setBusy(true);
    try {
      const got = await ShopService.setQtyInOrder(token, lineId, Math.max(0, quantity));
      setBag(got.bag);
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    setBusy(true);
    try {
      const got = await ShopService.clearOrder(token);
      setBag(got.bag);
    } finally {
      setBusy(false);
    }
  };

  const back = async () => {
    setLeaving(true);
    try {
      await onDone();
    } finally {
      setLeaving(false);
    }
  };

  return (
    <>
      <header className={s.addHead}>
        <div className={s.addHeadText}>
          <h1>Add more items</h1>
          <span className={s.shopHint}>Tap what you want · it drops into your bag</span>
        </div>
        <button
          type="button"
          className={s.cartBtn}
          onClick={() => setCartOpen(true)}
          aria-label={bag.count > 0 ? `View bag, ${bag.count} in it` : 'View bag'}
        >
          <svg viewBox="0 0 24 24" width="21" height="21" fill="none" aria-hidden="true">
            <path
              d="M3 4h2l2.4 12.3a1 1 0 0 0 1 .8h8.2a1 1 0 0 0 1-.78L21 8H6"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="9.5" cy="20" r="1.4" fill="currentColor" />
            <circle cx="17" cy="20" r="1.4" fill="currentColor" />
          </svg>
          {bag.count > 0 && <span className={s.cartBtnBadge}>{bag.count}</span>}
        </button>
      </header>

      <div className={s.body}>
        {failed ? (
          <p className={`${s.note} ${s.error}`}>{failed}</p>
        ) : !view ? (
          <p className={s.mute}>Opening the shop…</p>
        ) : (
          <>
            {note && (
              <p className={s.shopNote} role="alert">
                {note}
              </p>
            )}
            <ShopGrid
              items={view.items}
              bag={bag}
              initialQuery=""
              disabled={view.stopped}
              onAdd={add}
              onSetQty={setQty}
            />
          </>
        )}
      </div>

      <div className={s.foot}>
        <button
          type="button"
          className={`${s.cta} ${bag.count ? s.bagBar : ''}`}
          disabled={leaving}
          onClick={back}
        >
          {bag.count ? `Back to your bag · ${bag.count} ${bag.count === 1 ? 'item' : 'items'}` : 'Back to your bag'}
        </button>
      </div>

      <ShopCart
        bag={bag}
        busy={busy}
        open={cartOpen}
        onOpen={setCartOpen}
        onSetQty={setQty}
        onClear={clear}
        onCheckout={back}
        checkoutLabel="Back to your bag"
        barless
      />
    </>
  );
}

import { useEffect, useState } from 'react';
import { CheckoutProblem } from '@/src/api/CheckoutService';
import { ShopBag, ShopItem, ShopService, ShopView } from '@/src/api/ShopService';
import { ShopGrid } from './ShopGrid';
import { money } from './shared';
import s from './checkout.module.css';

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** "Add more items" on the order page: the shop's items, added straight to this order. */
export function OrderShop({ token, onDone }: { token: string; onDone: () => Promise<void> }) {
  const [view, setView] = useState<ShopView | null>(null);
  const [bag, setBag] = useState<ShopBag | null>(null);
  const [failed, setFailed] = useState('');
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
    const got = await ShopService.addToOrder(token, {
      item_id: item.id,
      variant_id: variantId || undefined,
      quantity: 1,
      key: newKey(),
    });
    setBag(got.bag);
  };

  return (
    <>
      <div className={s.body}>
        <h1>Add more items</h1>
        {failed ? (
          <p className={`${s.note} ${s.error}`}>{failed}</p>
        ) : !view ? (
          <p className={s.mute}>Opening the shop…</p>
        ) : (
          <ShopGrid items={view.items} initialQuery="" disabled={view.stopped} onAdd={add} />
        )}
      </div>
      <div className={s.foot}>
        <button
          type="button"
          className={`${s.cta} ${bag?.count ? s.bagBar : ''}`}
          disabled={leaving}
          onClick={async () => {
            setLeaving(true);
            try {
              await onDone();
            } finally {
              setLeaving(false);
            }
          }}
        >
          {bag?.count ? (
            <>
              <span>
                Back to your bag · {bag.count} {bag.count === 1 ? 'item' : 'items'}
              </span>
              <span>{money(bag.items_total, bag.currency)}</span>
            </>
          ) : (
            'Back to your bag'
          )}
        </button>
      </div>
    </>
  );
}

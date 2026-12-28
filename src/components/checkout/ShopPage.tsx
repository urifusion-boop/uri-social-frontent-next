'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckoutProblem } from '@/src/api/CheckoutService';
import { ShopBag, ShopItem, ShopService, ShopView } from '@/src/api/ShopService';
import { ShopList } from './ShopList';
import { money } from './shared';
import s from './checkout.module.css';

const newKey = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** The shop page a chat links to: look through everything, add to this chat's order, then go to the order. */
export default function ShopPage() {
  const token = (useSearchParams()?.get('s') ?? '').split(/[^\w-]/)[0];
  const [view, setView] = useState<ShopView | null>(null);
  const [bag, setBag] = useState<ShopBag | null>(null);
  const [failed, setFailed] = useState('');

  const load = useCallback(async () => {
    try {
      const got = await ShopService.get(token);
      setView(got);
      setBag(got.bag);
      setFailed('');
    } catch (e) {
      setFailed(e instanceof CheckoutProblem ? e.message : 'This shop link isn’t working.');
    }
  }, [token]);

  useEffect(() => {
    if (token) void load();
  }, [token, load]);

  const add = async (item: ShopItem, variantId: string) => {
    const got = await ShopService.add(token, {
      item_id: item.id,
      variant_id: variantId || undefined,
      quantity: 1,
      key: newKey(),
    });
    setBag(got.bag);
  };

  if (!token || failed || !view)
    return (
      <main className={s.page}>
        <div className={s.sheet}>
          <div className={s.body}>
            <p className={s.mute}>
              {!token ? 'This shop link isn’t complete. Ask in the chat for a new one.' : failed || 'Opening the shop…'}
            </p>
          </div>
        </div>
      </main>
    );

  return (
    <main className={s.page}>
      <div className={s.sheet}>
        <header className={s.head}>
          {view.shop.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={s.logo} src={view.shop.logo} alt="" />
          ) : (
            <span className={s.logo} aria-hidden="true">
              {view.shop.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className={s.shop}>{view.shop.name}</div>
        </header>
        <div className={s.body}>
          <h1>Everything we have</h1>
          <p className={s.mute} style={{ marginBottom: 10 }}>
            Tap Add on anything you want. It goes into your order with {view.shop.name}.
          </p>
          <ShopList
            items={view.items}
            disabled={view.stopped ? `${view.shop.name} isn’t taking orders here right now.` : ''}
            onAdd={add}
          />
        </div>
        {bag && bag.count > 0 && bag.token && (
          <div className={s.foot}>
            <a className={`${s.cta} ${s.bagBar}`} href={`/order/?t=${encodeURIComponent(bag.token)}`}>
              <span>
                Your order · {bag.count} {bag.count === 1 ? 'item' : 'items'}
              </span>
              <span>{money(bag.items_total, bag.currency)} ›</span>
            </a>
          </div>
        )}
      </div>
    </main>
  );
}

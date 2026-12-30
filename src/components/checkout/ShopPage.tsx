'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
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

/** The shop page a chat links to: look through everything, add to this chat's order, then go to the order. */
export default function ShopPage() {
  const params = useSearchParams();
  const token = (params?.get('s') ?? '').split(/[^\w-]/)[0];
  // What Jane filtered to, from &q= on the link (e.g. "silver wristwatch"); empty for the full shop.
  const scope = (params?.get('q') ?? '').trim().slice(0, 80);
  const [view, setView] = useState<ShopView | null>(null);
  const [bag, setBag] = useState<ShopBag>(emptyBag);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState('');
  // a passing problem with one tap (sold out, etc.) — shown inline, doesn't blank the page
  const [note, setNote] = useState('');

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
    setBusy(true);
    setNote('');
    try {
      const got = await ShopService.add(token, {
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
      const got = await ShopService.setQty(token, lineId, Math.max(0, quantity));
      setBag(got.bag);
    } finally {
      setBusy(false);
    }
  };

  const clear = async () => {
    setBusy(true);
    try {
      const got = await ShopService.clear(token);
      setBag(got.bag);
    } finally {
      setBusy(false);
    }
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
          <h1>{scope ? `Showing “${scope}”` : 'Everything we have'}</h1>
          <p className={s.mute} style={{ marginBottom: 10 }}>
            Tap the ones you want, then add them to your order with {view.shop.name}.
          </p>
          {note && (
            <p className={s.shopNote} role="alert">
              {note}
            </p>
          )}
          <ShopGrid
            items={view.items}
            bag={bag}
            initialQuery={scope}
            disabled={view.stopped ? `${view.shop.name} isn’t taking orders here right now.` : ''}
            onAdd={add}
            onSetQty={setQty}
          />
        </div>
        <ShopCart bag={bag} busy={busy} onSetQty={setQty} onClear={clear} />
      </div>
    </main>
  );
}

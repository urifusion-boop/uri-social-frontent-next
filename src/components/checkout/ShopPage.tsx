'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckoutProblem } from '@/src/api/CheckoutService';
import { ShopBag, ShopItem, ShopService, ShopView } from '@/src/api/ShopService';
import { ShopGrid } from './ShopGrid';
import { ShopCart } from './ShopCart';
import { brandVars } from './shared';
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
  const [cartOpen, setCartOpen] = useState(false);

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
    <main className={s.page} style={brandVars(view.shop.color)}>
      <div className={s.sheet}>
        <header className={s.head}>
          {view.shop.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={s.logoImg} src={view.shop.logo} alt="" />
          ) : (
            <span className={s.logo} aria-hidden="true">
              {view.shop.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className={s.shop}>
            <span className={s.shopName}>{view.shop.name}</span>
            <span className={s.shopHint}>Tap what you want · it drops into your cart</span>
          </div>
          <button
            type="button"
            className={s.cartBtn}
            onClick={() => setCartOpen(true)}
            aria-label={bag.count > 0 ? `View cart, ${bag.count} in it` : 'View cart'}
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
          <h1>{scope ? `Showing “${scope}”` : 'Everything we have'}</h1>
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
        <ShopCart
          bag={bag}
          busy={busy}
          open={cartOpen}
          onOpen={setCartOpen}
          onSetQty={setQty}
          onClear={clear}
        />
      </div>
    </main>
  );
}

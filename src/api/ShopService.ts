// The shop page: everything a business sells, for customers to look through and add to their order. Public, like the
// order page: a chat's own link (/shop/?s=…) or an order's link is the only key. Money is in minor units.

import { CheckoutProblem } from './CheckoutService';

export interface ShopOption {
  id: string;
  name: string;
  price: number;
}

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  category: string;
  image: string;
  currency: string;
  /** the lowest price; with from_price, options cost different amounts */
  price: number;
  from_price: boolean;
  options: ShopOption[];
  /** colour/design words (photo labels, a colour attribute, option names) for the picker's filter chips */
  labels: string[];
  sold_out: boolean;
  /** booked for a time: the time is chosen on the order page */
  needs_time: boolean;
}

export interface ShopLine {
  id: string;
  item_id: string;
  variant_id: string | null;
  name: string;
  variant: string;
  quantity: number;
  unit_amount: number;
  line_total: number;
  currency: string;
  image: string;
}

export interface ShopBag {
  count: number;
  items_total: number;
  currency: string;
  /** the order's private link token, empty until something is added */
  token: string;
  /** what's in the cart right now, for the live cart on the page */
  lines: ShopLine[];
}

export interface ShopView {
  shop: { name: string; logo: string; color: string };
  items: ShopItem[];
  bag: ShopBag;
  /** why nothing can be added here right now, empty when it can */
  stopped: string;
}

export interface ShopAdd {
  item_id: string;
  variant_id?: string;
  quantity: number;
  /** the same tap sent twice adds once */
  key: string;
}

async function call<T>(path: string, body?: object, method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${process.env.NEXT_PUBLIC_URI_API_BASE_URL ?? ''}${path}`, {
      method: method ?? (body ? 'POST' : 'GET'),
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new CheckoutProblem('No internet connection. Try again in a moment.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = data?.detail;
    throw new CheckoutProblem(
      typeof d?.message === 'string' ? d.message : 'That did not work. Try again.',
      res.status,
      d?.reason ?? ''
    );
  }
  return data as T;
}

const enc = encodeURIComponent;

export const ShopService = {
  /** from a chat's own link */
  get: (token: string) => call<ShopView>(`/shop/${enc(token)}`),
  add: (token: string, add: ShopAdd) => call<{ bag: ShopBag }>(`/shop/${enc(token)}/items`, add),
  /** change a line's quantity in the cart (0 removes it) */
  setQty: (token: string, id: string, quantity: number) =>
    call<{ bag: ShopBag }>(`/shop/${enc(token)}/items`, { lines: [{ id, quantity }] }, 'PATCH'),
  /** empty the whole cart */
  clear: (token: string) => call<{ bag: ShopBag }>(`/shop/${enc(token)}/items`, undefined, 'DELETE'),
  /** "Add more items" on the order page */
  forOrder: (orderToken: string) => call<ShopView>(`/checkout/${enc(orderToken)}/shop`),
  addToOrder: (orderToken: string, add: ShopAdd) =>
    call<{ bag: ShopBag }>(`/checkout/${enc(orderToken)}/shop/items`, add),
  /** change a line's quantity while adding more (0 removes it) */
  setQtyInOrder: (orderToken: string, id: string, quantity: number) =>
    call<{ bag: ShopBag }>(`/checkout/${enc(orderToken)}/shop/items`, { lines: [{ id, quantity }] }, 'PATCH'),
  /** empty what's being added back to the order */
  clearOrder: (orderToken: string) =>
    call<{ bag: ShopBag }>(`/checkout/${enc(orderToken)}/shop/items`, undefined, 'DELETE'),
};

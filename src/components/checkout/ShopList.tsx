import { useMemo, useState } from 'react';
import { CheckoutProblem } from '@/src/api/CheckoutService';
import { ShopItem } from '@/src/api/ShopService';
import { money } from './shared';
import s from './checkout.module.css';

/**
 * Everything the shop sells, to look through and add: photo, name, description, options and price. Never how many
 * are left. Sold-out items stay on the list, greyed, so customers know the shop has them.
 */
export function ShopList({
  items,
  disabled,
  onAdd,
}: {
  items: ShopItem[];
  /** why nothing can be added right now, empty when it can */
  disabled: string;
  onAdd: (item: ShopItem, variantId: string) => Promise<void>;
}) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState('');
  const [added, setAdded] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((i) => `${i.name} ${i.description} ${i.category}`.toLowerCase().includes(q)) : items;
  }, [items, query]);

  const add = async (item: ShopItem) => {
    const variant = picked[item.id] ?? '';
    if (item.options.length && !variant) {
      setErrors((e) => ({ ...e, [item.id]: 'Choose an option first' }));
      return;
    }
    setAdding(item.id);
    setErrors((e) => ({ ...e, [item.id]: '' }));
    try {
      await onAdd(item, variant);
      setAdded(item.id);
      window.setTimeout(() => setAdded((now) => (now === item.id ? '' : now)), 2200);
    } catch (e) {
      setErrors((x) => ({
        ...x,
        [item.id]: e instanceof CheckoutProblem ? e.message : 'That didn’t work. Try again.',
      }));
    } finally {
      setAdding('');
    }
  };

  if (!items.length) return <p className={s.mute}>Nothing is listed here yet. Ask in the chat for what you need.</p>;

  return (
    <>
      {items.length > 6 && (
        <label className={s.field}>
          <span className={s.hidden}>Search</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            aria-label="Search the shop"
            maxLength={80}
          />
        </label>
      )}
      {disabled && <p className={`${s.note} ${s.warn}`}>{disabled}</p>}
      {!shown.length && <p className={s.mute}>Nothing matches “{query.trim()}”.</p>}
      <ul className={s.shopList} aria-label="Items">
        {shown.map((item) => {
          const option = item.options.find((o) => o.id === picked[item.id]);
          const price = option ? option.price : item.price;
          return (
            <li key={item.id} className={`${s.shopItem} ${item.sold_out ? s.soldOut : ''}`}>
              {item.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className={s.shopPic} src={item.image} alt="" loading="lazy" />
              ) : (
                <span className={s.shopPic} aria-hidden="true" />
              )}
              <div className={s.shopWhat}>
                <b>{item.name}</b>
                {item.description && <p className={s.shopText}>{item.description}</p>}
                <span className={s.shopPrice}>
                  {item.from_price && !option ? 'From ' : ''}
                  {money(price, item.currency)}
                </span>
                {item.options.length > 0 && !item.sold_out && (
                  <div className={s.optionChips} role="radiogroup" aria-label={`Options for ${item.name}`}>
                    {item.options.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={picked[item.id] === o.id}
                        className={picked[item.id] === o.id ? s.picked : undefined}
                        onClick={() => {
                          setPicked((p) => ({ ...p, [item.id]: o.id }));
                          setErrors((e) => ({ ...e, [item.id]: '' }));
                        }}
                      >
                        {o.name}
                      </button>
                    ))}
                  </div>
                )}
                {item.needs_time && !item.sold_out && (
                  <small className={s.mute}>You choose the time on your order.</small>
                )}
                {errors[item.id] && (
                  <span className={s.bad} role="alert">
                    {errors[item.id]}
                  </span>
                )}
                {item.sold_out ? (
                  <span className={s.shopGone}>Sold out</span>
                ) : (
                  <button
                    type="button"
                    className={s.shopAdd}
                    disabled={!!disabled || adding === item.id}
                    aria-label={`Add ${item.name}${option ? `, ${option.name}` : ''}`}
                    onClick={() => add(item)}
                  >
                    {adding === item.id ? 'Adding…' : added === item.id ? 'Added ✓' : 'Add'}
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

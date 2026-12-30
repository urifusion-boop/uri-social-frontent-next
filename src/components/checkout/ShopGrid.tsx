import { useMemo, useState } from 'react';
import { CheckoutProblem } from '@/src/api/CheckoutService';
import { ShopBag, ShopItem } from '@/src/api/ShopService';
import { money } from './shared';
import s from './checkout.module.css';

/**
 * The product grid a chat links to: photos as a grid, scoped to what the customer asked for, with
 * wrapping filter chips (category + colour/design labels). Tapping a tile drops the item straight
 * into the live cart (and again adds one more); options (sizes, colours) are picked on the tile.
 * Sold-out items stay on, greyed. Never shows how many are left.
 */
export function ShopGrid({
  items,
  bag,
  disabled,
  initialQuery,
  onAdd,
  onSetQty,
}: {
  items: ShopItem[];
  /** the current cart, so each tile can show how many of it are in (omitted on the order page) */
  bag?: ShopBag;
  /** why nothing can be added right now, empty when it can */
  disabled: string;
  /** what Jane pre-filtered to (the &q= on the link), empty for the full shop */
  initialQuery: string;
  onAdd: (item: ShopItem, variantId: string) => Promise<void>;
  /** change a line's quantity; omitted on the order page, where the order itself is the cart */
  onSetQty?: (lineId: string, quantity: number) => Promise<void>;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [chip, setChip] = useState('all');
  // which option is chosen on each tile (defaults to the first option)
  const [opt, setOpt] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});

  // Filter chips: the categories, then the colour/design labels across everything on offer.
  const chips = useMemo(() => {
    const cats: string[] = [];
    const labels: string[] = [];
    for (const it of items) {
      const c = it.category.trim();
      if (c && !cats.includes(c)) cats.push(c);
      for (const l of it.labels ?? []) if (l && !labels.includes(l)) labels.push(l);
    }
    return { cats, labels };
  }, [items]);

  const matches = (it: ShopItem, q: string) => {
    const hay = `${it.name} ${it.description} ${it.category} ${(it.labels ?? []).join(' ')}`.toLowerCase();
    return q.split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (q && !matches(it, q)) return false;
      if (chip === 'all') return true;
      if (chip.startsWith('cat:')) return it.category.toLowerCase() === chip.slice(4);
      if (chip.startsWith('lab:')) return (it.labels ?? []).includes(chip.slice(4));
      return true;
    });
  }, [items, query, chip]);

  // the chosen variant for a tile: the picked option, or its first option, or '' when it has none
  const variantOf = (it: ShopItem) => (it.options.length ? opt[it.id] ?? it.options[0].id : '');
  // the cart line (if any) for this tile's chosen variant
  const lineOf = (it: ShopItem) => {
    const v = variantOf(it);
    return (bag?.lines ?? []).find((l) => l.item_id === it.id && (l.variant_id ?? '') === v);
  };

  const guard = async (it: ShopItem, run: () => Promise<void>) => {
    if (disabled || busy[it.id]) return;
    setErrors((e) => ({ ...e, [it.id]: '' }));
    setBusy((b) => ({ ...b, [it.id]: true }));
    try {
      await run();
    } catch (e) {
      setErrors((er) => ({ ...er, [it.id]: e instanceof CheckoutProblem ? e.message : 'That didn’t work.' }));
    } finally {
      setBusy((b) => ({ ...b, [it.id]: false }));
    }
  };

  const add = (it: ShopItem) => guard(it, () => onAdd(it, variantOf(it)));
  const less = (it: ShopItem, lineId: string, qty: number) =>
    onSetQty ? guard(it, () => onSetQty(lineId, qty - 1)) : undefined;

  if (!items.length) return <p className={s.mute}>Nothing is listed here yet. Ask in the chat for what you need.</p>;

  return (
    <div className={s.gridWrap}>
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

      {(chips.cats.length > 1 || chips.labels.length > 0) && (
        <div className={s.filters} role="group" aria-label="Filter">
          <button type="button" className={`${s.fchip} ${chip === 'all' ? s.fchipOn : ''}`} onClick={() => setChip('all')}>
            All
          </button>
          {chips.cats.length > 1 &&
            chips.cats.map((c) => (
              <button
                key={`c${c}`}
                type="button"
                className={`${s.fchip} ${chip === `cat:${c.toLowerCase()}` ? s.fchipOn : ''}`}
                onClick={() => setChip(`cat:${c.toLowerCase()}`)}
              >
                {c}
              </button>
            ))}
          {chips.labels.map((l) => (
            <button
              key={`l${l}`}
              type="button"
              className={`${s.fchip} ${chip === `lab:${l}` ? s.fchipOn : ''}`}
              onClick={() => setChip(`lab:${l}`)}
            >
              {l}
            </button>
          ))}
        </div>
      )}

      {disabled && <p className={`${s.note} ${s.warn}`}>{disabled}</p>}
      {!shown.length && <p className={s.mute}>Nothing matches “{query.trim()}”.</p>}

      <ul className={s.grid} aria-label="Items">
        {shown.map((it) => {
          const v = variantOf(it);
          const chosen = it.options.find((o) => o.id === v);
          const price = chosen ? chosen.price : it.price;
          const line = lineOf(it);
          const qty = line?.quantity ?? 0;
          return (
            <li key={it.id} className={`${s.tile} ${qty ? s.tileSel : ''} ${it.sold_out ? s.soldOut : ''}`}>
              <button
                type="button"
                className={s.tilePic}
                disabled={it.sold_out || !!disabled}
                aria-label={`Add ${it.name}`}
                onClick={() => add(it)}
              >
                {it.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.image} alt="" loading="lazy" />
                ) : (
                  <span className={s.tileNoPic} aria-hidden="true" />
                )}
                {it.sold_out ? (
                  <span className={s.tileSold}>Sold out</span>
                ) : (
                  <span className={`${s.tileTick} ${qty ? s.tileTickOn : ''}`} aria-hidden="true">
                    {qty ? qty : '+'}
                  </span>
                )}
                {!it.sold_out && (chosen?.name || (it.labels ?? [])[0]) && (
                  <span className={s.tileLabel}>{chosen?.name || (it.labels ?? [])[0]}</span>
                )}
              </button>

              <div className={s.tileBody}>
                <b className={s.tileName}>{it.name}</b>
                <span className={s.tilePrice}>
                  {it.from_price && !chosen ? 'From ' : ''}
                  {money(price, it.currency)}
                </span>

                {it.options.length > 0 && !it.sold_out && (
                  <div className={s.optionChips} role="radiogroup" aria-label={`Options for ${it.name}`}>
                    {it.options.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={v === o.id}
                        className={v === o.id ? s.picked : undefined}
                        onClick={() => setOpt((p) => ({ ...p, [it.id]: o.id }))}
                      >
                        {o.name}
                      </button>
                    ))}
                  </div>
                )}

                {qty > 0 && !it.sold_out && (
                  <div className={s.step} aria-label={`Quantity of ${it.name}`}>
                    <button type="button" aria-label="One less" disabled={busy[it.id]} onClick={() => less(it, line!.id, qty)}>
                      −
                    </button>
                    <span>{qty}</span>
                    <button type="button" aria-label="One more" disabled={busy[it.id]} onClick={() => add(it)}>
                      +
                    </button>
                  </div>
                )}
                {it.needs_time && !it.sold_out && <small className={s.mute}>Time chosen on your order.</small>}
                {errors[it.id] && (
                  <span className={s.bad} role="alert">
                    {errors[it.id]}
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

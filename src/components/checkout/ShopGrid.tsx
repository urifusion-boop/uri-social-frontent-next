import { useMemo, useState } from 'react';
import { CheckoutProblem } from '@/src/api/CheckoutService';
import { ShopItem } from '@/src/api/ShopService';
import { money } from './shared';
import s from './checkout.module.css';

/**
 * The product grid a chat links to: photos as a grid, scoped to what the customer asked for, with
 * filter chips (category + colour/design labels) and multi-select — tick one or several and add them
 * all to this chat's order. Sold-out items stay on, greyed. Options (sizes, colours as variants) are
 * chosen on the tile before it can be ticked. Never shows how many are left.
 */
export function ShopGrid({
  items,
  disabled,
  initialQuery,
  onAdd,
}: {
  items: ShopItem[];
  /** why nothing can be added right now, empty when it can */
  disabled: string;
  /** what Jane pre-filtered to (the &q= on the link), empty for the full shop */
  initialQuery: string;
  onAdd: (item: ShopItem, variantId: string) => Promise<void>;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [chip, setChip] = useState('all');
  // selected item id -> chosen variant id ('' when the item has no options)
  const [sel, setSel] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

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

  const selCount = Object.keys(sel).length;

  const toggle = (it: ShopItem) => {
    if (it.sold_out || disabled) return;
    setErrors((e) => ({ ...e, [it.id]: '' }));
    setSel((prev) => {
      const next = { ...prev };
      if (it.id in next) {
        delete next[it.id];
        return next;
      }
      if (it.options.length) {
        // needs an option first — don't select yet, nudge them to pick one
        setErrors((e) => ({ ...e, [it.id]: 'Choose an option' }));
        return prev;
      }
      next[it.id] = '';
      return next;
    });
  };

  const pickOption = (it: ShopItem, variantId: string) => {
    setErrors((e) => ({ ...e, [it.id]: '' }));
    setSel((prev) => ({ ...prev, [it.id]: variantId }));
  };

  const addAll = async () => {
    setBusy(true);
    setNote('');
    const chosen = items.filter((it) => it.id in sel);
    let added = 0;
    const failed: Record<string, string> = {};
    for (const it of chosen) {
      try {
        await onAdd(it, sel[it.id]);
        added += 1;
      } catch (e) {
        failed[it.id] = e instanceof CheckoutProblem ? e.message : 'That didn’t work.';
      }
    }
    setErrors((e) => ({ ...e, ...failed }));
    setSel(Object.keys(failed).reduce<Record<string, string>>((acc, id) => ({ ...acc, [id]: sel[id] }), {}));
    setBusy(false);
    if (added) setNote(`Added ${added} to your order ✓`);
  };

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
          const picked = sel[it.id];
          const option = it.options.find((o) => o.id === picked);
          const price = option ? option.price : it.price;
          const chosen = it.id in sel;
          const tag = option?.name || (it.labels ?? [])[0] || '';
          return (
            <li
              key={it.id}
              className={`${s.tile} ${chosen ? s.tileSel : ''} ${it.sold_out ? s.soldOut : ''}`}
            >
              <button
                type="button"
                className={s.tilePic}
                aria-pressed={chosen}
                aria-label={`${chosen ? 'Remove' : 'Pick'} ${it.name}`}
                onClick={() => toggle(it)}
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
                  <span className={s.tileTick} aria-hidden="true">
                    {chosen ? '✓' : ''}
                  </span>
                )}
                {tag && !it.sold_out && <span className={s.tileLabel}>{tag}</span>}
              </button>

              <div className={s.tileBody}>
                <b className={s.tileName}>{it.name}</b>
                <span className={s.tilePrice}>
                  {it.from_price && !option ? 'From ' : ''}
                  {money(price, it.currency)}
                </span>

                {it.options.length > 0 && !it.sold_out && (
                  <div className={s.optionChips} role="radiogroup" aria-label={`Options for ${it.name}`}>
                    {it.options.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        role="radio"
                        aria-checked={picked === o.id}
                        className={picked === o.id ? s.picked : undefined}
                        onClick={() => pickOption(it, o.id)}
                      >
                        {o.name}
                      </button>
                    ))}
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

      {selCount > 0 && (
        <div className={s.addBar}>
          <span className={s.addCnt}>
            <b>{selCount}</b> selected
          </span>
          <button type="button" className={s.addBtn} disabled={busy || !!disabled} onClick={addAll}>
            {busy ? 'Adding…' : `Add ${selCount} to order`}
          </button>
        </div>
      )}
      {note && (
        <p className={s.note} role="status">
          {note}
        </p>
      )}
    </div>
  );
}

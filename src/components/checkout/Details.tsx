import { FormEvent, useEffect, useState } from 'react';
import { Checkout, CheckoutDetails, UpdateWay } from '@/src/api/CheckoutService';
import { money } from './shared';
import s from './checkout.module.css';

export function Details({
  order,
  busy,
  errors: found,
  onBack,
  onSave,
}: {
  order: Checkout;
  busy: boolean;
  errors: Record<string, string>;
  onBack: () => void;
  onSave: (details: CheckoutDetails) => void;
}) {
  const options = order.delivery_options;
  // Details typed on another phone arrive hidden, so they are never put back into the boxes.
  const known = order.mine || !order.has_details;
  const [d, setD] = useState<CheckoutDetails>({
    name: known ? order.customer.name : '',
    phone: order.mine ? order.customer.phone : '',
    email: order.mine ? order.customer.email : '',
    method: order.delivery.method || (options.length === 1 ? options[0].method : ''),
    address: order.mine ? order.delivery.address : '',
    landmark: order.mine ? order.delivery.landmark : '',
    pickup_at: order.mine ? (order.delivery.pickup_at ?? '') : '',
    ...(order.updates ? { updates: order.updates.chosen } : {}),
  });
  const updates = order.updates;
  const way: Record<UpdateWay, string> = {
    chat: 'This chat',
    whatsapp: 'WhatsApp',
    email: 'Email',
  };
  const times = options.find((o) => o.method === 'pickup')?.times ?? [];

  // A warning goes as soon as its box is being fixed; saving again checks it afresh.
  const [errors, setErrors] = useState(found);
  useEffect(() => setErrors(found), [found]);
  const set = (key: Exclude<keyof CheckoutDetails, 'updates'>, value: string) => {
    setD((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: '' }));
  };

  const box = (
    key: Exclude<keyof CheckoutDetails, 'method' | 'updates'>,
    label: string,
    more: React.InputHTMLAttributes<HTMLInputElement> = {}
  ) => (
    <label className={s.field}>
      {label}
      <input
        value={d[key]}
        onChange={(e) => set(key, e.target.value)}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `${key}-error` : undefined}
        {...more}
      />
      {errors[key] && (
        <span className={s.bad} id={`${key}-error`}>
          {errors[key]}
        </span>
      )}
    </label>
  );

  return (
    <form
      style={{ display: 'contents' }}
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSave(d);
      }}
    >
      <div className={s.body}>
        <h1>{options.length ? 'Where should it go?' : 'Who is it for?'}</h1>
        {!known && (
          <p className={`${s.note} ${s.warn}`}>
            Details were added on another phone. They’re hidden here to protect them, so enter them again to change
            them.
          </p>
        )}
        {box('name', 'Full name', { autoComplete: 'name', maxLength: 120 })}
        {box('phone', options.length ? 'Phone number for the rider' : 'Phone number', {
          type: 'tel',
          inputMode: 'tel',
          autoComplete: 'tel',
          maxLength: 30,
        })}
        {options.length > 1 && (
          <div role="radiogroup" aria-label="How to get it">
            {options.map((o) => (
              <button
                key={o.method}
                type="button"
                role="radio"
                aria-checked={d.method === o.method}
                className={s.option}
                onClick={() => set('method', o.method)}
              >
                <span>
                  <b>{o.method === 'pickup' ? 'Pick it up' : 'Deliver it'}</b>
                  <small>
                    {o.method === 'pickup' ? o.where : [o.time, o.fees].filter(Boolean).join('\n') || o.areas}
                  </small>
                </span>
                <b>{o.method === 'pickup' ? 'Free' : o.fee ? money(o.fee, order.currency) : ''}</b>
              </button>
            ))}
            {errors.method && <span className={s.bad}>{errors.method}</span>}
          </div>
        )}
        {d.method === 'pickup' && times.length > 0 && (
          <div role="radiogroup" aria-label="When will you come?">
            <b className={s.label}>When will you come?</b>
            <div className={s.times}>
              {times.map((t) => (
                <button
                  key={t.at}
                  type="button"
                  role="radio"
                  aria-checked={d.pickup_at === t.at}
                  className={s.time}
                  onClick={() => set('pickup_at', t.at)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {errors.pickup_at && <span className={s.bad}>{errors.pickup_at}</span>}
          </div>
        )}
        {d.method === 'delivery' && options.length > 0 && (
          <>
            {box('address', 'Delivery address', {
              autoComplete: 'street-address',
              maxLength: 300,
              placeholder: 'House number, street, area and city',
            })}
            {box('landmark', 'Landmark (optional)', { maxLength: 300, placeholder: 'Beside the blue gate' })}
            {options.length === 1 && (options[0].areas || options[0].fees || options[0].time) && (
              <div className={s.box}>
                <b>Delivery</b>
                <small>{[options[0].areas, options[0].fees, options[0].time].filter(Boolean).join('\n')}</small>
              </div>
            )}
          </>
        )}
        {updates && updates.options.length > 1 && (
          <div role="radiogroup" aria-label="Where should we send updates?">
            <b className={s.label}>Where should we send updates?</b>
            {updates.channel === 'instagram' && (
              <p className={s.mute}>
                Instagram only lets us message you for a day after you write. Later updates go here:
              </p>
            )}
            <div className={s.times}>
              {updates.options.map((o) => (
                <button
                  key={o}
                  type="button"
                  role="radio"
                  aria-checked={d.updates === o}
                  className={s.time}
                  onClick={() => {
                    setD((prev) => ({ ...prev, updates: o }));
                    setErrors((prev) => ({ ...prev, email: '' }));
                  }}
                >
                  {way[o]}
                </button>
              ))}
            </div>
            {d.updates === 'whatsapp' && updates.channel === 'instagram' && (
              <p className={s.mute}>To the phone number above, from {order.shop.name}’s WhatsApp.</p>
            )}
          </div>
        )}
        {box('email', d.updates === 'email' ? 'Email' : 'Email (optional)', {
          type: 'email',
          inputMode: 'email',
          autoComplete: 'email',
          maxLength: 120,
        })}
        <p className={s.mute}>Only {order.shop.name} sees this, to get your order to you.</p>
      </div>
      <div className={s.foot}>
        <button type="submit" className={s.cta} disabled={busy}>
          {busy ? 'Saving…' : 'Continue'}
        </button>
        <button type="button" className={s.second} onClick={onBack}>
          Back
        </button>
      </div>
    </form>
  );
}

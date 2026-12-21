'use client';

import { useEffect, useState } from 'react';
import { OrdersService, type RiderSettings } from '@/src/api/OrdersService';
import { MSG_MUTED } from './MessagingHeader';
import { Btn, Field, Label, Muted, Pill, Toggle, apiError } from './ui';

const BOXES = [
  ['address', 'Where riders collect from', '5 Allen Avenue, Ikeja, Lagos'],
  ['contact_name', 'Who they ask for', 'Tolu'],
  ['contact_phone', 'Number they can call', '0803 555 0142'],
] as const;

/** Chowdeck riders customers can choose at checkout. */
export default function Riders({ isMobile }: { isMobile: boolean }) {
  const [saved, setSaved] = useState<RiderSettings | null>(null);
  const [draft, setDraft] = useState({ address: '', contact_name: '', contact_phone: '' });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const show = (r: RiderSettings) => {
    setSaved(r);
    setDraft({ address: r.address, contact_name: r.contact_name, contact_phone: r.contact_phone });
    setOpen(false);
    setError('');
  };
  useEffect(() => {
    OrdersService.riders()
      .then(show)
      .catch(() => {});
  }, []);
  if (!saved?.available) return null;

  const send = async (on: boolean) => {
    setBusy(true);
    setError('');
    try {
      show(await OrdersService.saveRiders({ on, ...draft }));
    } catch (e) {
      setError(apiError(e, "Couldn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const flip = (on: boolean) =>
    on ? (saved.address ? send(true) : setOpen(true)) : saved.on ? send(false) : setOpen(false);

  return (
    <div style={{ border: '1px solid #EFE8EC', borderRadius: 10, padding: isMobile ? 10 : 12, marginTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Label>Chowdeck riders</Label>
        {saved.test && (
          <Pill fg="#8F5400" bg="#FFF4E5">
            Practice mode
          </Pill>
        )}
        <span style={{ marginLeft: 'auto', display: 'flex' }}>
          <Toggle
            on={saved.on || open}
            onChange={saved.can_edit && !busy ? flip : undefined}
            label="Offer Chowdeck riders"
          />
        </span>
      </div>
      <Muted style={{ marginTop: 3 }}>
        Customers see the delivery price for their address and pay it with the order. When it’s packed, one button sends
        the rider.
        {saved.test &&
          ` No real rider comes while this is in practice mode${saved.real_prices ? '' : ', and the prices are made up'}.`}
      </Muted>
      {saved.on && !open && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8, fontSize: 12.5 }}>
          <span>
            Collects from <b>{saved.address}</b>, {saved.contact_name}, {saved.contact_phone}
          </span>
          {saved.can_edit && (
            <Btn kind="ghost" style={{ height: 26, padding: '0 6px' }} onClick={() => setOpen(true)}>
              Change
            </Btn>
          )}
        </div>
      )}
      {open && (
        <>
          <div
            style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '2fr 1fr 1fr', gap: 10, marginTop: 8 }}
          >
            {BOXES.map(([key, label, example]) => (
              <div key={key}>
                <label
                  htmlFor={`rider-${key}`}
                  style={{ fontSize: 12, color: MSG_MUTED, display: 'block', marginBottom: 4 }}
                >
                  {label}
                </label>
                <Field
                  id={`rider-${key}`}
                  value={draft[key]}
                  onChange={(v) => setDraft({ ...draft, [key]: v })}
                  placeholder={example}
                />
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <Btn onClick={() => send(true)} disabled={busy}>
              {busy ? 'Saving…' : saved.on ? 'Save' : 'Turn on'}
            </Btn>
            <Btn kind="outline" onClick={() => show(saved)} disabled={busy}>
              Cancel
            </Btn>
          </div>
        </>
      )}
      {error && (
        <div role="alert" style={{ color: '#C62828', fontSize: 12.5, marginTop: 8 }}>
          {error}
        </div>
      )}
    </div>
  );
}

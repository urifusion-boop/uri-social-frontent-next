'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DeliveryService, type DeliveryBalance, type DeliverySettings } from '@/src/api/DeliveryService';
import { MSG_MUTED } from './MessagingHeader';
import { NumberInput, money } from './catalogUi';
import { Btn, Field, Label, Muted, Toggle, apiError } from './ui';

const BOXES = [
  ['pickup_address', 'Where riders collect from', '5 Allen Avenue, Ikeja, Lagos'],
  ['pickup_name', 'Who they ask for', 'Tolu'],
  ['pickup_phone', 'Number they can call', '0803 555 0142'],
] as const;
type Draft = Record<(typeof BOXES)[number][0], string>;
const EMPTY: Draft = { pickup_address: '', pickup_name: '', pickup_phone: '' };
const KIND = { topup: 'Top-up', charge: 'Rider', refund: 'Refund', adjustment: 'Adjustment' };

/** Chowdeck riders booked through Uri, paid from the shop's delivery balance. */
export default function Riders({ isMobile }: { isMobile: boolean }) {
  const [saved, setSaved] = useState<DeliverySettings | null>(null);
  const [wallet, setWallet] = useState<DeliveryBalance | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [history, setHistory] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const paying = useRef('');

  const show = (s: DeliverySettings) => {
    setSaved(s);
    setDraft({
      pickup_address: s.pickup_address ?? '',
      pickup_name: s.pickup_name ?? '',
      pickup_phone: s.pickup_phone ?? '',
    });
    setOpen(false);
    setError('');
  };
  const reload = useCallback(async () => {
    if (paying.current) {
      const ref = paying.current;
      const got = await DeliveryService.verifyTopUp(ref).catch(() => null);
      if (got && got.status !== 'pending') paying.current = '';
    }
    DeliveryService.balance()
      .then(setWallet)
      .catch(() => {});
  }, []);
  useEffect(() => {
    DeliveryService.settings()
      .then(show)
      .catch(() => {});
    reload();
    // Back from Squad's page in another tab: the balance may have gone up.
    window.addEventListener('focus', reload);
    return () => window.removeEventListener('focus', reload);
  }, [reload]);
  if (!saved) return null;

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(apiError(e, "Couldn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const send = (enabled: boolean, more: Partial<DeliverySettings> = {}) =>
    act(async () => show(await DeliveryService.saveSettings({ enabled, ...draft, ...more })));
  /** One setting; the server keeps every other one as it was. */
  const change = (one: Partial<DeliverySettings>) => act(async () => show(await DeliveryService.saveSettings(one)));
  const auto = saved.auto_book !== false;
  const missing = saved.auto_missing ?? [];
  const flip = (on: boolean) =>
    on ? (saved.pickup_address ? send(true) : setOpen(true)) : saved.enabled ? send(false) : setOpen(false);
  const topUp = () => {
    const tab = window.open('', '_blank');
    act(async () => {
      try {
        const got = await DeliveryService.topUp(Number(amount));
        paying.current = got.reference;
        if (tab) tab.location.href = got.checkout_url;
        else window.location.href = got.checkout_url;
        setAmount('');
      } catch (e) {
        tab?.close();
        throw e;
      }
    });
  };
  const naira = (kobo: number) => money(kobo / 100, 'NGN');

  return (
    <div style={{ border: '1px solid #EFE8EC', borderRadius: 10, padding: isMobile ? 10 : 12, marginTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Label>Chowdeck riders</Label>
        <span style={{ marginLeft: 'auto', display: 'flex' }}>
          <Toggle on={saved.enabled || open} onChange={!busy ? flip : undefined} label="Book Chowdeck riders" />
        </span>
      </div>
      <Muted style={{ marginTop: 3 }}>
        Customers pay delivery by distance: once they type their address on the order page, they see the price from your
        pickup address to theirs{wallet ? `, Chowdeck’s price plus ${wallet.margin_pct}%` : ''}, added to their total.
        The rider is paid from your delivery balance priced the same way when it’s booked, so delivery about breaks even
        for you. Any delivery fee you typed in Business details isn’t used. The customer gets the tracking link and a
        code.
      </Muted>
      {saved.enabled && !open && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8, fontSize: 12.5 }}>
          <span>
            Collects from <b>{saved.pickup_address}</b>, {saved.pickup_name}, {saved.pickup_phone}
          </span>
          <Btn kind="ghost" style={{ height: 26, padding: '0 6px' }} onClick={() => setOpen(true)}>
            Change
          </Btn>
        </div>
      )}
      {saved.enabled && !open && (
        <div style={{ borderTop: '1px solid #F7F2F5', marginTop: 10, paddingTop: 8 }}>
          <Setting
            title="Book a Chowdeck rider for me when an order is paid"
            note={
              auto
                ? 'Uri books the rider and pays it from your delivery balance. You can still book or cancel from the order.'
                : 'Off: you book each rider from the order yourself.'
            }
          >
            <Toggle
              on={auto}
              onChange={!busy ? (on) => change({ auto_book: on }) : undefined}
              label="Book a Chowdeck rider for me when an order is paid"
            />
          </Setting>
          {auto && (
            <>
              <Packing
                minutes={saved.packing_minutes ?? 0}
                busy={busy}
                isMobile={isMobile}
                onSave={(m) => change({ packing_minutes: m })}
              />
              <Setting
                title="Only book riders during my opening hours"
                note={
                  saved.only_when_open !== false
                    ? 'Your opening hours are your pickup times in Business details. An order paid after closing gets its rider when you open.'
                    : 'Off: riders are booked any time, day or night.'
                }
              >
                <Toggle
                  on={saved.only_when_open !== false}
                  onChange={!busy ? (on) => change({ only_when_open: on }) : undefined}
                  label="Only book riders during my opening hours"
                />
              </Setting>
            </>
          )}
          {auto && missing.length > 0 && (
            <div
              style={{
                marginTop: 8,
                fontSize: 12,
                background: '#FFF8EB',
                border: '1px solid #F5E1B8',
                borderRadius: 8,
                padding: '6px 8px',
              }}
            >
              Add these and riders are booked by themselves: {missing.join(', ')}.
            </div>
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
              {busy ? 'Saving…' : saved.enabled ? 'Save' : 'Turn on'}
            </Btn>
            <Btn kind="outline" onClick={() => show(saved)} disabled={busy}>
              Cancel
            </Btn>
          </div>
        </>
      )}
      {saved.enabled && wallet && (
        <div style={{ borderTop: '1px solid #F7F2F5', marginTop: 10, paddingTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12.5 }}>
            <span>
              Delivery balance <b>{naira(wallet.balance)}</b>
            </span>
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ width: 110 }}>
                <NumberInput value={amount} onChange={setAmount} placeholder="₦ amount" />
              </span>
              <Btn style={{ height: 30 }} disabled={busy || !amount} onClick={topUp}>
                Top up
              </Btn>
            </span>
          </div>
          {wallet.history.length > 0 && (
            <Btn
              kind="ghost"
              style={{ height: 24, padding: '0 4px', marginTop: 4 }}
              onClick={() => setHistory(!history)}
            >
              {history ? 'Hide history' : 'See history'}
            </Btn>
          )}
          {history &&
            wallet.history
              // A booking Chowdeck refused is charged and refunded at once: one line, "not charged".
              .filter((h) => !(h.kind === 'charge' && h.booking === 'failed'))
              .map((h, i) => {
                const refused = h.kind === 'refund' && h.booking === 'failed';
                return (
                  <div key={i} style={{ display: 'flex', gap: 8, fontSize: 12, color: MSG_MUTED, paddingTop: 4 }}>
                    <span style={{ width: 84 }}>
                      {new Date(h.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                    </span>
                    <span style={{ flex: 1 }}>{refused ? "Booking didn't go through" : KIND[h.kind]}</span>
                    {refused ? (
                      <span>Not charged</span>
                    ) : (
                      <span style={{ color: h.amount < 0 ? '#C62828' : '#1B6B3A' }}>
                        {h.amount < 0 ? '−' : '+'}
                        {naira(Math.abs(h.amount))}
                      </span>
                    )}
                  </div>
                );
              })}
        </div>
      )}
      {error && (
        <div role="alert" style={{ color: '#C62828', fontSize: 12.5, marginTop: 8 }}>
          {error}
        </div>
      )}
    </div>
  );
}

function Setting({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12.5, fontWeight: 600 }}>{title}</div>
        <Muted style={{ marginTop: 1 }}>{note}</Muted>
      </div>
      {children}
    </div>
  );
}

const QUICK = [0, 5, 15, 30, 60];
const MOST = 1440;

export function minutesLabel(m: number): string {
  if (m === 0) return 'Straight away';
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'}`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return `${h} hour${h === 1 ? '' : 's'}${rest ? ` ${rest} min` : ''}`;
}

/** How long after the payment the rider is booked: a quick pick or any number of minutes up to a day. */
function Packing({
  minutes,
  busy,
  isMobile,
  onSave,
}: {
  minutes: number;
  busy: boolean;
  isMobile: boolean;
  onSave: (m: number) => void;
}) {
  const [typed, setTyped] = useState(String(minutes));
  useEffect(() => setTyped(String(minutes)), [minutes]);
  const n = Number(typed);
  const ok = typed.trim() !== '' && Number.isInteger(n) && n >= 0 && n <= MOST;
  const save = () => ok && n !== minutes && onSave(n);
  const chip = (on: boolean): React.CSSProperties => ({
    height: 30,
    padding: '0 10px',
    borderRadius: 999,
    border: `1px solid ${on ? '#E91E63' : '#EFE8EC'}`,
    background: on ? '#FDE7EF' : '#fff',
    color: on ? '#AD1457' : '#3B2F35',
    fontSize: 12.5,
    fontWeight: on ? 600 : 500,
    cursor: busy ? 'default' : 'pointer',
  });
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ fontSize: 12.5, fontWeight: 600 }}>When to book the rider</div>
      <Muted style={{ marginTop: 1 }}>
        {minutes === 0
          ? 'The moment the payment is confirmed. Chowdeck then sends its nearest free rider.'
          : `${minutesLabel(minutes)} after the payment is confirmed, so the order is packed when the rider arrives.`}
      </Muted>
      <div
        role="radiogroup"
        aria-label="When to book the rider"
        style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}
      >
        {QUICK.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={minutes === m}
            disabled={busy}
            onClick={() => m !== minutes && onSave(m)}
            style={chip(minutes === m)}
          >
            {m === 0 ? 'Straight away' : minutesLabel(m)}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
        style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: isMobile ? 'wrap' : 'nowrap' }}
      >
        <label htmlFor="rider-packing" style={{ fontSize: 12.5, color: MSG_MUTED }}>
          Or after
        </label>
        <input
          id="rider-packing"
          type="number"
          inputMode="numeric"
          min={0}
          max={MOST}
          step={1}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={save}
          style={{
            width: 84,
            height: 30,
            border: '1px solid #EFE8EC',
            borderRadius: 6,
            padding: '0 8px',
            fontSize: 12.5,
          }}
        />
        <span style={{ fontSize: 12.5, color: MSG_MUTED }}>minutes</span>
        <Btn
          kind="ghost"
          type="submit"
          disabled={busy || !ok || n === minutes}
          style={{ height: 30, padding: '0 10px' }}
        >
          Save
        </Btn>
      </form>
      {!ok && (
        <div role="alert" style={{ fontSize: 12, color: '#B42318', marginTop: 4 }}>
          Type a whole number of minutes, from 0 to {MOST.toLocaleString()} (a day).
        </div>
      )}
    </div>
  );
}

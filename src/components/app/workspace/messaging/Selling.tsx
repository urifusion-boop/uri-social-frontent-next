'use client';

import { useEffect, useState } from 'react';
import { OrdersService, type DiscountCode, type Selling as Saved } from '@/src/api/OrdersService';
import { MSG_MUTED } from './MessagingHeader';
import { NumberInput, Select, inputStyle, money } from './catalogUi';
import { Btn, Field, Label, Muted, Pill, Toggle, apiError } from './ui';

const EMPTY = {
  code: '',
  kind: 'percent' as 'percent' | 'amount',
  value: '',
  min: '',
  uses: '',
  ends: '',
  once: false,
};
const STATE = {
  on: { label: 'On', fg: '#1B6B3A', bg: '#E7F7EE' },
  off: { label: 'Off', fg: '#5C5460', bg: '#F3F2EF' },
  ended: { label: 'Ended', fg: '#5C5460', bg: '#F3F2EF' },
  used_up: { label: 'Used up', fg: '#8F5400', bg: '#FFF4E5' },
};
const num = (v: string) => (v === '' ? null : Number(v));

const rules = (c: DiscountCode) =>
  [
    c.kind === 'percent' ? `${c.value}% off` : `${money(c.value / 100, c.currency)} off`,
    c.min_total > 0 && `from ${money(c.min_total / 100, c.currency)}`,
    c.once && 'once per customer',
    c.ends_on &&
      `until ${new Date(`${c.ends_on}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`,
    c.max_uses ? `${c.used} of ${c.max_uses} used` : `${c.used} used`,
  ]
    .filter(Boolean)
    .join(' · ');

/** Buy buttons under product photos in the chat, the switches for checkout, and the discount codes customers can type. */
export default function Selling({ isMobile }: { isMobile: boolean }) {
  const [saved, setSaved] = useState<Saved | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    OrdersService.selling()
      .then(setSaved)
      .catch(() => {});
  }, []);
  if (!saved) return null;

  const run = async (action: () => Promise<Saved>) => {
    setBusy(true);
    setError('');
    try {
      setSaved(await action());
      return true;
    } catch (e) {
      setError(apiError(e, "Couldn't save. Try again."));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async () => {
    const done = await run(() =>
      OrdersService.addCode({
        code: draft.code,
        kind: draft.kind,
        value: num(draft.value),
        min_total: num(draft.min),
        max_uses: num(draft.uses),
        once: draft.once,
        ends_on: draft.ends,
      })
    );
    if (done) {
      setAdding(false);
      setDraft(EMPTY);
    }
  };
  const card = { border: '1px solid #EFE8EC', borderRadius: 10, padding: isMobile ? 10 : 12, marginTop: 10 };
  const small = { height: 26, padding: '0 8px', fontSize: 12 };
  const paused = saved.paused;
  const line = {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    marginTop: 8,
    borderTop: '1px solid #F7F2F5',
  };
  const caption = (text: string) => <div style={{ fontSize: 12, color: MSG_MUTED, marginBottom: 4 }}>{text}</div>;

  return (
    <>
      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Label>Buy buttons in the chat</Label>
          <span style={{ marginLeft: 'auto', display: 'flex' }}>
            <Toggle
              on={saved.buttons}
              onChange={
                saved.can_edit && !busy ? (on) => run(() => OrdersService.saveSelling({ buttons: on })) : undefined
              }
              label="Buy buttons in the chat"
            />
          </span>
        </div>
        <Muted style={{ marginTop: 3 }}>
          Product photos sent on WhatsApp, Instagram and Messenger come with “Buy now” and “Add to bag”. Tapping one
          opens the customer’s bag.
        </Muted>
      </div>
      <div style={card}>
        <Label>Checkout</Label>
        {[
          {
            key: 'paused',
            title: 'Pause checkout',
            note: paused
              ? 'Paused. Customers can still chat and keep a bag, and you’re told when someone is ready to pay.'
              : 'Customers can still chat and keep a bag. You’re told when someone is ready to pay.',
            on: paused,
            set: (on: boolean) => ({ paused: on }),
          },
          {
            key: 'bag_reminder',
            title: 'Bag reminder',
            note: 'One message, 3 hours after someone leaves a bag without checking out. Never more than once.',
            on: saved.bag_reminder,
            set: (on: boolean) => ({ bag_reminder: on }),
          },
          {
            key: 'fees_on_customer',
            title: 'Customers pay the payment fees',
            note: saved.fees_on_customer
              ? 'Squad’s 1.2% and Uri’s 2% are added to the total as a “Payment fee”, so you get your full price. A ₦5,000 order costs the customer ₦5,162.'
              : 'The fees come out of your price. On a ₦5,000 order the customer pays ₦5,000 and you get ₦4,840.',
            on: saved.fees_on_customer,
            set: (on: boolean) => ({ fees_on_customer: on }),
          },
          {
            key: 'on_delivery',
            title: 'Pay on delivery',
            note: 'Customers pay your own rider, or pay when they pick it up. Chowdeck riders don’t collect money.',
            on: saved.on_delivery,
            set: (on: boolean) => ({ on_delivery: on }),
          },
        ].map((row) => (
          <div key={row.key} style={line}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{row.title}</div>
              <Muted style={{ marginTop: 1 }}>{row.note}</Muted>
            </div>
            <Toggle
              on={row.on}
              onChange={saved.can_edit && !busy ? (on) => run(() => OrdersService.saveSelling(row.set(on))) : undefined}
              label={row.title}
            />
          </div>
        ))}
        <div style={line}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 600 }}>Buying in each chat app</div>
            <Muted style={{ marginTop: 1 }}>Off: Jane still chats there, but customers can’t place an order.</Muted>
          </div>
        </div>
        <div style={{ display: 'flex', gap: isMobile ? 12 : 18, flexWrap: 'wrap', marginTop: 6 }}>
          {saved.channels.map((c) => (
            <span key={c.key} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
              <Toggle
                on={c.on && !paused}
                onChange={
                  saved.can_edit && !busy && !paused
                    ? (on) =>
                        run(() =>
                          OrdersService.saveSelling({
                            channels_off: on
                              ? saved.channels_off.filter((k) => k !== c.key)
                              : [...saved.channels_off, c.key],
                          })
                        )
                    : undefined
                }
                label={`Buying on ${c.name}`}
              />
              {c.name}
            </span>
          ))}
        </div>
      </div>
      <div style={card}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Label>Discount codes</Label>
          {saved.can_edit && !adding && (
            <Btn kind="outline" style={{ ...small, marginLeft: 'auto' }} onClick={() => setAdding(true)}>
              Add a code
            </Btn>
          )}
        </div>
        <Muted style={{ marginTop: 3 }}>Customers type the code on their order page. Delivery isn’t discounted.</Muted>
        {adding && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(3, 1fr)',
                gap: 10,
                marginTop: 8,
              }}
            >
              <div>
                {caption('Code')}
                <Field
                  value={draft.code}
                  onChange={(v) => setDraft({ ...draft, code: v.toUpperCase() })}
                  placeholder="NAYA5"
                />
              </div>
              <div>
                {caption('Takes off')}
                <Select
                  value={draft.kind}
                  onChange={(kind) => setDraft({ ...draft, kind })}
                  options={[
                    { value: 'percent', label: 'A percentage' },
                    { value: 'amount', label: 'An amount (₦)' },
                  ]}
                />
              </div>
              <div>
                {caption(draft.kind === 'percent' ? 'Percent off' : 'Amount off (₦)')}
                <NumberInput
                  value={draft.value}
                  onChange={(value) => setDraft({ ...draft, value })}
                  placeholder={draft.kind === 'percent' ? '10' : '2,000'}
                />
              </div>
              <div>
                {caption('Smallest order (₦)')}
                <NumberInput value={draft.min} onChange={(min) => setDraft({ ...draft, min })} placeholder="Any" />
              </div>
              <div>
                {caption('How many uses')}
                <NumberInput
                  value={draft.uses}
                  onChange={(uses) => setDraft({ ...draft, uses })}
                  placeholder="No limit"
                />
              </div>
              <div>
                {caption('Last day')}
                <input
                  type="date"
                  aria-label="Last day"
                  value={draft.ends}
                  onChange={(e) => setDraft({ ...draft, ends: e.target.value })}
                  style={inputStyle}
                />
              </div>
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, marginTop: 8 }}>
              <input
                type="checkbox"
                checked={draft.once}
                onChange={(e) => setDraft({ ...draft, once: e.target.checked })}
              />
              Each customer can use it once
            </label>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <Btn type="submit" disabled={busy || !draft.code || !draft.value}>
                {busy ? 'Saving…' : 'Save code'}
              </Btn>
              <Btn
                kind="outline"
                disabled={busy}
                onClick={() => {
                  setAdding(false);
                  setError('');
                }}
              >
                Cancel
              </Btn>
            </div>
          </form>
        )}
        {saved.codes.map((c) => (
          <div
            key={c.code}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              flexWrap: 'wrap',
              padding: '7px 0 0',
              marginTop: 7,
              borderTop: '1px solid #F7F2F5',
              fontSize: 12.5,
            }}
          >
            <b>{c.code}</b>
            <Pill fg={STATE[c.state].fg} bg={STATE[c.state].bg}>
              {STATE[c.state].label}
            </Pill>
            <span style={{ color: MSG_MUTED, flex: 1, minWidth: 140 }}>{rules(c)}</span>
            {saved.can_edit && (
              <>
                {(c.state === 'on' || c.state === 'off') && (
                  <Btn
                    kind="ghost"
                    style={small}
                    disabled={busy}
                    onClick={() => run(() => OrdersService.turnCode(c.code, c.state === 'off'))}
                  >
                    {c.state === 'off' ? 'Turn on' : 'Turn off'}
                  </Btn>
                )}
                <Btn
                  kind="ghost"
                  style={{ ...small, color: '#C62828' }}
                  disabled={busy}
                  onClick={() => run(() => OrdersService.deleteCode(c.code))}
                >
                  Delete
                </Btn>
              </>
            )}
          </div>
        ))}
      </div>
      {error && (
        <div role="alert" style={{ color: '#C62828', fontSize: 12.5, marginTop: 8 }}>
          {error}
        </div>
      )}
    </>
  );
}

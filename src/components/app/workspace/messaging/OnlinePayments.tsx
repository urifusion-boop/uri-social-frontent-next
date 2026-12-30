'use client';

import { useEffect, useRef, useState } from 'react';
import { OrdersService, type Payouts } from '@/src/api/OrdersService';
import { MSG_MUTED } from './MessagingHeader';
import { Select } from './catalogUi';
import { Btn, Field, Label, Muted, Pill, Toggle, apiError } from './ui';

/** Card, transfer and USSD on the checkout page, paid out to the business's own bank account. */
export default function OnlinePayments({ isMobile }: { isMobile: boolean }) {
  const [saved, setSaved] = useState<Payouts | null>(null);
  const [draft, setDraft] = useState({ bank_code: '', account_number: '', account_name: '' });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [lookup, setLookup] = useState(''); // friendly line under the number: "couldn't find…" etc.
  const [confirming, setConfirming] = useState(false); // the "really unlink?" step
  const reqId = useRef(0);

  const show = (p: Payouts) => {
    setSaved(p);
    setDraft({ bank_code: p.bank_code, account_number: p.account_number, account_name: p.account_name });
    setOpen(false);
    setLookup('');
    setConfirming(false);
    setError('');
  };
  useEffect(() => {
    OrdersService.payouts()
      .then(show)
      .catch(() => {});
  }, []);

  // As soon as a bank and a 10-digit number are in, look the real name up from the bank and fill it in.
  // The person can still edit the name; changing the bank or number looks it up again.
  useEffect(() => {
    if (!open) return;
    const { bank_code, account_number } = draft;
    if (!bank_code || !/^\d{10}$/.test(account_number)) {
      setChecking(false);
      setLookup('');
      return;
    }
    const mine = ++reqId.current;
    setChecking(true);
    setLookup('');
    const t = setTimeout(async () => {
      try {
        const { account_name } = await OrdersService.resolveAccount(bank_code, account_number);
        if (mine !== reqId.current) return; // a newer edit won
        if (account_name) setDraft((d) => ({ ...d, account_name }));
      } catch (e) {
        if (mine !== reqId.current) return;
        setLookup(apiError(e, "We couldn't check that account. You can still type the name and save."));
      } finally {
        if (mine === reqId.current) setChecking(false);
      }
    }, 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draft.bank_code, draft.account_number]);
  if (!saved?.available) return null;

  const send = async (on: boolean) => {
    setBusy(true);
    setError('');
    try {
      show(await OrdersService.savePayouts({ on, ...draft }));
    } catch (e) {
      setError(apiError(e, "Couldn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const unlink = async () => {
    setBusy(true);
    setError('');
    try {
      show(await OrdersService.unlinkPayouts());
    } catch (e) {
      setError(apiError(e, "Couldn't unlink. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const flip = (on: boolean) =>
    on ? (saved.account_number ? send(true) : setOpen(true)) : saved.on ? send(false) : setOpen(false);
  const bank = saved.banks.find((b) => b.code === saved.bank_code)?.name;
  const label = (id: string, text: string) => (
    <label htmlFor={id} style={{ fontSize: 12, color: MSG_MUTED, display: 'block', marginBottom: 4 }}>
      {text}
    </label>
  );

  return (
    <div style={{ border: '1px solid #EFE8EC', borderRadius: 10, padding: isMobile ? 10 : 12, marginTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Label>Online payments</Label>
        {saved.test && (
          <Pill fg="#8F5400" bg="#FFF4E5">
            Test mode
          </Pill>
        )}
        <span style={{ marginLeft: 'auto', display: 'flex' }}>
          <Toggle
            on={saved.on || open}
            onChange={saved.can_edit && !busy ? flip : undefined}
            label="Take online payments"
          />
        </span>
      </div>
      <Muted style={{ marginTop: 3 }}>
        Customers pay by card, bank transfer or USSD on their order, and it’s marked paid by itself. Uri keeps{' '}
        {saved.fee_percent}% of the items, at most ₦{(saved.fee_most / 100).toLocaleString('en-NG')} a sale, given back
        on refunds.{saved.test && ' No real money moves while this is in test mode.'}
      </Muted>
      {saved.on && !open && (
        <div
          style={{
            marginTop: 8,
            border: '1px solid #EFE8EC',
            borderRadius: 10,
            padding: isMobile ? 10 : 12,
            background: '#FCFAFB',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Pill
              fg={saved.linked ? '#1B7A3D' : '#8F5400'}
              bg={saved.linked ? '#E7F7EE' : '#FFF4E5'}
            >
              {saved.linked ? 'Linked' : 'Linking…'}
            </Pill>
            {saved.can_edit && !confirming && (
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                <Btn kind="ghost" style={{ height: 28, padding: '0 10px' }} onClick={() => setOpen(true)}>
                  Change
                </Btn>
                <Btn
                  kind="ghost"
                  style={{ height: 28, padding: '0 10px', color: '#C62828' }}
                  disabled={busy}
                  onClick={() => setConfirming(true)}
                >
                  Unlink
                </Btn>
              </span>
            )}
          </div>
          <div style={{ marginTop: 10, fontSize: 15, fontWeight: 600 }}>{saved.account_name}</div>
          <div style={{ marginTop: 2, fontSize: 12.5, color: MSG_MUTED }}>
            {bank}
            {bank && saved.account_number ? ' · ' : ''}
            {saved.account_number}
          </div>
          {saved.problem && (
            <Muted style={{ marginTop: 8 }}>{saved.problem} Test payments still work.</Muted>
          )}
          {confirming && (
            <div
              style={{
                marginTop: 10,
                paddingTop: 10,
                borderTop: '1px solid #EFE8EC',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <span style={{ fontSize: 12.5, color: MSG_MUTED }}>
                Remove this account? Online payments turn off until you link another.
              </span>
              <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                <Btn
                  kind="ghost"
                  style={{ height: 28, padding: '0 10px', color: '#C62828' }}
                  disabled={busy}
                  onClick={unlink}
                >
                  {busy ? 'Removing…' : 'Yes, unlink'}
                </Btn>
                <Btn
                  kind="outline"
                  style={{ height: 28, padding: '0 10px' }}
                  disabled={busy}
                  onClick={() => setConfirming(false)}
                >
                  Keep
                </Btn>
              </span>
            </div>
          )}
        </div>
      )}
      {open && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: 10, marginTop: 8 }}>
            <div>
              <div style={{ fontSize: 12, color: MSG_MUTED, marginBottom: 4 }}>Your bank</div>
              <Select
                value={draft.bank_code}
                onChange={(v) => setDraft({ ...draft, bank_code: v })}
                options={[
                  { value: '', label: 'Choose your bank' },
                  ...saved.banks.map((b) => ({ value: b.code, label: b.name })),
                ]}
              />
            </div>
            <div>
              {label('po-number', 'Account number')}
              <Field
                id="po-number"
                value={draft.account_number}
                onChange={(v) => setDraft({ ...draft, account_number: v.replace(/\D/g, '').slice(0, 10) })}
                placeholder="10 digits"
              />
              {checking && <Muted style={{ marginTop: 4 }}>Checking account…</Muted>}
              {!checking && lookup && (
                <div style={{ color: '#C62828', fontSize: 12, marginTop: 4 }}>{lookup}</div>
              )}
            </div>
            <div>
              {label('po-name', 'Name on the account')}
              <Field
                id="po-name"
                value={draft.account_name}
                onChange={(v) => setDraft({ ...draft, account_name: v })}
                placeholder="Fills in from the number"
              />
              <Muted style={{ marginTop: 4 }}>We fill this in from the bank. Edit it if it’s not right.</Muted>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <Btn onClick={() => send(true)} disabled={busy}>
              {busy ? 'Saving…' : saved.on ? 'Save account' : 'Turn on'}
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

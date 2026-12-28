'use client';

import { useEffect, useState } from 'react';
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

  const show = (p: Payouts) => {
    setSaved(p);
    setDraft({ bank_code: p.bank_code, account_number: p.account_number, account_name: p.account_name });
    setOpen(false);
  };
  useEffect(() => {
    OrdersService.payouts()
      .then(show)
      .catch(() => {});
  }, []);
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8, fontSize: 12.5 }}>
          <span>
            Paid to <b>{saved.account_name}</b>, {bank}, {saved.account_number}
          </span>
          {saved.can_edit && (
            <Btn kind="ghost" style={{ height: 26, padding: '0 6px' }} onClick={() => setOpen(true)}>
              Change
            </Btn>
          )}
          {saved.problem && <Muted>{saved.problem} Test payments still work.</Muted>}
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
                onChange={(v) => setDraft({ ...draft, account_number: v })}
                placeholder="10 digits"
              />
            </div>
            <div>
              {label('po-name', 'Name on the account')}
              <Field
                id="po-name"
                value={draft.account_name}
                onChange={(v) => setDraft({ ...draft, account_name: v })}
                placeholder="As the bank has it"
              />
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

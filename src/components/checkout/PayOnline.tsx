import { useEffect, useState } from 'react';
import { OnlineMethod, OnlinePay } from '@/src/api/CheckoutService';
import { CopyRow, money, utc } from './shared';
import s from './checkout.module.css';

const LABEL: Record<OnlineMethod, [string, string]> = {
  transfer: ['Bank transfer', 'Get an account number for this order'],
  card: ['Card', 'Visa, Mastercard or Verve'],
  ussd: ['USSD', 'Dial a code, no internet banking needed'],
};
const ORDER: OnlineMethod[] = ['transfer', 'card', 'ussd'];

function Left({ until }: { until: string }) {
  const end = utc(until).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.floor((end - now) / 1000));
  return left ? (
    <>
      Use it within{' '}
      <b>
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
      </b>
      .
    </>
  ) : (
    <b>This account number has run out. Don’t send money to it.</b>
  );
}

/** Pay by card, transfer or USSD. The page turns to “Payment received” by itself once the bank confirms it. */
export function PayOnline({
  pay,
  currency,
  busy,
  onPay,
  onTestTransfer,
}: {
  pay: OnlinePay;
  currency: string;
  busy: boolean;
  onPay: (method: OnlineMethod) => void;
  onTestTransfer: () => void;
}) {
  const a = pay.account;
  const methods = ORDER.filter((m) => pay.methods.includes(m) && !(a && m === 'transfer'));
  return (
    <>
      {pay.test && <p className={`${s.note} ${s.warn}`}>Test payments. Don’t send real money.</p>}
      {pay.last === 'failed' && !a && (
        <p className={`${s.note} ${s.error}`} role="alert">
          That payment didn’t go through. Try again or pay another way.
        </p>
      )}
      {pay.last === 'returned' && !a && (
        <p className={`${s.note} ${s.error}`} role="alert">
          That transfer was late or not the exact amount, so the bank is sending it back. Get a new account number to
          try again.
        </p>
      )}
      {a && (
        <div className={s.box}>
          <b>Transfer exactly {money(a.amount, currency)}</b>
          <CopyRow label="account number" value={a.account_number} />
          <small>{[a.bank_name, a.account_name].filter(Boolean).join('\n')}</small>
          <small style={{ marginTop: 6 }}>
            <Left until={a.expires_at} /> It works once, for this order only.
          </small>
          <small role="status" style={{ marginTop: 6 }}>
            Waiting for your transfer. This page updates by itself.
          </small>
          {pay.test && (
            <button type="button" className={s.second} disabled={busy} onClick={onTestTransfer}>
              Pretend I sent it (test)
            </button>
          )}
        </div>
      )}
      {a && methods.length > 0 && <p className={s.mute}>Or pay another way:</p>}
      <div className={s.ways}>
        {methods.map((m) => (
          <button key={m} type="button" className={s.option} disabled={busy} onClick={() => onPay(m)}>
            <span>
              <b>{LABEL[m][0]}</b>
              <small>{LABEL[m][1]}</small>
            </span>
            <i aria-hidden="true">›</i>
          </button>
        ))}
      </div>
    </>
  );
}

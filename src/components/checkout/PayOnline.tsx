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
// Card acquiring isn't live on the account yet, so card is shown but not pickable. Flip to false the
// moment Paystack enables card, and it becomes a normal option again — no other change needed.
const CARD_SOON = true;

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

/** Test mode only. Squad's own page gives out its account number in the browser, so the tester copies it there and
 * pastes it here, and Squad's test bank pays it. Nothing like this shows when real money is involved. */
function TestPage({ busy, onSend }: { busy: boolean; onSend: (number: string) => Promise<boolean> }) {
  const [typed, setTyped] = useState('');
  const digits = typed.replace(/\D/g, '');
  return (
    <form
      className={s.box}
      onSubmit={async (e) => {
        e.preventDefault();
        if (digits.length === 10 && (await onSend(digits))) setTyped('');
      }}
    >
      <b>Paying by transfer on Squad’s page? (test)</b>
      <small>
        Copy the account number Squad shows you, come back here and paste it. We’ll send the test money to it.
      </small>
      <div className={s.code}>
        <input
          aria-label="Account number from Squad's page"
          placeholder="10-digit account number"
          inputMode="numeric"
          autoComplete="off"
          maxLength={16}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
        />
        <button type="submit" className={s.copy} disabled={busy || digits.length !== 10} style={{ minHeight: 44 }}>
          Send test transfer
        </button>
      </div>
    </form>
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
  onTestTransfer: (accountNumber?: string) => Promise<boolean>;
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
            <button type="button" className={s.second} disabled={busy} onClick={() => onTestTransfer()}>
              Pretend I sent it (test)
            </button>
          )}
        </div>
      )}
      {pay.test && pay.test_page && !a && <TestPage busy={busy} onSend={onTestTransfer} />}
      {a && methods.length > 0 && <p className={s.mute}>Or pay another way:</p>}
      <div className={s.ways}>
        {methods.map((m) => {
          const soon = m === 'card' && CARD_SOON;
          return (
            <button
              key={m}
              type="button"
              className={`${s.option} ${soon ? s.optionSoon : ''}`}
              disabled={busy || soon}
              aria-disabled={soon || undefined}
              onClick={() => !soon && onPay(m)}
            >
              <span>
                <b>{LABEL[m][0]}</b>
                <small>{LABEL[m][1]}</small>
              </span>
              {soon ? <em className={s.soonTag}>Coming soon</em> : <i aria-hidden="true">›</i>}
            </button>
          );
        })}
      </div>
    </>
  );
}

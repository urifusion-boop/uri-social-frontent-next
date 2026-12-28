'use client';

import { useCallback, useEffect, useState } from 'react';
import { OrdersService, type FeeLine, type UriFees as Fees } from '@/src/api/OrdersService';
import { MSG_MUTED, MSG_PINK } from './MessagingHeader';
import { money, when } from './catalogUi';
import { Btn, Label, Muted, Pill, apiError } from './ui';

const cash = (kobo: number) => money(Math.abs(kobo) / 100, 'NGN');

const what = (l: FeeLine) => {
  if (l.kind === 'payment') return 'You paid';
  const kept = l.taken ? `, ${cash(l.taken)} already taken` : '';
  return `${l.order_number}, ${cash(l.sale)} sale${kept}`;
};

/** Uri's 2%: what is owed, how to pay it, and every sale it came from. Only an owner or manager sees it. */
export default function UriFees({ isMobile }: { isMobile: boolean }) {
  const [fees, setFees] = useState<Fees | null>(null);
  const [older, setOlder] = useState<FeeLine[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    OrdersService.fees()
      .then((f) => {
        setFees(f);
        setOlder([]);
        setNext(f.next);
      })
      .catch(() => {});
  }, []);
  useEffect(() => {
    load();
    // Back from the payment page in the other tab.
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);
  if (!fees?.available) return null;

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(apiError(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  };
  const pay = () => {
    // Opened before asking, so the browser doesn't block it.
    const tab = window.open('', '_blank');
    run(async () => {
      try {
        const url = await OrdersService.payFees();
        if (tab) tab.location.href = url;
        else window.location.href = url;
      } catch (e) {
        tab?.close();
        throw e;
      }
    });
  };
  const more = () =>
    run(async () => {
      const page = await OrdersService.fees(next!);
      setOlder((o) => [...o, ...page.lines]);
      setNext(page.next);
    });
  const lines = [...fees.lines, ...older];
  const owed = fees.balance > 0;

  return (
    <div style={{ border: '1px solid #EFE8EC', borderRadius: 10, padding: isMobile ? 10 : 12, marginTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Label>Uri fees</Label>
        {fees.test && (
          <Pill fg="#8F5400" bg="#FFF4E5">
            Test mode
          </Pill>
        )}
        <b style={{ marginLeft: 'auto', fontSize: 15 }}>
          {fees.balance < 0 ? `${cash(fees.balance)} in credit` : `${cash(fees.balance)} owed`}
        </b>
        {fees.can_pay && (
          <Btn disabled={busy} onClick={pay}>
            Pay now
          </Btn>
        )}
      </div>
      {fees.paused && fees.direct ? (
        <div
          role="status"
          style={{
            background: '#FFF4E5',
            color: '#6F4100',
            borderRadius: 8,
            padding: 10,
            fontSize: 12.5,
            marginTop: 8,
          }}
        >
          Customers don’t see your own bank details until this is paid.
        </div>
      ) : (
        <Muted style={{ marginTop: 3 }}>
          2% of the items on each sale from your chats or order page, at most ₦2,000. Given back on refunds.
          {fees.direct &&
            (owed && fees.pause_at
              ? ` Pay before ${when(fees.pause_at)}, or before it reaches ${cash(fees.limit)}, to keep showing customers your own bank details.`
              : ` If you owe ${cash(fees.limit)}, or a fee is ${fees.days} days old, customers stop seeing your own bank details until it’s paid.`)}
        </Muted>
      )}
      {lines.length > 0 && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          style={{
            background: 'none',
            border: 0,
            padding: 0,
            marginTop: 8,
            color: MSG_PINK,
            fontSize: 12.5,
            cursor: 'pointer',
          }}
        >
          {open ? 'Hide the statement' : 'See the statement'}
        </button>
      )}
      {open && (
        <div style={{ marginTop: 4 }}>
          {lines.map((l) => (
            <div
              key={l.id}
              style={{ display: 'flex', gap: 10, padding: '6px 0', borderTop: '1px solid #F7F2F5', fontSize: 12.5 }}
            >
              <span style={{ flex: 1, minWidth: 0 }}>
                {what(l)}
                <span style={{ color: MSG_MUTED }}> · {when(l.at)}</span>
              </span>
              <b style={{ color: l.amount < 0 ? '#1B6B3A' : undefined }}>
                {l.amount < 0 ? '−' : ''}
                {cash(l.amount)}
              </b>
            </div>
          ))}
          {next && (
            <Btn kind="ghost" disabled={busy} style={{ height: 26, padding: '0 6px' }} onClick={more}>
              Show older
            </Btn>
          )}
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

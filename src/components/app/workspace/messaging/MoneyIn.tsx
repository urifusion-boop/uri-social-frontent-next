'use client';

import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { OrdersService, type MoneyIn as Month, type MoneyInRow } from '@/src/api/OrdersService';
import { MSG_MUTED } from './MessagingHeader';
import { Select, money } from './catalogUi';
import { Btn, Label, Muted, apiError } from './ui';

const SHOWN = 50;

const monthName = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 15)).toLocaleString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};
const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' }) : '';
const cell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The statement as a spreadsheet file, made here from what the page already has. */
function download(m: Month) {
  const n = (kobo: number) => (kobo / 100).toFixed(2);
  const head = [
    'Order',
    'Date',
    'Customer',
    'Paid by',
    'Customer paid',
    'Refunded',
    'Payment fee',
    'Uri fee',
    'You get',
    'Currency',
  ];
  const lines = m.rows.map((r) =>
    [
      r.order_number,
      r.at ? new Date(r.at).toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }) : '',
      r.customer,
      r.how.join(' + '),
      n(r.paid),
      n(r.refunded),
      r.fee_unknown ? 'not known yet' : n(r.payment_fee),
      n(r.uri_fee),
      n(r.you_get),
      r.currency,
    ].map(cell)
  );
  const t = m.total;
  lines.push([
    'Total',
    '',
    '',
    '',
    n(t.paid),
    n(t.refunded),
    n(t.payment_fees),
    n(t.uri_fees),
    n(t.you_get),
    m.currency,
  ]);
  const blob = new Blob(['\ufeff' + [head, ...lines].map((l) => l.join(',')).join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `money-in-${m.month}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const th: CSSProperties = {
  textAlign: 'right',
  fontWeight: 500,
  color: MSG_MUTED,
  padding: '6px 0 6px 10px',
  whiteSpace: 'nowrap',
};
const td: CSSProperties = {
  textAlign: 'right',
  padding: '7px 0 7px 10px',
  borderTop: '1px solid #F7F2F5',
  whiteSpace: 'nowrap',
};

/** What customers paid this month, what came off, and what the shop keeps. Owners and managers only. */
export default function MoneyIn({ isMobile }: { isMobile: boolean }) {
  const [data, setData] = useState<Month | null>(null);
  const [month, setMonth] = useState('');
  const [all, setAll] = useState(false);
  const [error, setError] = useState('');
  const [hidden, setHidden] = useState(false);

  const load = useCallback((m: string) => {
    setError('');
    OrdersService.moneyIn(m || undefined)
      .then((d) => {
        setData(d);
        setAll(false);
      })
      .catch((e) => {
        const status = (e as { response?: { status?: number } })?.response?.status;
        if (status === 403 || status === 404) setHidden(true);
        else setError(apiError(e, 'Couldn’t load money in.'));
      });
  }, []);
  useEffect(() => load(month), [load, month]);
  if (hidden) return null;
  if (!data) return error ? <Muted style={{ marginTop: 10, color: '#C62828' }}>{error}</Muted> : null;

  const c = (kobo: number, cur = data.currency) => money(kobo / 100, cur);
  const minus = (kobo: number, cur?: string) => (kobo ? `−${c(kobo, cur)}` : c(0, cur));
  const t = data.total;
  const rows = all ? data.rows : data.rows.slice(0, SHOWN);
  const options = (data.months.includes(data.month) ? data.months : [data.month, ...data.months]).map((m) => ({
    value: m,
    label: monthName(m),
  }));
  const fee = (r: MoneyInRow) => (r.fee_unknown ? 'Not known yet' : minus(r.payment_fee, r.currency));
  const tiles: [string, string, string?][] = [
    ['Sales', c(t.paid - t.refunded), t.refunded ? `${c(t.refunded)} refunded` : undefined],
    ['Fees', c(t.payment_fees + t.uri_fees)],
    ['You got', c(t.you_get)],
  ];

  return (
    <div style={{ border: '1px solid #EFE8EC', borderRadius: 10, padding: isMobile ? 10 : 12, marginTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Label>Money in</Label>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
          <Select
            value={data.month}
            onChange={setMonth}
            options={options}
            style={{ height: 30, width: 'auto', fontSize: 12.5 }}
          />
          {data.rows.length > 0 && (
            <Btn kind="outline" style={{ height: 30 }} onClick={() => download(data)}>
              Download statement
            </Btn>
          )}
        </div>
      </div>
      <Muted style={{ marginTop: 3 }}>What customers paid, what came off, and what reached you.</Muted>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 10 }}>
        {tiles.map(([label, value, sub]) => (
          <div
            key={label}
            style={{ background: '#FBF7F9', borderRadius: 8, padding: isMobile ? '8px 9px' : '9px 11px', minWidth: 0 }}
          >
            <div style={{ fontSize: 11.5, color: MSG_MUTED }}>{label}</div>
            <b style={{ fontSize: isMobile ? 14 : 16, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {value}
            </b>
            {sub && <div style={{ fontSize: 11, color: MSG_MUTED }}>{sub}</div>}
          </div>
        ))}
      </div>

      {data.rows.length === 0 ? (
        <Muted style={{ marginTop: 10 }}>No money came in during {monthName(data.month)}.</Muted>
      ) : isMobile ? (
        <div style={{ marginTop: 8 }}>
          {rows.map((r) => (
            <div key={r.order_id} style={{ padding: '7px 0', borderTop: '1px solid #F7F2F5', fontSize: 12.5 }}>
              <div style={{ display: 'flex', gap: 8 }}>
                <b style={{ flex: 1 }}>{r.order_number}</b>
                <b>{c(r.you_get, r.currency)}</b>
              </div>
              <div style={{ color: MSG_MUTED, fontSize: 11.5 }}>
                Paid {c(r.paid, r.currency)}
                {r.refunded > 0 && `, refunded ${c(r.refunded, r.currency)}`} · payment fee {fee(r)} · Uri fee{' '}
                {minus(r.uri_fee, r.currency)}
              </div>
              <div style={{ color: MSG_MUTED, fontSize: 11.5 }}>
                {[r.how.join(' + '), day(r.at)].filter(Boolean).join(' · ')}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, marginTop: 8 }}>
          <thead>
            <tr>
              <th style={{ ...th, textAlign: 'left', paddingLeft: 0 }}>Order</th>
              <th style={th}>Customer paid</th>
              <th style={th}>Payment fee</th>
              <th style={th}>Uri fee</th>
              <th style={th}>You get</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.order_id}>
                <td style={{ ...td, textAlign: 'left', paddingLeft: 0, whiteSpace: 'normal' }}>
                  <b>{r.order_number}</b>
                  <div style={{ color: MSG_MUTED, fontSize: 11.5 }}>
                    {[r.how.join(' + '), day(r.at)].filter(Boolean).join(' · ')}
                  </div>
                </td>
                <td style={td}>
                  {c(r.paid, r.currency)}
                  {r.refunded > 0 && (
                    <div style={{ color: MSG_MUTED, fontSize: 11.5 }}>{minus(r.refunded, r.currency)} refunded</div>
                  )}
                </td>
                <td style={{ ...td, color: r.fee_unknown ? MSG_MUTED : undefined }}>{fee(r)}</td>
                <td style={td}>{minus(r.uri_fee, r.currency)}</td>
                <td style={td}>
                  <b>{c(r.you_get, r.currency)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!all && data.rows.length > SHOWN && (
        <Btn kind="ghost" style={{ height: 26, padding: '0 6px' }} onClick={() => setAll(true)}>
          Show all {data.rows.length}
        </Btn>
      )}
      {data.more && <Muted style={{ marginTop: 6 }}>Showing the latest {data.rows.length} orders of this month.</Muted>}

      {(data.fees_owed !== null || data.fee_unknown) && (
        <div
          style={{
            background: '#F4F7FB',
            color: '#2A3442',
            borderRadius: 8,
            padding: 10,
            fontSize: 12.5,
            marginTop: 10,
          }}
        >
          {data.fees_owed !== null &&
            `Uri’s fee isn’t taken from your payments yet. It goes on your Uri fees balance, ${c(Math.max(0, data.fees_owed), 'NGN')} owed right now.`}
          {data.fee_unknown &&
            `${data.fees_owed !== null ? ' ' : ''}Squad hasn’t told us its fee on some payments yet, so what you got may be a little lower.`}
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

'use client';

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { DeliveryService, type DeliveryBalance } from '@/src/api/DeliveryService';
import { OrdersService, type MoneyIn as Month, type UriFees as Fees } from '@/src/api/OrdersService';
import { MSG_MUTED } from './MessagingHeader';
import { money } from './catalogUi';
import { Label, Muted, Pane, Title } from './ui';
import MoneyIn from './MoneyIn';
import Riders from './Riders';
import UriFees from './UriFees';

const naira = (kobo: number, currency = 'NGN') => money(kobo / 100, currency);
const day = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString('en-GB', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Africa/Lagos',
      })
    : '';

/** One line in "Money in and out": money that came to the shop (+) or left it (−). */
interface Move {
  key: string;
  at: string;
  what: string;
  detail: string;
  amount: number;
  currency: string;
}

const DELIVERY_WORDS = {
  topup: 'Delivery balance topped up',
  charge: 'Rider booked',
  refund: 'Rider cost returned',
  adjustment: 'Delivery balance adjusted',
} as const;

function moves(month: Month | null, delivery: DeliveryBalance | null): Move[] {
  const out: Move[] = [];
  for (const r of month?.rows ?? []) {
    if (!r.at) continue;
    if (r.paid)
      out.push({
        key: `p-${r.order_id}`,
        at: r.at,
        what: `Customer paid for ${r.order_number}`,
        detail: [r.customer, r.how.join(' + ')].filter(Boolean).join(' · '),
        amount: r.paid,
        currency: r.currency,
      });
    if (r.refunded)
      out.push({
        key: `r-${r.order_id}`,
        at: r.at,
        what: `Refund to the customer for ${r.order_number}`,
        detail: r.customer,
        amount: -r.refunded,
        currency: r.currency,
      });
  }
  for (const [i, h] of (delivery?.history ?? []).entries()) {
    const failed = h.booking === 'failed';
    out.push({
      key: `d-${i}-${h.created_at}`,
      at: h.created_at,
      what: failed ? 'Rider booking didn’t go through' : DELIVERY_WORDS[h.kind],
      detail: `Delivery balance after: ${naira(h.balance_after, delivery?.currency)}`,
      amount: h.kind === 'charge' ? -Math.abs(h.amount) : Math.abs(h.amount),
      currency: delivery?.currency ?? 'NGN',
    });
  }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

function Card({
  title,
  value,
  note,
  tone,
  children,
}: {
  title: string;
  value: string;
  note?: ReactNode;
  tone?: string;
  children?: ReactNode;
}) {
  return (
    <div style={{ border: '1px solid #EFE8EC', borderRadius: 12, padding: 14, background: '#fff', minWidth: 0 }}>
      <div style={{ fontSize: 12, color: MSG_MUTED, fontWeight: 600 }}>{title}</div>
      <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4, color: tone ?? '#1a1a1a' }}>{value}</div>
      {note && <div style={{ fontSize: 12, color: MSG_MUTED, marginTop: 4, lineHeight: 1.45 }}>{note}</div>}
      {children}
    </div>
  );
}

const SHOWN = 12;

/** The shop's money in one place: sales coming in, refunds and riders going out, the delivery balance and
 *  Uri fees. The full statements below are the same ones Settings › Business details shows. */
export default function WalletPage({ isMobile }: { isMobile?: boolean }) {
  const [month, setMonth] = useState<Month | null>(null);
  const [delivery, setDelivery] = useState<DeliveryBalance | null>(null);
  const [fees, setFees] = useState<Fees | null>(null);
  const [all, setAll] = useState(false);

  const load = useCallback(() => {
    OrdersService.moneyIn()
      .then(setMonth)
      .catch(() => undefined);
    DeliveryService.balance()
      .then(setDelivery)
      .catch(() => undefined);
    OrdersService.fees()
      .then(setFees)
      .catch(() => undefined);
  }, []);
  useEffect(load, [load]);

  const list = moves(month, delivery);
  const shown = all ? list : list.slice(0, SHOWN);
  const cur = month?.currency ?? 'NGN';
  const t = month?.total;
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const linkBtn: CSSProperties = {
    border: 'none',
    background: 'none',
    padding: 0,
    marginTop: 8,
    color: '#C2185B',
    fontWeight: 700,
    fontSize: 12.5,
    cursor: 'pointer',
  };

  return (
    <Pane style={{ padding: isMobile ? 12 : 20, gap: 16, flexDirection: 'column', overflowY: 'auto' }}>
      <Title sub="Money from your sales, what went back to customers, your delivery balance and Uri fees, all in one place.">
        Wallet
      </Title>

      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
        <Card
          title="Sales this month"
          value={t ? naira(t.paid - t.refunded, cur) : '—'}
          note={
            t ? (
              <>
                You keep <b>{naira(t.you_get, cur)}</b> after fees.
                {t.refunded ? ` ${naira(t.refunded, cur)} was refunded.` : ''}
              </>
            ) : (
              'Paid orders show here.'
            )
          }
        >
          <button type="button" style={linkBtn} onClick={() => jump('wallet-sales')}>
            See every sale
          </button>
        </Card>
        <Card
          title="Delivery balance"
          value={delivery ? naira(delivery.balance, delivery.currency) : '—'}
          tone={delivery && delivery.balance < 600000 ? '#B26A00' : undefined}
          note={
            delivery && delivery.balance < 600000
              ? 'Getting low: one rider in Lagos is usually ₦3,000 to ₦6,000.'
              : 'Pays for Chowdeck riders you book from an order.'
          }
        >
          <button type="button" style={linkBtn} onClick={() => jump('wallet-delivery')}>
            Top up or see history
          </button>
        </Card>
        <Card
          title="Uri fees"
          value={fees?.available ? naira(fees.balance, cur) : '—'}
          note={
            fees?.available
              ? fees.balance > 0
                ? 'Owed to Uri for sales paid to you directly.'
                : 'Nothing owed right now.'
              : 'Taken from online payments automatically.'
          }
        >
          <button type="button" style={linkBtn} onClick={() => jump('wallet-fees')}>
            See fees
          </button>
        </Card>
      </div>

      <div style={{ border: '1px solid #EFE8EC', borderRadius: 12, padding: 14, background: '#fff' }}>
        <Label>Money in and out</Label>
        <Muted style={{ marginTop: 2 }}>
          Newest first. Green came to you, red left your shop or your delivery balance.
        </Muted>
        {list.length === 0 ? (
          <Muted style={{ marginTop: 10 }}>Nothing yet. Payments, refunds and riders show here as they happen.</Muted>
        ) : (
          <div style={{ marginTop: 8 }}>
            {shown.map((m) => (
              <div
                key={m.key}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 0',
                  borderTop: '1px solid #F5EFF2',
                  fontSize: 12.5,
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 99,
                    flexShrink: 0,
                    display: 'grid',
                    placeItems: 'center',
                    fontWeight: 800,
                    background: m.amount >= 0 ? '#E8F5E9' : '#FDECEA',
                    color: m.amount >= 0 ? '#2E7D32' : '#C62828',
                  }}
                >
                  {m.amount >= 0 ? '+' : '−'}
                </span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ fontWeight: 600, color: '#1a1a1a' }}>{m.what}</span>
                  <span style={{ display: 'block', color: MSG_MUTED, fontSize: 11.5 }}>
                    {[day(m.at), m.detail].filter(Boolean).join(' · ')}
                  </span>
                </span>
                <b style={{ color: m.amount >= 0 ? '#2E7D32' : '#C62828', whiteSpace: 'nowrap' }}>
                  {m.amount >= 0 ? '+' : '−'}
                  {naira(Math.abs(m.amount), m.currency)}
                </b>
              </div>
            ))}
            {list.length > SHOWN && (
              <button type="button" style={linkBtn} onClick={() => setAll(!all)}>
                {all ? 'Show less' : `Show all ${list.length}`}
              </button>
            )}
          </div>
        )}
      </div>

      <div id="wallet-delivery">
        <Riders isMobile={!!isMobile} />
      </div>
      <div id="wallet-sales">
        <MoneyIn isMobile={!!isMobile} />
      </div>
      <div id="wallet-fees">
        <UriFees isMobile={!!isMobile} />
      </div>
    </Pane>
  );
}

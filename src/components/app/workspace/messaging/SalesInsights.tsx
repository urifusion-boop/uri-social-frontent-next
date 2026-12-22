'use client';

import { useEffect, useState } from 'react';
import { OrdersService, type SalesInsights as Data } from '@/src/api/OrdersService';
import { MSG_MUTED } from './MessagingHeader';
import { money } from './catalogUi';
import { PlatformIcon } from './platform';
import { Bar, Box, Muted } from './ui';

const STEPS: Record<Data['steps'][number]['key'], string> = {
  asked: 'Asked about an item',
  bag: 'Added to bag',
  opened: 'Opened checkout',
  paid: 'Paid',
  delivered: 'Delivered',
};
const WHY: [keyof Data['why'], string][] = [
  ['left', 'Left before paying'],
  ['failed', 'Payment didn’t go through'],
  ['cancelled', 'Cancelled'],
  ['paused', 'Checkout was paused'],
  ['waiting', 'Still deciding'],
];
const APP: Record<string, string> = {
  whatsapp: 'WhatsApp',
  instagram: 'Instagram',
  facebook: 'Messenger',
  tiktok: 'TikTok',
  other: 'Other',
};

/** ₦5.6m, ₦840k, ₦9,500: short enough for a tile. */
function short(kobo: number, currency: string) {
  const n = kobo / 100;
  const sign = n < 0 ? '−' : '';
  const a = Math.abs(n);
  const sym = money(0, currency).replace(/0$/, '');
  if (a >= 1e6) return `${sign}${sym}${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '')}m`;
  if (a >= 1e5) return `${sign}${sym}${Math.round(a / 1e3)}k`;
  return `${sign}${money(a, currency)}`;
}

const head = { fontSize: 12.5, fontWeight: 600 } as const;
const row = { display: 'flex', justifyContent: 'space-between', fontSize: 12.5 } as const;

/** Sales from chats: totals, each step from asking to delivery, the apps buyers came from, and why the rest didn't pay.
 *  Owners and managers only; nobody else sees the section. */
export default function SalesInsights({ isMobile, days }: { isMobile: boolean; days: 7 | 30 | 90 }) {
  const [data, setData] = useState<Data | null>(null);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    OrdersService.salesInsights(days)
      .then((d) => live && (setData(d), setError('')))
      .catch((e) => {
        if (!live) return;
        const status = (e as { response?: { status?: number } })?.response?.status;
        if (status === 403 || status === 404) setHidden(true);
        else setError('Couldn’t load sales.');
      });
    return () => {
      live = false;
    };
  }, [days]);

  if (hidden) return null;
  if (!data) return error ? <Muted style={{ marginTop: 18 }}>{error}</Muted> : null;

  const t = data.total;
  const tiles = [
    ['Paid orders', String(t.paid_orders)],
    ['Sales', short(t.sales, data.currency)],
    ['You got, after fees', short(t.you_got, data.currency)],
    ['Refunded', String(t.refunded_orders)],
  ];
  const top = Math.max(1, data.steps[0]?.count ?? 0);
  const reasons = WHY.filter(([k]) => data.why[k] > 0);
  const nothing = data.steps.every((s) => s.count === 0);

  return (
    <div style={{ marginTop: 22 }}>
      <div style={{ fontSize: 15, fontWeight: 700 }}>Sales from chats, last {data.days} days</div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
          gap: 12,
          marginTop: 10,
        }}
      >
        {tiles.map(([label, value]) => (
          <Box key={label} style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: 11, color: MSG_MUTED }}>{label}</div>
            <div style={{ fontSize: 21, fontWeight: 700, marginTop: 3 }}>{value}</div>
          </Box>
        ))}
      </div>
      {nothing ? (
        <Muted style={{ marginTop: 12 }}>
          Nobody has started a bag in a chat in the last {data.days} days. This fills in as customers buy.
        </Muted>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1.3fr 1fr', gap: 12, marginTop: 12 }}>
          <Box style={{ padding: '14px 16px' }}>
            <span style={head}>From question to delivery</span>
            {data.steps.map((s) => (
              <div key={s.key} style={{ marginTop: 11 }}>
                <div style={row}>
                  <span>{STEPS[s.key]}</span>
                  <b>{s.count}</b>
                </div>
                <div style={{ marginTop: 5 }}>
                  <Bar percent={(s.count / top) * 100} />
                </div>
              </div>
            ))}
            {data.more && <Muted style={{ marginTop: 10 }}>Counted from the latest 5,000 bags.</Muted>}
          </Box>
          <Box style={{ padding: '14px 16px' }}>
            <span style={head}>Where buyers came from</span>
            {data.channels.map((c) => (
              <div key={c.channel} style={{ display: 'flex', gap: 10, marginTop: 11, alignItems: 'center' }}>
                {c.channel !== 'other' && <PlatformIcon platform={c.channel} size={20} radius="6px" />}
                <div style={{ ...row, flex: 1 }}>
                  <span>{APP[c.channel] ?? c.channel}</span>
                  <b>
                    {c.orders} order{c.orders === 1 ? '' : 's'}
                  </b>
                </div>
              </div>
            ))}
            {data.channels.length === 0 && <Muted style={{ marginTop: 10 }}>No paid orders yet.</Muted>}
            <div style={{ ...head, marginTop: 18 }}>Why people didn’t pay</div>
            {reasons.map(([k, label]) => (
              <div key={k} style={{ ...row, marginTop: 9 }}>
                <span>{label}</span>
                <b>{data.why[k]}</b>
              </div>
            ))}
            {reasons.length === 0 && <Muted style={{ marginTop: 8 }}>Everyone who started a bag paid.</Muted>}
          </Box>
        </div>
      )}
    </div>
  );
}

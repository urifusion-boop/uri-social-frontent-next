'use client';

import { useCallback, useEffect, useState } from 'react';
import { Order, OrdersService } from '@/src/api/OrdersService';
import { OrderDetail, statusTone } from './OrdersPage';
import { Pill } from './ui';
import { TONE, money } from './catalogUi';

const label: React.CSSProperties = { fontSize: 12, color: '#8A8290', fontWeight: 600 };
const PAID = ['paid', 'partially_refunded'];

/** Who this customer is, and what they've bought in this chat: the top of the Details panel. */
export default function ChatCustomer({
  conversationId,
  name,
  phone,
  since,
}: {
  conversationId: string;
  name: string;
  phone: string;
  since: string | null;
}) {
  const [orders, setOrders] = useState<{ chat: string; list: Order[] }>({ chat: '', list: [] });
  const [openId, setOpenId] = useState('');
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    let live = true;
    OrdersService.list({ source_ref: conversationId, limit: 5 })
      .then((r) => live && setOrders({ chat: conversationId, list: r.orders }))
      .catch(() => {
        /* the panel works without it */
      });
    return () => {
      live = false;
    };
  }, [conversationId]);
  useEffect(load, [load]);
  useEffect(() => setCopied(false), [conversationId]);

  const list = orders.chat === conversationId ? orders.list : [];
  // money that stayed with the shop: cancelled orders are on their way back, so they don't count
  const spent = list
    .filter((o) => PAID.includes(o.payment_status) && o.status !== 'cancelled' && o.status !== 'expired')
    .reduce((sum, o) => sum + o.paid_amount - (o.refunded_amount ?? 0), 0);
  const shownPhone = phone ? `+${phone.replace(/^\+/, '')}` : '';

  return (
    <div>
      <div style={label}>Customer</div>
      <div style={{ fontSize: 13.5, fontWeight: 700, color: '#1a1a1a', marginTop: 6 }}>{name}</div>
      {shownPhone && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, fontSize: 12.5, color: '#3A3240' }}>
          <span>{shownPhone}</span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(shownPhone);
              setCopied(true);
            }}
            style={{
              border: 'none',
              background: 'none',
              padding: 0,
              color: '#C2185B',
              fontWeight: 600,
              fontSize: 12,
              cursor: 'pointer',
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
      {since && (
        <div style={{ fontSize: 11.5, color: '#8A8290', marginTop: 3 }}>
          First wrote {new Date(since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 14 }}>
        <span style={label}>Orders</span>
        {spent > 0 && list[0] && (
          <span style={{ fontSize: 11.5, color: '#3A3240' }}>Paid {money(spent / 100, list[0].currency)} in all</span>
        )}
      </div>
      {list.length === 0 ? (
        <div style={{ fontSize: 12, color: '#8A8290', marginTop: 6 }}>No orders from this chat yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
          {list.map((o) => {
            const tone = statusTone(o);
            const t = TONE[o.refund_due ? 'red' : tone.tone];
            return (
              <button
                key={o.id}
                type="button"
                onClick={() => setOpenId(o.id)}
                title="Open this order"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  width: '100%',
                  border: '1px solid #F1EBEE',
                  background: '#fff',
                  borderRadius: 8,
                  padding: '6px 8px',
                  cursor: 'pointer',
                  fontSize: 12,
                  textAlign: 'left',
                }}
              >
                <b style={{ whiteSpace: 'nowrap' }}>{o.order_number}</b>
                <span style={{ color: '#3A3240', whiteSpace: 'nowrap' }}>{money(o.total / 100, o.currency)}</span>
                <span style={{ marginLeft: 'auto' }}>
                  <Pill fg={t.fg} bg={t.bg}>
                    {o.refund_due ? 'Refund due' : tone.label}
                  </Pill>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {openId && <OrderDetail id={openId} onClose={() => setOpenId('')} onChanged={load} />}
    </div>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import { Order, OrdersService } from '@/src/api/OrdersService';
import { NewOrderModal, OrderDetail, customerLink } from './OrdersPage';
import { Btn } from './ui';
import { money } from './catalogUi';

const CLOSED = ['completed', 'cancelled', 'expired'];

const stage = (o: Order): string => {
  if (o.status === 'draft' || o.status === 'awaiting_customer') return 'Waiting for the customer to place it';
  if (o.payment_status === 'paid') return o.fulfilment_status === 'queued' ? 'Paid, ready to pack' : 'Paid';
  if (o.payment_claimed_at) return 'Customer says they’ve paid. Check your account';
  if (o.payment_status === 'partially_paid') return 'Partly paid';
  return 'Placed, waiting for payment';
};

/** The order this chat is about, above the messages: where it stands, its checkout link, and the full order in one tap. */
export default function ChatOrder({
  conversationId,
  customer,
  channel,
  refreshKey,
  canStart,
  onPutInReply,
}: {
  conversationId: string;
  customer: string;
  channel: string;
  /** changes when the chat does, so the strip follows what the customer just did */
  refreshKey: string;
  canStart: boolean;
  onPutInReply: (text: string) => void;
}) {
  const [found, setFound] = useState<{ chat: string; order: Order | null }>({ chat: '', order: null });
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    let live = true;
    OrdersService.list({ source_ref: conversationId, limit: 5 })
      .then((r) => {
        const order = r.orders.find((o) => !CLOSED.includes(o.status)) ?? null;
        if (live) setFound({ chat: conversationId, order });
      })
      .catch(() => {
        /* the chat works without it */
      });
    return () => {
      live = false;
    };
  }, [conversationId]);
  useEffect(load, [load, refreshKey]);
  useEffect(() => {
    setOpen(false);
    setCreating(false);
  }, [conversationId]);

  const order = found.chat === conversationId ? found.order : null;
  if (!order && !canStart) return null;
  const small = { height: 28, padding: '0 10px', fontSize: 12 };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '4px 10px',
        padding: '6px 20px',
        fontSize: 12.5,
        borderBottom: '1px solid #F1EBEE',
        background: '#fff',
      }}
    >
      {order ? (
        <>
          <b>{order.order_number}</b>
          <span>{money(order.total / 100, order.currency)}</span>
          <span style={{ color: '#6D6572', flex: 1, minWidth: 150 }}>{stage(order)}</span>
          <Btn kind="ghost" style={small} onClick={() => onPutInReply(customerLink(order))}>
            {order.status === 'draft' || order.status === 'awaiting_customer' ? 'Add checkout link' : 'Add order link'}
          </Btn>
          <Btn kind="outline" style={small} onClick={() => setOpen(true)}>
            Open order
          </Btn>
        </>
      ) : (
        <>
          <span style={{ color: '#6D6572', flex: 1 }}>No order in this chat yet</span>
          <Btn kind="outline" style={small} onClick={() => setCreating(true)}>
            Start an order
          </Btn>
        </>
      )}
      {open && order && <OrderDetail id={order.id} onClose={() => setOpen(false)} onChanged={load} />}
      {creating && (
        <NewOrderModal
          chat={{ id: conversationId, customer, channel }}
          onClose={() => setCreating(false)}
          onCreated={(o) => {
            setCreating(false);
            setFound({ chat: conversationId, order: o });
          }}
        />
      )}
    </div>
  );
}

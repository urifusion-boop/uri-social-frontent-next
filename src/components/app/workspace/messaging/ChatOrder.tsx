'use client';

import { useCallback, useEffect, useState } from 'react';
import { Order, OrdersService } from '@/src/api/OrdersService';
import { riderStage } from './RiderPanel';
import { NewOrderModal, OrderDetail, customerLink } from './OrdersPage';
import { Btn } from './ui';
import { money } from './catalogUi';

const CLOSED = ['completed', 'cancelled', 'expired'];

const stage = (o: Order): string => {
  if (o.status === 'draft' || o.status === 'awaiting_customer') return 'Not placed yet';
  if (o.cancel_request?.status === 'asked' && !CLOSED.includes(o.status)) return 'Wants to cancel';
  if (o.return_asked) return 'Wants to return something';
  const rider = riderStage(o);
  if (rider) return rider;
  const moving = {
    packed: o.way === 'pickup' ? 'Ready to pick up' : 'Packed',
    on_the_way: 'On the way',
    delivery_failed: 'Delivery failed',
    partially_fulfilled: 'Part delivered',
  }[o.fulfilment_status as string];
  if (moving) return moving;
  if (o.payment_status === 'paid') return o.fulfilment_status === 'queued' ? 'Paid, ready to pack' : 'Paid';
  if (o.payment_claimed_at) return 'Says they’ve paid';
  if (o.pay_on_delivery) return o.way === 'pickup' ? 'Pays at pickup' : 'Pays on delivery';
  if (o.payment_status === 'partially_paid') return 'Partly paid';
  return 'Awaiting payment';
};

/** A finished order, in a few words: how it ended, and whether money is still owed back. */
const ended = (o: Order): string =>
  `${{ completed: 'Completed', cancelled: 'Cancelled', expired: 'Ran out of time to pay' }[o.status as string] ?? o.status}${
    o.refund_due ? ', refund due' : ''
  }`;

/** The order this chat is about, above the messages: where it stands, its checkout link, and the full order in one tap. */
export default function ChatOrder({
  conversationId,
  customer,
  channel,
  refreshKey,
  canStart,
  onPutInReply,
  inline = false,
  onOpen,
  onOrder,
}: {
  conversationId: string;
  customer: string;
  channel: string;
  /** changes when the chat does, so the strip follows what the customer just did */
  refreshKey: string;
  canStart: boolean;
  onPutInReply: (text: string) => void;
  /** sits inside the chat's one-line bar: no padding or border of its own */
  inline?: boolean;
  /** open the order beside the chat instead of in a pop-up */
  onOpen?: (id: string) => void;
  /** tells the chat which order it is about, so its events can show in the thread */
  onOrder?: (id: string | null) => void;
}) {
  const [found, setFound] = useState<{ chat: string; order: Order | null; last?: Order | null }>({
    chat: '',
    order: null,
  });
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(() => {
    let live = true;
    OrdersService.list({ source_ref: conversationId, limit: 5 })
      .then((r) => {
        const order = r.orders.find((o) => o.return_asked || !CLOSED.includes(o.status)) ?? null;
        // nothing open: still show the latest order, so a cancelled one with money owed isn't lost
        const last = order ? null : (r.orders[0] ?? null);
        if (live) setFound({ chat: conversationId, order, last });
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
  const last = found.chat === conversationId ? (found.last ?? null) : null;
  const aboutId = (order || last)?.id ?? null;
  useEffect(() => {
    onOrder?.(aboutId);
  }, [aboutId, onOrder]);
  const openIt = () => {
    const id = (order || last)?.id;
    if (id && onOpen) onOpen(id);
    else setOpen(true);
  };
  if (!order && !last && !canStart) return null;
  const small = { height: 26, padding: '0 10px', fontSize: 12, flexShrink: 0 };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        whiteSpace: 'nowrap',
        fontSize: 12.5,
        ...(inline
          ? { flex: '1 1 auto', minWidth: 0 }
          : { padding: '5px 20px', borderBottom: '1px solid #F1EBEE', background: '#fff' }),
      }}
    >
      {order ? (
        <>
          <b>{order.order_number}</b>
          <span>{money(order.total / 100, order.currency)}</span>
          <span
            title={stage(order)}
            style={{ color: '#6D6572', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            {stage(order)}
          </span>
          <Btn kind="ghost" style={small} onClick={() => onPutInReply(customerLink(order))}>
            Add link
          </Btn>
          <Btn kind="outline" style={small} onClick={openIt}>
            Open
          </Btn>
        </>
      ) : last ? (
        <>
          <span style={{ color: '#6D6572' }}>Last order</span>
          <b>{last.order_number}</b>
          <span
            title={ended(last)}
            style={{
              flex: 1,
              minWidth: 0,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              color: last.refund_due ? '#C62828' : '#6D6572',
              fontWeight: last.refund_due ? 600 : 400,
            }}
          >
            {ended(last)}
          </span>
          <Btn kind="outline" style={small} onClick={openIt}>
            Open
          </Btn>
          {canStart && (
            <Btn kind="ghost" style={small} onClick={() => setCreating(true)}>
              Start an order
            </Btn>
          )}
        </>
      ) : (
        <>
          <span style={{ color: '#6D6572', flex: 1, minWidth: 0 }}>No order in this chat yet</span>
          <Btn kind="outline" style={small} onClick={() => setCreating(true)}>
            Start an order
          </Btn>
        </>
      )}
      {open && (order || last) && (
        <OrderDetail id={(order || last)!.id} onClose={() => setOpen(false)} onChanged={load} />
      )}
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

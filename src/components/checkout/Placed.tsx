import { useState } from 'react';
import { Checkout, PayMethod } from '@/src/api/CheckoutService';
import { Items, Row, Totals, money, when } from './shared';
import s from './checkout.module.css';

const ORDER_IN_CHAT = 'You can close this page and go back to your chat. This link keeps showing your order.';

const TITLE: Record<PayMethod['type'], string> = {
  bank: 'Bank transfer',
  link: 'Pay online',
  mobile: 'Mobile money',
  cash: 'Cash or POS',
  other: 'Other ways to pay',
};

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={s.number}>
      <b>{value}</b>
      <button
        type="button"
        className={s.copy}
        aria-label={`Copy ${label}`}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            /* some in-app browsers block copying; the number is there to select */
          }
        }}
      >
        <span aria-live="polite">{copied ? 'Copied' : 'Copy'}</span>
      </button>
    </div>
  );
}

function Method({ m }: { m: PayMethod }) {
  const title = m.type === 'other' && m.name ? m.name : m.type === 'mobile' && m.provider ? m.provider : TITLE[m.type];
  return (
    <div className={s.box}>
      <b>{title}</b>
      {m.type === 'bank' && (
        <>
          <CopyRow label="account number" value={m.account_number ?? ''} />
          <small>{[m.bank_name, m.account_name, m.extra].filter(Boolean).join('\n')}</small>
        </>
      )}
      {m.type === 'mobile' && (
        <>
          <CopyRow label="number" value={m.number ?? ''} />
          <small>{m.account_name}</small>
        </>
      )}
      {m.type === 'link' && (
        <small>
          <a className={s.link} href={m.url} target="_blank" rel="noopener noreferrer">
            {m.provider ? `Pay with ${m.provider}` : 'Open the payment page'}
          </a>
        </small>
      )}
      {(m.type === 'cash' || m.type === 'other') && <small>{[m.when, m.details].filter(Boolean).join('\n')}</small>}
    </div>
  );
}

export function Placed({
  order,
  token,
  busy,
  onAddDetails,
  onPaid,
}: {
  order: Checkout;
  token: string;
  busy: boolean;
  onAddDetails: () => void;
  onPaid: () => void;
}) {
  if (order.status === 'cancelled' || order.status === 'expired')
    return (
      <div className={s.centre}>
        <h1>
          {order.newer
            ? 'This order was replaced'
            : order.status === 'expired'
              ? 'This order ran out of time'
              : 'This order was cancelled'}
        </h1>
        <p>
          {order.newer
            ? 'Your latest order has its own page.'
            : order.paid_amount > order.refunded_amount
              ? `${order.shop.name} has your payment of ${money(order.paid_amount - order.refunded_amount, order.currency)} and will sort out the refund in the chat.`
              : 'Nothing was charged. If you still want it, just say so in the chat.'}
        </p>
        {order.newer && order.newer !== token && (
          <a className={s.cta} href={`/order/?t=${encodeURIComponent(order.newer)}`}>
            See your latest order
          </a>
        )}
      </div>
    );

  const paid = ['paid', 'refunded', 'partially_refunded'].includes(order.payment_status);
  const f = order.fulfilment_status;
  const started = ['processing', 'partially_fulfilled', 'fulfilled', 'delivery_failed'].includes(f);
  const pay = order.pay;
  const pickup = order.delivery_options.find((o) => o.method === 'pickup');
  const steps: [string, boolean][] = [
    ['Order placed', true],
    ['Payment confirmed', paid],
    ['Being prepared', started],
    [order.delivery.method === 'pickup' || !order.needs_address ? 'Done' : 'Delivered', f === 'fulfilled'],
  ];
  const heading = f === 'fulfilled' ? 'All done. Enjoy!' : paid ? 'Payment received' : 'Your order is in';

  return (
    <>
      <div className={s.body}>
        <h1>{heading}</h1>
        {order.details_editable && (
          <p className={`${s.note} ${s.warn}`}>
            {order.needs_address ? 'The shop still needs your address.' : 'The shop still needs your phone number.'}
          </p>
        )}
        {f === 'delivery_failed' && (
          <p className={`${s.note} ${s.error}`}>
            The delivery didn’t go through. {order.shop.name} will message you to sort it out.
          </p>
        )}
        {pay && (
          <section aria-label="Payment">
            <Row
              label={order.paid_amount > 0 ? 'Still to pay' : 'To pay'}
              value={money(order.due_amount, order.currency)}
            />
            {pay.state === 'shop_first' ? (
              <p className={`${s.note} ${s.warn}`}>
                {order.shop.name} has to confirm this first. Don’t pay yet, you’ll get a message.
              </p>
            ) : (
              <>
                {pay.state === 'claimed' && (
                  <p className={`${s.note} ${s.good}`} role="status">
                    {order.shop.name} is checking for your payment. This page updates once it’s confirmed.
                  </p>
                )}
                {pay.state === 'shop_sends' && (
                  <p className={s.note} style={{ background: '#fdf5f8' }}>
                    {order.shop.name} will send the payment details in the chat.
                  </p>
                )}
                {pay.methods.map((m, i) => (
                  <Method key={i} m={m} />
                ))}
                {pay.note && <p className={s.mute}>{pay.note}</p>}
                {pay.reference && pay.methods.some((m) => m.type === 'bank' || m.type === 'mobile') && (
                  <p className={s.mute}>
                    Put <b>{pay.reference}</b> in the transfer note so the shop can find it.
                  </p>
                )}
                {order.payment_due_at && pay.state !== 'claimed' && (
                  <p className={s.mute}>Pay by {when(order.payment_due_at)} or the order closes.</p>
                )}
              </>
            )}
          </section>
        )}
        <h2>Progress</h2>
        <ol className={s.track}>
          {steps.map(([label, done]) => (
            <li key={label} className={done ? s.done : undefined}>
              {label}
            </li>
          ))}
        </ol>
        {order.has_details && (
          <>
            <h2>{order.delivery.method === 'pickup' ? 'Pick up from' : order.needs_address ? 'Deliver to' : 'For'}</h2>
            <p className={s.mute} style={{ whiteSpace: 'pre-line' }}>
              {[
                order.delivery.method === 'pickup' ? pickup?.where : `${order.customer.name}, ${order.customer.phone}`,
                order.delivery.address,
                order.delivery.landmark,
              ]
                .filter(Boolean)
                .join('\n')}
            </p>
          </>
        )}
        <h2>Items</h2>
        <Items order={order} />
        <Totals order={order} />
        {order.paid_amount > 0 && <Row label="Paid" value={money(order.paid_amount, order.currency)} />}
        {order.refunded_amount > 0 && <Row label="Refunded" value={money(order.refunded_amount, order.currency)} />}
        <p className={s.mute} style={{ marginTop: 10 }}>
          {ORDER_IN_CHAT}
        </p>
      </div>
      {(order.details_editable || (pay?.state === 'ready' && order.due_amount > 0)) && (
        <div className={s.foot}>
          {order.details_editable ? (
            <button type="button" className={s.cta} onClick={onAddDetails}>
              {order.needs_address ? 'Add my address' : 'Add my details'}
            </button>
          ) : (
            <button type="button" className={s.cta} disabled={busy} onClick={onPaid}>
              I’ve sent the payment
            </button>
          )}
        </div>
      )}
    </>
  );
}

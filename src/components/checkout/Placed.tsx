import { Checkout, OnlineMethod, ReturnRequest, Rider } from '@/src/api/CheckoutService';
import { PayOnline } from './PayOnline';
import { Cancel } from './Cancel';
import { Received } from './Received';
import { Returns } from './Returns';
import { Items, Row, Totals, money, when } from './shared';
import s from './checkout.module.css';

const ORDER_IN_CHAT = 'You can close this page and go back to your chat. This link keeps showing your order.';

const HEADLINE: Record<NonNullable<Rider['step']>, [string, string]> = {
  booked: ['A rider is being found for your order', 'Your rider is on the way to pick up your order'],
  at_pickup: ['Your rider is picking up your order', 'Your rider is picking up your order'],
  on_the_way: ['A rider is bringing your order', 'Your rider is bringing your order'],
};

function RiderCard({ rider: r }: { rider: Rider }) {
  const who = r.rider;
  const ride = [who?.vehicle, who?.plate].filter(Boolean).join(' · ');
  return (
    <div className={s.box} role="status" data-testid="rider">
      <b>{HEADLINE[r.step ?? 'on_the_way'][r.assigned ? 1 : 0]}</b>
      {who && (who.name || who.phone || ride) && (
        <div className={s.riderWho}>
          <span className={s.riderPic} aria-hidden="true">
            {who.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={who.photo} alt="" width={40} height={40} />
            ) : (
              (who.name || 'R').trim().charAt(0).toUpperCase()
            )}
          </span>
          <span className={s.riderText}>
            <strong>{who.name || 'Your rider'}</strong>
            {ride && <small>{ride}</small>}
          </span>
          {who.phone && (
            <a
              className={s.riderCall}
              href={`tel:${who.phone.replace(/[^\d+]/g, '')}`}
              aria-label={`Call ${who.name || 'the rider'}`}
            >
              Call
            </a>
          )}
        </div>
      )}
      <small>
        <a className={s.link} href={r.tracking_url} target="_blank" rel="noopener noreferrer">
          Follow the rider
        </a>
      </small>
      {r.has_code && (
        <small>
          {r.code ? (
            <>
              Give the rider this code when it arrives:{' '}
              <strong style={{ color: 'var(--ink)', fontSize: 17, letterSpacing: 2 }}>{r.code}</strong>
            </>
          ) : (
            'The rider will ask for a code. It shows here on the phone that placed the order, and in your chat.'
          )}
        </small>
      )}
    </div>
  );
}

export function Placed({
  order,
  token,
  busy,
  onAddDetails,
  onTestPay,
  onPay,
  onTestTransfer,
  onReturn,
  onCancel,
  onReceived,
  onAddMore,
  errors,
}: {
  order: Checkout;
  token: string;
  busy: boolean;
  onAddDetails: () => void;
  onTestPay: () => void;
  onPay: (method: OnlineMethod) => void;
  onTestTransfer: (accountNumber?: string) => Promise<boolean>;
  onCancel: (reason: string) => Promise<boolean>;
  onReceived: (got: boolean, note?: string) => Promise<boolean>;
  onReturn: (body: ReturnRequest) => Promise<boolean>;
  onAddMore: () => void;
  errors: Record<string, string>;
}) {
  if (order.status === 'cancelled' || order.status === 'expired') {
    const kept = order.paid_amount - order.refunded_amount;
    const cur = order.currency;
    return (
      <div className={order.newer ? s.centre : s.body}>
        <h1>
          {order.newer
            ? 'This order was replaced'
            : order.status === 'expired'
              ? 'This order ran out of time'
              : 'This order was cancelled'}
        </h1>
        {order.newer ? (
          <p>Your latest order has its own page.</p>
        ) : order.paid_amount > 0 && kept <= 0 ? (
          <p className={`${s.note} ${s.good}`} role="status">
            Your refund of {money(order.refunded_amount, cur)} has been sent.
          </p>
        ) : order.refund_pending > 0 ? (
          <p className={`${s.note} ${s.good}`} role="status">
            Your refund of {money(order.refund_pending, cur)} is on its way. {order.shop.name} will confirm in your chat
            once it’s sent.
          </p>
        ) : kept > 0 ? (
          <p className={`${s.note} ${s.warn}`} role="status">
            {order.shop.name} has your payment of {money(kept, cur)} and will sort out the refund in the chat.
          </p>
        ) : (
          <p className={s.mute}>Nothing was charged. If you still want it, just say so in the chat.</p>
        )}
        {order.newer && order.newer !== token && (
          <a className={s.cta} href={`/order/?t=${encodeURIComponent(order.newer)}`}>
            See your latest order
          </a>
        )}
        {!order.newer && (
          <>
            <h2>What you ordered</h2>
            <Items order={order} />
            <Totals order={order} />
            {order.paid_amount > 0 && <Row label="Paid" value={money(order.paid_amount, cur)} />}
            {order.refunded_amount > 0 && <Row label="Refunded" value={money(order.refunded_amount, cur)} />}
            {order.refund_pending > 0 && <Row label="Refund on its way" value={money(order.refund_pending, cur)} />}
            <p className={s.mute} style={{ marginTop: 10 }}>
              {ORDER_IN_CHAT}
            </p>
          </>
        )}
      </div>
    );
  }

  const paid = ['paid', 'refunded', 'partially_refunded'].includes(order.payment_status);
  const f = order.fulfilment_status;
  const pay = order.pay;
  const pickup = order.delivery_options.find((o) => o.method === 'pickup');
  const reached = order.progress.filter((x) => x.done).at(-1)?.key;

  // Two views on one link: pay first while an online payment is still owed, status once it’s paid (or the
  // order moves on its own, as with pay on delivery).
  const payFirst = !!pay && !paid && pay.state !== 'on_delivery';

  const where = order.has_details ? (
    <>
      <h2>{order.delivery.method === 'pickup' ? 'Pick up from' : order.needs_address ? 'Deliver to' : 'For'}</h2>
      <p className={s.mute} style={{ whiteSpace: 'pre-line' }}>
        {[
          order.delivery.method === 'pickup' ? pickup?.where : `${order.customer.name}, ${order.customer.phone}`,
          order.delivery.method === 'pickup' && order.delivery.pickup_label,
          order.mine ? order.delivery.address : '',
          order.mine ? order.delivery.landmark : '',
        ]
          .filter(Boolean)
          .join('\n')}
      </p>
      {!order.mine && order.delivery.method !== 'pickup' && (
        <p className={s.mute}>
          The full address and phone number only show on the phone that placed the order, so they stay private if
          this link is shared.
        </p>
      )}
    </>
  ) : null;

  const needDetails = order.details_editable ? (
    <p className={`${s.note} ${s.warn}`}>
      {order.needs_address ? 'The shop still needs your address.' : 'The shop still needs your phone number.'}
    </p>
  ) : null;

  const cancelAsk = order.cancel_request ? (
    <p className={`${s.note} ${s.warn}`} role="status">
      {order.cancel_request.status === 'asked'
        ? `You asked to cancel. ${order.shop.name} will answer here and in your chat.`
        : `${order.shop.name} couldn’t cancel this order, so it’s still going ahead.${order.cancel_request.note ? ` “${order.cancel_request.note}”` : ''}`}
    </p>
  ) : null;

  const detailsFoot = order.details_editable ? (
    <div className={s.foot}>
      <button type="button" className={s.cta} onClick={onAddDetails}>
        {order.needs_address ? 'Add my address' : 'Add my details'}
      </button>
    </div>
  ) : null;

  // ── Pay view: the only job is to pay ────────────────────────────────────────
  if (payFirst && pay) {
    const blocked = pay.state === 'unavailable' || pay.state === 'shop_sends';
    const heading =
      pay.state === 'shop_first'
        ? 'One moment'
        : pay.state === 'claimed'
          ? 'Almost there'
          : blocked
            ? 'Pay in the chat'
            : 'Complete your order';
    return (
      <>
        <div className={s.body}>
          <h1>{heading}</h1>
          {cancelAsk}
          {needDetails}
          <section aria-label="Payment">
            <Row
              label={order.paid_amount > 0 ? 'Still to pay' : 'To pay'}
              value={money(order.due_amount, order.currency)}
            />
            {pay.state === 'shop_first' ? (
              <p className={`${s.note} ${s.warn}`}>
                {order.shop.name} has to confirm this first. Don’t pay yet, you’ll get a message.
              </p>
            ) : pay.state === 'claimed' ? (
              <p className={`${s.note} ${s.good}`} role="status">
                {order.shop.name} is checking for your payment. This page updates once it’s confirmed.
              </p>
            ) : blocked ? (
              <p className={s.note} style={{ background: 'var(--blush)' }}>
                {order.shop.name} can’t take payments here yet. Ask in the chat and they’ll let you know.
              </p>
            ) : (
              <>
                {pay.state === 'test' && (
                  <button type="button" className={s.cta} disabled={busy} onClick={onTestPay}>
                    Pay (test)
                  </button>
                )}
                {pay.online && (
                  <PayOnline
                    pay={pay.online}
                    currency={order.currency}
                    busy={busy}
                    onPay={onPay}
                    onTestTransfer={onTestTransfer}
                  />
                )}
                {order.payment_due_at && pay.state === 'ready' && (
                  <p className={s.mute}>Pay by {when(order.payment_due_at)} or the order closes.</p>
                )}
              </>
            )}
          </section>
          <details className={s.summary}>
            <summary>Order summary</summary>
            <div className={s.summaryBody}>
              <Items order={order} />
              <Totals order={order} />
              {where}
            </div>
          </details>
          {order.cancel === 'now' && (
            <button type="button" className={s.second} style={{ marginTop: 12 }} disabled={busy} onClick={onAddMore}>
              Add more items
            </button>
          )}
          <Cancel order={order} busy={busy} onCancel={onCancel} />
          <p className={s.mute} style={{ marginTop: 10 }}>
            {ORDER_IN_CHAT}
          </p>
        </div>
        {detailsFoot}
      </>
    );
  }

  // ── Status view: where the order has got to ─────────────────────────────────
  const heading =
    order.receipt?.state === 'waiting'
      ? 'Did you get your order?'
      : order.receipt?.state === 'disputed'
        ? 'We’re sorting it out'
        : f === 'fulfilled'
          ? 'All done. Enjoy!'
          : order.delivery_failed
            ? 'We couldn’t deliver it'
            : reached === 'on_the_way'
              ? 'It’s on the way'
              : reached === 'packed' && order.delivery.method === 'pickup'
                ? 'Ready to pick up'
                : paid
                  ? 'Payment received'
                  : 'Your order is in';

  return (
    <>
      <div className={s.body}>
        <h1>{heading}</h1>
        {cancelAsk}
        {needDetails}
        {order.delivery_failed && (
          <p className={`${s.note} ${s.error}`}>
            The delivery didn’t go through. {order.shop.name} will message you to sort it out.
          </p>
        )}
        {pay && pay.state === 'on_delivery' && (
          <p className={`${s.note} ${s.good}`} role="status">
            You’ll pay {money(order.due_amount, order.currency)}{' '}
            {order.delivery.method === 'pickup' ? 'when you pick it up' : 'when it arrives'}, in cash or by transfer.
          </p>
        )}
        <Received order={order} busy={busy} onReceived={onReceived} />
        <h2>Progress</h2>
        <ol className={s.track}>
          {order.progress.map((x) => (
            <li key={x.key} className={x.done ? s.done : x.now ? s.now : undefined}>
              {x.label}
              {x.at && <small>{when(x.at)}</small>}
            </li>
          ))}
        </ol>
        {order.rider && <RiderCard rider={order.rider} />}
        {order.delivery_note && !order.rider && (
          <p className={`${s.note} ${s.good}`}>
            <b>From {order.shop.name}:</b> {order.delivery_note}
          </p>
        )}
        {where}
        <h2>Items</h2>
        <Items order={order} />
        <Totals order={order} />
        {order.paid_amount > 0 && <Row label="Paid" value={money(order.paid_amount, order.currency)} />}
        {order.refunded_amount > 0 && <Row label="Refunded" value={money(order.refunded_amount, order.currency)} />}
        {order.refund_pending > 0 && (
          <Row label="Refund on its way" value={money(order.refund_pending, order.currency)} />
        )}
        <Returns order={order} token={token} busy={busy} errors={errors} onReturn={onReturn} />
        <p className={s.mute} style={{ marginTop: 10 }}>
          {ORDER_IN_CHAT}
        </p>
        <Cancel order={order} busy={busy} onCancel={onCancel} />
      </div>
      {detailsFoot}
    </>
  );
}

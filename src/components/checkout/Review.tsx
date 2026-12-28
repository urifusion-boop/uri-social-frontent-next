import { Checkout } from '@/src/api/CheckoutService';
import { Items, Totals, money } from './shared';
import s from './checkout.module.css';

export function Review({
  order,
  busy,
  onEdit,
  onPlace,
}: {
  order: Checkout;
  busy: boolean;
  onEdit: (step: 'bag' | 'details') => void;
  onPlace: () => void;
}) {
  const pickup = order.delivery_options.find((o) => o.method === 'pickup');
  return (
    <>
      <div className={s.body}>
        <h1>Check your order</h1>
        <div className={s.box}>
          <b>{order.delivery.method === 'pickup' ? 'Pick up' : order.needs_address ? 'Deliver to' : 'For'}</b>
          <small>
            {[
              `${order.customer.name}, ${order.customer.phone}`,
              order.delivery.method === 'pickup' ? pickup?.where : order.delivery.address,
              order.delivery.method === 'pickup' && order.delivery.pickup_label,
              order.delivery.landmark,
            ]
              .filter(Boolean)
              .join('\n')}
          </small>
          <button type="button" className={s.remove} style={{ marginLeft: 0 }} onClick={() => onEdit('details')}>
            Change
          </button>
        </div>
        <h2>Items</h2>
        <Items order={order} />
        <button type="button" className={s.remove} style={{ marginLeft: 0 }} onClick={() => onEdit('bag')}>
          Change items
        </button>
        <p className={s.mute}>Nothing is charged yet. You’ll see how to pay {order.shop.name} next.</p>
      </div>
      <div className={s.foot}>
        <Totals order={order} />
        <button
          type="button"
          className={s.cta}
          style={{ marginTop: 8 }}
          disabled={busy || !order.can_place || !!order.stopped}
          onClick={onPlace}
        >
          {busy ? 'Placing your order…' : `Place order, ${money(order.total, order.currency)}`}
        </button>
        <button type="button" className={s.second} onClick={() => onEdit('details')}>
          Back
        </button>
      </div>
    </>
  );
}

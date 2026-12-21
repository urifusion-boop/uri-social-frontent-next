'use client';

import { OrdersService, type Order } from '@/src/api/OrdersService';
import { money } from './catalogUi';
import { Btn, Muted, Pill } from './ui';

const LIVE = ['booking', 'unsure', 'finding', 'coming', 'out'];
export const riderLive = (o: Order) => !!o.rider && LIVE.includes(o.rider.state);

/** For the strip above the chat; empty when the order's own step says it better. */
export const riderStage = (o: Order): string => {
  if (!['confirmed', 'in_progress'].includes(o.status) || o.fulfilment_status === 'on_the_way') return '';
  switch (o.rider?.state) {
    case 'booking':
    case 'unsure':
    case 'finding':
      return 'Finding a rider';
    case 'coming':
      return 'Rider coming to you';
    case 'cancelled':
    case 'failed':
    case 'price':
      return 'Needs a rider';
    default:
      return '';
  }
};

/** One button sends the rider the customer paid for. After that it shows where the rider is. */
export default function RiderPanel({
  order,
  busy,
  run,
  ownRider,
  onOwnRider,
}: {
  order: Order;
  busy: boolean;
  run: (fn: () => Promise<unknown>) => Promise<void>;
  ownRider: boolean;
  onOwnRider: (on: boolean) => void;
}) {
  const r = order.rider;
  const live = riderLive(order);
  const cash = (kobo: number) => money(kobo / 100, order.currency);
  const higher = !live && r?.state === 'price';
  // Out for delivery by hand, or delivered: the order's own steps say the rest.
  if (!live && !order.can_send_rider) return null;

  const problem = higher
    ? r!.paid > 0
      ? `This rider now costs ${cash(r!.fee)}. The customer paid ${cash(r!.paid)}, so you would cover ${cash(r!.fee - r!.paid)}. Nothing is booked yet.`
      : `Another rider costs ${cash(r!.fee)}. What the customer paid went on the first one, so you would cover it all. Nothing is booked yet.`
    : !live && r && ['cancelled', 'failed'].includes(r.state)
      ? r.problem
      : '';
  const where = live
    ? {
        booking: 'Booking the rider…',
        unsure: `${r!.company} hasn’t answered yet. We’re checking, so please don’t book another rider.`,
        finding: `Finding a ${r!.company} rider. The customer has been told it’s packed.`,
        coming: `${r!.name || 'The rider'} is coming to you to collect it.`,
        out: `${r!.name || 'The rider'} has the parcel and is on the way to the customer.`,
      }[r!.state as 'booking' | 'unsure' | 'finding' | 'coming' | 'out']
    : '';

  return (
    <div style={{ background: problem ? '#FFF4E5' : '#FDF5F8', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
      {live ? (
        <>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <b>{where}</b>
            {r!.test && (
              <Pill fg="#8F5400" bg="#FFF4E5">
                Practice, no real rider
              </Pill>
            )}
          </div>
          {(r!.phone || r!.code || r!.track || r!.fee > 0) && (
            <Muted style={{ marginTop: 4 }}>
              {[r!.phone, r!.code && `Customer’s code ${r!.code}`, r!.fee > 0 && `Costs ${cash(r!.fee)}`]
                .filter(Boolean)
                .join(' · ')}
              {r!.track && (
                <>
                  {' · '}
                  <a href={r!.track} target="_blank" rel="noopener noreferrer" style={{ color: '#CD1B78' }}>
                    Follow the rider
                  </a>
                </>
              )}
            </Muted>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {r!.test && (
              <Btn disabled={busy} onClick={() => run(() => OrdersService.practiceRider(order.id))}>
                Practice: next step
              </Btn>
            )}
            {(r!.state === 'finding' || r!.state === 'coming') && (
              <Btn kind="outline" disabled={busy} onClick={() => run(() => OrdersService.cancelRider(order.id))}>
                Cancel the rider
              </Btn>
            )}
          </div>
        </>
      ) : (
        <>
          {problem && <div style={{ color: '#6F4100', marginBottom: 8 }}>{problem}</div>}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {!ownRider && (
              <Btn
                disabled={busy}
                onClick={() => run(() => OrdersService.sendRider(order.id, higher ? r!.fee : undefined))}
              >
                {busy
                  ? 'Sending…'
                  : higher
                    ? `Send anyway for ${cash(r!.fee)}`
                    : order.stage === 'packed' || order.stage === 'delivery_failed'
                      ? 'Send a rider'
                      : 'Packed, send the rider'}
              </Btn>
            )}
            <Btn kind="ghost" disabled={busy} onClick={() => onOwnRider(!ownRider)}>
              {ownRider ? 'Send a Chowdeck rider instead' : 'Use my own rider'}
            </Btn>
          </div>
          {!problem && !ownRider && (
            <Muted style={{ marginTop: 6 }}>
              The customer paid {cash(order.fees_total)} for delivery. They’re told once a rider is booked.
            </Muted>
          )}
        </>
      )}
    </div>
  );
}

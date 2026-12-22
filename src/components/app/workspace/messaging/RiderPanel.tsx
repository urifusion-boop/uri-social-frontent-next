'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Order } from '@/src/api/OrdersService';
import { DeliveryService, LIVE_JOB, type DeliveryJob } from '@/src/api/DeliveryService';
import { money } from './catalogUi';
import { Btn, Muted, apiError } from './ui';

/** For the strip above the chat: a rider is booked but hasn't picked the order up yet. */
export const riderStage = (o: Order): string =>
  ['confirmed', 'in_progress'].includes(o.status) &&
  !!o.delivery?.tracking_url &&
  !['on_the_way', 'fulfilled', 'delivery_failed'].includes(o.fulfilment_status)
    ? 'Rider booked'
    : '';

/** the smallest top-up Uri takes (DELIVERY_MIN_TOPUP_NGN on the server) */
const MIN_TOPUP_NGN = 2000;

const WHERE: Record<string, string> = {
  booking: 'Booking the rider…',
  preparing: 'Chowdeck is finding a rider.',
  awaiting_pickup: 'The rider is coming to you to collect it.',
  in_transit: 'The rider has the parcel and is on the way to the customer.',
};

/** A Chowdeck rider for this order, paid from the delivery balance: get the price, book, follow, cancel. */
export default function RiderPanel({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const [job, setJob] = useState<DeliveryJob | null | undefined>(undefined);
  const [price, setPrice] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [on, setOn] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const paying = useRef('');
  const address = order.delivery?.address ?? '';

  const load = useCallback(() => {
    DeliveryService.job(order.id)
      .then(setJob)
      .catch(() => setJob(null));
  }, [order.id]);
  useEffect(load, [load, order.fulfilment_status]);
  useEffect(() => {
    DeliveryService.settings()
      .then((s) => setOn(s.enabled))
      .catch(() => setOn(false));
  }, []);
  const loadBalance = useCallback(async () => {
    if (paying.current) {
      const got = await DeliveryService.verifyTopUp(paying.current).catch(() => null);
      if (got && got.status !== 'pending') paying.current = '';
    }
    DeliveryService.balance()
      .then((w) => setBalance(w.balance))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    loadBalance();
    // Back from Squad's page in another tab: the balance may have gone up.
    window.addEventListener('focus', loadBalance);
    return () => window.removeEventListener('focus', loadBalance);
  }, [loadBalance]);
  const live = !!job && LIVE_JOB.includes(job.status);
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), 30000);
    return () => clearInterval(timer);
  }, [live, load]);
  if (job === undefined || !address || job?.status === 'success' || (!on && !job)) return null;
  if (order.test && !job)
    return (
      <div style={{ background: '#FDF5F8', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
        <Muted>This is a test order, so no rider is booked for it.</Muted>
      </div>
    );

  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(apiError(e, 'That did not work.'));
    } finally {
      setBusy(false);
    }
  };
  const naira = (kobo: number) => money(kobo / 100, 'NGN');
  const short = price !== null && balance !== null && balance < price ? price - balance : 0;
  const topUpNgn = Math.max(MIN_TOPUP_NGN, Math.ceil(short / 100));
  const topUp = () => {
    const tab = window.open('', '_blank');
    act(async () => {
      try {
        const got = await DeliveryService.topUp(topUpNgn);
        paying.current = got.reference;
        if (tab) tab.location.href = got.checkout_url;
        else window.location.href = got.checkout_url;
      } catch (e) {
        tab?.close();
        throw e;
      }
    });
  };
  const unpaid = order.pay_on_delivery && order.payment_status !== 'paid';
  const last = !live && job && ['failed', 'cancelled', 'rejected'].includes(job.status) ? job : null;

  return (
    <div style={{ background: error ? '#FFF4E5' : '#FDF5F8', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
      {live ? (
        <>
          <b>{WHERE[job!.status]}</b>
          <Muted style={{ marginTop: 4 }}>
            {[
              job!.driver?.name,
              job!.driver?.phone,
              job!.delivery_pin && `Customer’s code ${job!.delivery_pin}`,
              `Cost ${naira(job!.price)}`,
            ]
              .filter(Boolean)
              .join(' · ')}
            {job!.tracking_url && (
              <>
                {' · '}
                <a href={job!.tracking_url} target="_blank" rel="noopener noreferrer" style={{ color: '#CD1B78' }}>
                  Follow the rider
                </a>
              </>
            )}
          </Muted>
          {['preparing', 'awaiting_pickup'].includes(job!.status) && (
            <div style={{ marginTop: 8 }}>
              <Btn
                kind="outline"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    setJob(await DeliveryService.cancel(order.id));
                    onChanged();
                  })
                }
              >
                Cancel the rider
              </Btn>
              <Muted style={{ marginTop: 4 }}>The cost goes back to your delivery balance.</Muted>
            </div>
          )}
        </>
      ) : (
        <>
          {last && (
            <div style={{ color: '#6F4100', marginBottom: 6 }}>
              {last.status === 'cancelled'
                ? `The last rider was cancelled${last.refunded ? ` and ${naira(last.refunded)} went back to your balance` : ''}.`
                : last.status === 'rejected'
                  ? 'Chowdeck couldn’t deliver it. Uri is checking the cost with Chowdeck.'
                  : 'The last booking didn’t go through, and you weren’t charged.'}
            </div>
          )}
          {unpaid && (
            <div style={{ color: '#6F4100', marginBottom: 6 }}>
              This customer pays on delivery, and Chowdeck riders don’t collect money. Get paid first, or use your own
              rider.
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {price === null ? (
              <Btn
                kind="outline"
                disabled={busy}
                onClick={() => act(async () => setPrice((await DeliveryService.quote(address)).price))}
              >
                {busy ? 'Getting the price…' : 'Get a Chowdeck rider price'}
              </Btn>
            ) : short ? (
              <>
                <Btn disabled={busy} onClick={topUp}>
                  {`Top up ${naira(topUpNgn * 100)}`}
                </Btn>
                <Muted>
                  The rider costs {naira(price)}. Your delivery balance is {naira(balance!)}, {naira(short)} short. Come
                  back to this tab once you’ve paid.
                </Muted>
              </>
            ) : (
              <>
                <Btn
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      try {
                        setJob(await DeliveryService.book(order.id));
                        setPrice(null);
                        onChanged();
                      } finally {
                        loadBalance();
                      }
                    })
                  }
                >
                  {busy ? 'Booking…' : `Book the rider, ${naira(price)}`}
                </Btn>
                <Muted>
                  {balance !== null && `Your delivery balance is ${naira(balance)}. `}
                  The customer gets the tracking link and code.
                </Muted>
              </>
            )}
          </div>
        </>
      )}
      {error && (
        <div role="alert" style={{ color: '#C62828', marginTop: 6 }}>
          {error}
        </div>
      )}
    </div>
  );
}

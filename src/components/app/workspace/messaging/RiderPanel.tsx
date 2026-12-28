'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Order } from '@/src/api/OrdersService';
import {
  DeliveryService,
  LIVE_JOB,
  type AutoBooking,
  type DeliveryJob,
  type JobStatus,
  type Rider,
} from '@/src/api/DeliveryService';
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
  awaiting_pickup: 'The rider is at your pickup. Hand the order over.',
  in_transit: 'The rider has the parcel and is on the way to the customer.',
  success: 'Delivered.',
};

/** The steps a Chowdeck delivery goes through, as the owner reads them. */
const STEPS: { key: string; label: string; done: (j: DeliveryJob) => boolean }[] = [
  { key: 'booked', label: 'Booked', done: () => true },
  {
    key: 'assigned',
    label: 'Rider assigned',
    done: (j) => !!(j.driver?.name || j.driver?.phone) || reached(j, 'awaiting_pickup'),
  },
  { key: 'at_pickup', label: 'At your pickup', done: (j) => reached(j, 'awaiting_pickup') },
  { key: 'on_the_way', label: 'Picked up', done: (j) => reached(j, 'in_transit') },
  { key: 'delivered', label: 'Delivered', done: (j) => j.status === 'success' },
];
const ORDER: JobStatus[] = ['booking', 'preparing', 'awaiting_pickup', 'in_transit', 'success'];
const reached = (j: DeliveryJob, s: JobStatus) =>
  ORDER.indexOf(j.status) >= ORDER.indexOf(s) || !!j.history?.some((h) => h.status === s);

const when = (iso?: string) =>
  iso
    ? new Date(iso.endsWith('Z') ? iso : `${iso}Z`).toLocaleString('en-NG', {
        day: 'numeric',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
      })
    : '';

function stepTime(j: DeliveryJob, key: string): string {
  const at = (s: JobStatus) => j.history?.find((h) => h.status === s)?.at;
  return when(
    {
      booked: j.booked_at,
      assigned: j.rider_at,
      at_pickup: at('awaiting_pickup'),
      on_the_way: at('in_transit'),
      delivered: at('success'),
    }[key]
  );
}

/** Who is carrying it, as far as Chowdeck has said. */
export function RiderCard({ rider }: { rider: Rider }) {
  const ride = [rider.vehicle, rider.plate].filter(Boolean).join(' · ');
  return (
    <div
      data-testid="rider-card"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        background: '#fff',
        border: '1px solid #F3E3EB',
        borderRadius: 10,
        padding: 8,
        marginTop: 8,
      }}
    >
      {rider.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={rider.photo}
          alt=""
          width={36}
          height={36}
          style={{ borderRadius: '50%', objectFit: 'cover', flex: 'none' }}
        />
      ) : (
        <span
          aria-hidden="true"
          style={{
            width: 36,
            height: 36,
            borderRadius: '50%',
            background: '#FDE7EF',
            color: '#AD1457',
            display: 'grid',
            placeItems: 'center',
            fontWeight: 700,
            flex: 'none',
          }}
        >
          {(rider.name || 'R').trim().charAt(0).toUpperCase()}
        </span>
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {rider.name || 'Your rider'}
        </div>
        {(rider.phone || ride) && (
          <Muted style={{ marginTop: 1 }}>{[rider.phone, ride].filter(Boolean).join(' · ')}</Muted>
        )}
      </div>
      {rider.phone && (
        <a
          href={`tel:${rider.phone.replace(/[^\d+]/g, '')}`}
          style={{
            color: '#CD1B78',
            fontWeight: 600,
            textDecoration: 'none',
            padding: '6px 8px',
            minHeight: 32,
            display: 'inline-flex',
            alignItems: 'center',
          }}
        >
          Call
        </a>
      )}
    </div>
  );
}

/** Read out by screen readers, not shown. */
const HIDDEN: React.CSSProperties = {
  position: 'absolute',
  width: 1,
  height: 1,
  overflow: 'hidden',
  clip: 'rect(0 0 0 0)',
  whiteSpace: 'nowrap',
};

/** What the shop has to fix before Uri can book the rider by itself (the server's PROBLEMS). */
const FIX: Record<string, string> = {
  no_address: 'The order has no delivery address. Add the customer’s address on the order.',
  no_phone: 'The customer’s phone number is missing. Add it on the order so the rider can reach them.',
  not_set_up: 'Delivery isn’t set up. Add your pickup address in Delivery settings.',
};

function clock(iso: string | null): string {
  return iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
}

/**
 * Why the rider isn't booked yet, in plain words, and what happens next. Null when there's nothing to explain.
 * `price` is the last rider price Uri tried (kobo).
 */
export function whyNotBooked(a: AutoBooking | null, last: DeliveryJob | null, naira: (k: number) => string) {
  const s = a?.auto;
  if (s?.state === 'waiting' && s.problem === 'low_balance') {
    const cost = last?.price;
    return {
      title: 'Rider not booked: your delivery balance is too low',
      text:
        (cost && a?.balance !== undefined
          ? `This rider costs ${naira(cost)} and your balance is ${naira(a.balance)}. `
          : '') + 'Top up and Uri books the rider by itself within seconds. You haven’t been charged.',
      topUp: true,
    };
  }
  if (s?.state === 'waiting' && FIX[s.problem])
    return {
      title: 'Rider not booked yet',
      text: `${FIX[s.problem]} Uri books it by itself once it’s fixed.`,
      topUp: false,
    };
  if (s?.state === 'retrying')
    return {
      title: `Chowdeck couldn’t take it (try ${s.tries} of ${s.most_tries})`,
      text:
        (s.error ? `Chowdeck said: ${s.error}. ` : '') +
        `Uri tries again${s.next_at ? ` at ${clock(s.next_at)}` : ' soon'}, or book it yourself now. You haven’t been charged.`,
      topUp: false,
    };
  if (s?.state === 'gave_up')
    return {
      title: `Rider not booked: Chowdeck refused ${s.tries} times`,
      text:
        (s.error ? `Chowdeck said: ${s.error}. ` : '') +
        'Uri has stopped trying by itself. Try again below when you’re ready. You haven’t been charged.',
      topUp: false,
    };
  if (last?.status === 'failed')
    return {
      title: 'The last booking didn’t go through',
      text:
        last.failure === 'low_balance'
          ? 'Your delivery balance was too low for this rider. Top up, then book it again. You haven’t been charged.'
          : `${last.failure ? `Chowdeck said: ${last.failure}. ` : ''}Try again below. You haven’t been charged.`,
      topUp: last.failure === 'low_balance',
    };
  return null;
}

function Steps({ job }: { job: DeliveryJob }) {
  return (
    <ol
      aria-label="Delivery progress"
      style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'grid', gap: 4 }}
    >
      {STEPS.map((step) => {
        const done = step.done(job);
        const time = done ? stepTime(job, step.key) : '';
        return (
          <li
            key={step.key}
            style={{ display: 'flex', alignItems: 'center', gap: 8, color: done ? '#1F1A1D' : '#9A8D94' }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                flex: 'none',
                background: done ? '#E91E63' : '#EBDDE4',
              }}
            />
            <span style={{ fontWeight: done ? 600 : 400 }}>{step.label}</span>
            {time && <Muted style={{ marginLeft: 'auto' }}>{time}</Muted>}
            <span style={HIDDEN}>{done ? ' (done)' : ' (not yet)'}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** A Chowdeck rider for this order, paid from the delivery balance: get the price, book, follow, cancel. */
export default function RiderPanel({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const [job, setJob] = useState<DeliveryJob | null | undefined>(undefined);
  const [price, setPrice] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [on, setOn] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [auto, setAuto] = useState<AutoBooking | null>(null);
  const paying = useRef('');
  const address = order.delivery?.address ?? '';

  const load = useCallback(() => {
    DeliveryService.job(order.id)
      .then(setJob)
      .catch(() => setJob(null));
    DeliveryService.auto(order.id)
      .then(setAuto)
      .catch(() => setAuto(null));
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
  // Uri is still trying by itself: look again, so a top-up or the next try shows the booked rider here.
  const trying = ['waiting', 'retrying', 'packing', 'closed'].includes(auto?.auto?.state ?? '');
  useEffect(() => {
    if (!live && !trying) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), 15000);
    return () => clearInterval(timer);
  }, [live, trying, load]);
  if (job === undefined || !address || (!on && !job)) return null;
  if (job?.status === 'success')
    return (
      <div style={{ background: '#F1FAF4', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
        <b>Delivered by Chowdeck{job.driver?.name ? `, ${job.driver.name}` : ''}</b>
        <Steps job={job} />
      </div>
    );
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
  const last = !live && job && ['failed', 'cancelled', 'rejected'].includes(job.status) ? job : null;
  const why = live ? null : whyNotBooked(auto, last, naira);
  // Held for a low balance: the price Uri tried is the one to top up for, without asking for it again.
  const need = price ?? (why?.topUp && last?.price ? last.price : null);
  const short = need !== null && balance !== null && balance < need ? need - balance : 0;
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

  return (
    <div style={{ background: error ? '#FFF4E5' : '#FDF5F8', borderRadius: 10, padding: 10, fontSize: 12.5 }}>
      {live ? (
        <>
          <b>
            {job!.status === 'preparing' && (job!.driver?.name || job!.driver?.phone)
              ? 'A rider is assigned and coming to you to collect it.'
              : WHERE[job!.status]}
          </b>
          {(job!.driver?.name || job!.driver?.phone) && <RiderCard rider={job!.driver!} />}
          <Steps job={job!} />
          <Muted style={{ marginTop: 6 }}>
            {[job!.delivery_pin && `Customer’s code ${job!.delivery_pin}`, `Cost ${naira(job!.price)}`]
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
          {why ? (
            <div
              role="alert"
              style={{
                background: '#FFF4E5',
                border: '1px solid #F6D9A8',
                borderRadius: 8,
                padding: '8px 10px',
                marginBottom: 8,
                color: '#6F4100',
              }}
            >
              <b style={{ display: 'block', marginBottom: 2 }}>{why.title}</b>
              {why.text}
            </div>
          ) : (
            last && (
              <div style={{ color: '#6F4100', marginBottom: 6 }}>
                {last.status === 'cancelled'
                  ? `The last rider was cancelled${last.refunded ? ` and ${naira(last.refunded)} went back to your balance` : ''}.`
                  : last.status === 'rejected'
                    ? 'Chowdeck couldn’t deliver it. Uri is checking the cost with Chowdeck.'
                    : 'The last booking didn’t go through, and you weren’t charged.'}
              </div>
            )
          )}
          {unpaid && (
            <div style={{ color: '#6F4100', marginBottom: 6 }}>
              This customer pays on delivery, and Chowdeck riders don’t collect money. Get paid first, or use your own
              rider.
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {need === null ? (
              <Btn
                kind="outline"
                disabled={busy}
                onClick={() => act(async () => setPrice((await DeliveryService.quote(address)).price))}
              >
                {busy ? 'Getting the price…' : why ? 'Try again: get a rider price' : 'Get a Chowdeck rider price'}
              </Btn>
            ) : short ? (
              <>
                <Btn disabled={busy} onClick={topUp}>
                  {`Top up ${naira(topUpNgn * 100)}`}
                </Btn>
                <Muted>
                  {why?.topUp
                    ? 'Come back to this tab once you’ve paid.'
                    : `The rider costs ${naira(need!)}. Your delivery balance is ${naira(balance!)}, ${naira(short)} short. Come back to this tab once you’ve paid.`}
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
                        load();
                      }
                    })
                  }
                >
                  {busy ? 'Booking…' : `Book the rider, ${naira(need!)}`}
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

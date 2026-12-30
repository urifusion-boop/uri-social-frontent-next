'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Checkout, CheckoutDetails, CheckoutProblem, CheckoutService, OnlineMethod } from '@/src/api/CheckoutService';
import { Bag } from './Bag';
import { Details } from './Details';
import { Placed } from './Placed';
import { Review } from './Review';
import { OrderShop } from './OrderShop';
import { brandVars } from './shared';
import s from './checkout.module.css';

type Step = 'bag' | 'details' | 'review';
const NO_ERRORS: Record<string, string> = {};
const STEPS: Step[] = ['bag', 'details', 'review'];

/** The page a customer opens from the chat: bag, details, confirm, then payment and progress. No account. */
export default function CheckoutPage() {
  // Coming back from paying, the payment page can glue its own reference onto the link.
  const token = (useSearchParams()?.get('t') ?? '').split(/[^\w-]/)[0];
  const price = useCallback((address: string) => CheckoutService.deliveryPrice(token, address), [token]);
  const [order, setOrder] = useState<Checkout | null>(null);
  const [step, setStep] = useState<Step>('bag');
  const [browsing, setBrowsing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<CheckoutProblem | null>(null);
  const [dead, setDead] = useState<'' | 'missing' | 'offline'>('');
  const running = useRef(false);
  const top = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!token) return setDead('missing');
    if (running.current) return;
    try {
      const fresh = await CheckoutService.get(token);
      if (!running.current) setOrder(fresh);
      setDead('');
    } catch (e) {
      const status = e instanceof CheckoutProblem ? e.status : 0;
      // A page that is already showing the order keeps showing it through a dropped connection.
      setDead(status === 404 ? 'missing' : 'offline');
    }
  }, [token]);

  useEffect(() => {
    load();
    const back = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [load]);

  const placed = order && !order.editable;
  // A finished order still has news when something is on its way back.
  const sendingBack =
    !!order?.refund_pending || !!order?.my_returns.some((r) => !['rejected', 'resolved'].includes(r.status));
  const settled = !order || (['completed', 'cancelled', 'expired'].includes(order.status) && !sendingBack);
  const paying = !!order?.pay?.online?.waiting;
  useEffect(() => {
    if (!placed || settled) return;
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), paying ? 6000 : 20000);
    return () => clearInterval(timer);
  }, [placed, settled, paying, load]);

  const go = (next: Step) => {
    setProblem(null);
    setStep(next);
    top.current?.scrollIntoView();
  };

  /** One change at a time. When the order moved under the customer, they see the newest version and why. */
  const run = async (action: () => Promise<Checkout>, then?: Step) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setProblem(null);
    try {
      setOrder(await action());
      if (then) go(then);
      return true;
    } catch (e) {
      const p = e instanceof CheckoutProblem ? e : new CheckoutProblem('That did not work. Try again.', 500);
      setProblem(p);
      if (p.status === 409) {
        try {
          const fresh = await CheckoutService.get(token);
          setOrder(fresh);
          if (fresh.editable && !fresh.can_place) setStep('bag');
        } catch {
          /* the message above already says what happened */
        }
      }
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const pay = async (method: OnlineMethod) => {
    const next = await CheckoutService.pay(token, method);
    if (next.pay_url) window.location.assign(next.pay_url);
    return next;
  };

  if (!order)
    return (
      <Frame>
        <div className={s.centre} role="status">
          {dead === 'missing' ? (
            <>
              <h1>This link doesn’t work</h1>
              <p>It may have been cut off when it was copied. Go back to the chat and tap the link again.</p>
            </>
          ) : dead === 'offline' ? (
            <>
              <h1>No connection</h1>
              <p>Your order is safe. Check your internet and try again.</p>
              <button type="button" className={s.cta} onClick={load}>
                Try again
              </button>
            </>
          ) : (
            <p>Opening your order…</p>
          )}
        </div>
      </Frame>
    );

  // Someone who said yes in the chat still has to say where to deliver.
  const adding = !order.editable && order.details_editable && step === 'details';
  const at = STEPS.indexOf(step);

  return (
    <Frame color={order.shop.color}>
      <div ref={top} />
      <header className={s.head}>
        {order.shop.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={s.logoImg} src={order.shop.logo} alt="" />
        ) : (
          <span className={s.logo} aria-hidden="true">
            {order.shop.name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className={s.shop}>
          {order.shop.name}
          <small>{order.order_number}</small>
        </div>
        {order.editable && (
          <div className={s.steps} role="img" aria-label={`Step ${at + 1} of 3`}>
            {STEPS.map((x, i) => (
              <i key={x} className={i <= at ? s.on : undefined} />
            ))}
          </div>
        )}
      </header>
      {dead === 'offline' && (
        <p className={`${s.note} ${s.warn}`} style={{ margin: '10px 16px 0' }} role="status">
          You’re offline. We’ll carry on when you’re back.
        </p>
      )}
      {problem && !Object.keys(problem.fields).length && (
        <p className={`${s.note} ${s.error}`} style={{ margin: '10px 16px 0' }} role="alert">
          {problem.message}
        </p>
      )}
      {order.test && (
        <p className={`${s.note} ${s.warn}`} style={{ margin: '10px 16px 0' }} role="status">
          Test order. This is what your customers see. No real money moves, no stock is held and nobody is messaged.
        </p>
      )}
      {order.editable && order.stopped && (
        <p className={`${s.note} ${s.warn}`} style={{ margin: '10px 16px 0' }} role="status">
          {order.shop.name} isn’t taking orders here right now. Your bag is saved, so you can come back to it.
        </p>
      )}
      {order.editable && browsing ? (
        <OrderShop
          token={token}
          onDone={async () => {
            await load();
            setBrowsing(false);
            top.current?.scrollIntoView();
          }}
        />
      ) : (order.editable && step === 'details') || adding ? (
        <Details
          order={order}
          busy={busy}
          errors={problem?.fields ?? NO_ERRORS}
          onBack={() => go('bag')}
          onSave={(d: CheckoutDetails) => run(() => CheckoutService.saveDetails(token, d), 'review')}
          onPrice={price}
        />
      ) : !order.editable ? (
        <Placed
          order={order}
          token={token}
          busy={busy}
          onAddDetails={() => go('details')}
          onTestPay={() => run(() => CheckoutService.testPay(token))}
          onPay={(method) => run(() => pay(method))}
          onTestTransfer={(n) => run(() => CheckoutService.testTransfer(token, n))}
          onReturn={(body) => run(() => CheckoutService.askReturn(token, body))}
          onCancel={(reason) => run(() => CheckoutService.cancel(token, reason))}
          onReceived={(got, note) => run(() => CheckoutService.received(token, got, note))}
          onAddMore={() =>
            run(async () => {
              const v = await CheckoutService.reopen(token);
              setStep('bag');
              setBrowsing(true);
              return v;
            })
          }
          errors={problem?.fields ?? NO_ERRORS}
        />
      ) : step === 'review' ? (
        <Review
          order={order}
          busy={busy}
          onEdit={go}
          onPlace={() => run(() => CheckoutService.place(token, order.total))}
        />
      ) : (
        <Bag
          order={order}
          busy={busy}
          onChange={(id, change) => run(() => CheckoutService.setLine(token, id, change))}
          onNext={() => go('details')}
          onMore={() => {
            setProblem(null);
            setBrowsing(true);
            top.current?.scrollIntoView();
          }}
          onCode={(code) => run(() => CheckoutService.setCode(token, code))}
          errors={problem?.fields ?? NO_ERRORS}
        />
      )}
    </Frame>
  );
}

function Frame({ children, color }: { children: React.ReactNode; color?: string }) {
  return (
    <main className={s.page} style={brandVars(color)}>
      <div className={s.sheet}>{children}</div>
    </main>
  );
}

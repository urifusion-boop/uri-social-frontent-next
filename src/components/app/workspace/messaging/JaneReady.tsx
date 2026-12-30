'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Circle, Sparkles, X } from 'lucide-react';
import { InboxService, type SetupChecklist, type SetupItem } from '@/src/api/InboxService';
import { BUSINESS_FOCUS_KEY } from './BusinessDetails';
import { MSG_INK, MSG_MUTED, MSG_PINK } from './MessagingHeader';
import { OrdersService } from '@/src/api/OrdersService';
import { Bar, Btn, apiError } from './ui';

const INTRO_SEEN = 'onebox-jane-ready-intro';
const SNOOZED_UNTIL = 'onebox-jane-ready-snoozed';
const ASKED_DISMISSED = 'onebox-jane-ready-asked-dismissed';
const DAY = 24 * 60 * 60 * 1000;

const BUSINESS = new Set(['payments', 'delivery', 'orders', 'returns', 'contact']);

/** Where each checklist line opens: an Onebox view (setSubView), or a Business details section. */
function viewFor(where: string): string {
  if (BUSINESS.has(where)) return 'business';
  return (
    { channels: 'connections', products: 'catalog', hours: 'automations', voice: 'voice', auto_reply: 'automations' }[
      where
    ] || 'settings'
  );
}

const ASKED: Record<string, string> = {
  payments: 'how to pay',
  delivery: 'about delivery',
  returns: 'about returns or refunds',
  contact: 'where to find you',
};

function read(key: string): string {
  try {
    return localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

/** "Get Jane ready": what's set up, what's missing, and what customers asked that Jane couldn't answer.
 *  Shown above the inbox until everything is done; a pop-up the first time something important is missing. */
export default function JaneReady({ isMobile, onOpen }: { isMobile: boolean; onOpen: (view: string) => void }) {
  const [data, setData] = useState<SetupChecklist | null>(null);
  const [open, setOpen] = useState(false);
  const [snoozed, setSnoozed] = useState(() => Number(read(SNOOZED_UNTIL) || 0) > Date.now());
  const [intro, setIntro] = useState(false);
  const [nowMs] = useState(() => Date.now());
  const [dismissed, setDismissed] = useState<Record<string, number>>(() => {
    try {
      return JSON.parse(read(ASKED_DISMISSED) || '{}') as Record<string, number>;
    } catch {
      return {};
    }
  });
  const dismissAsked = (section: string) => {
    setDismissed((prev) => {
      const next = { ...prev, [section]: Date.now() + 3 * DAY };
      write(ASKED_DISMISSED, JSON.stringify(next));
      return next;
    });
  };

  const load = useCallback(() => {
    InboxService.getSetup()
      .then((d) => {
        setData(d);
        if (d.important_missing.length && !read(INTRO_SEEN)) setIntro(true);
      })
      .catch(() => setData(null));
  }, []);
  useEffect(() => {
    load();
    // Back from a test order in another tab: tick it off.
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [load]);

  const go = (item: Pick<SetupItem, 'where'>) => {
    if (item.where === 'test_order') {
      // Opened before asking, so the browser doesn't block it. The checklist ticks once it's placed.
      const tab = window.open('', '_blank');
      OrdersService.testOrder()
        .then(({ url }) => {
          if (tab) tab.location.href = url;
          else window.location.href = url;
        })
        .catch((e) => {
          tab?.close();
          window.alert(apiError(e, 'Couldn’t start a test order. Try again.'));
        });
      return;
    }
    if (BUSINESS.has(item.where)) {
      try {
        sessionStorage.setItem(BUSINESS_FOCUS_KEY, item.where);
      } catch {
        /* private mode */
      }
    }
    setIntro(false);
    write(INTRO_SEEN, '1');
    onOpen(viewFor(item.where));
  };

  const later = () => {
    write(INTRO_SEEN, '1');
    write(SNOOZED_UNTIL, String(Date.now() + DAY));
    setIntro(false);
    setSnoozed(true);
  };

  if (!data || data.done >= data.total) return null;
  const missing = data.items.filter((i) => !i.done).sort((a, b) => Number(b.important) - Number(a.important));
  const asked = data.asked.filter((a) => ASKED[a.section] && (dismissed[a.section] || 0) < nowMs);
  // Snoozed: only what customers are actually asking about still shows.
  if (snoozed && !asked.length && !intro) return null;
  const pad = isMobile ? '0 12px' : '0 28px';

  return (
    <>
      <div style={{ padding: pad, marginBottom: 12 }}>
        <div
          style={{
            background: '#fff',
            border: '1px solid #F4E9EE',
            borderRadius: 12,
            padding: isMobile ? 12 : '12px 16px',
          }}
        >
          {asked.map((a) => (
            <div
              key={a.section}
              role="status"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
                background: '#FFF7E6',
                border: '1px solid #F5D9A8',
                color: '#7A4B00',
                borderRadius: 9,
                padding: '8px 10px',
                fontSize: 12.5,
                marginBottom: 8,
              }}
            >
              <span style={{ flex: 1, minWidth: 180 }}>
                <strong>
                  {a.chats} {a.chats === 1 ? 'customer' : 'customers'} asked {ASKED[a.section]} this week
                </strong>{' '}
                and Jane couldn&apos;t tell them. Add it once and she answers from now on.
              </span>
              <Btn onClick={() => go({ where: a.section })} style={{ height: 30 }}>
                Add {a.title.toLowerCase()}
              </Btn>
              <button
                type="button"
                aria-label="Dismiss"
                title="Dismiss"
                onClick={() => dismissAsked(a.section)}
                style={{
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  color: '#7A4B00',
                  display: 'flex',
                  flexShrink: 0,
                  padding: 2,
                }}
              >
                <X size={15} />
              </button>
            </div>
          ))}
          {!snoozed && (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Sparkles size={16} color={MSG_PINK} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 700, color: MSG_INK }}>
                    Get Jane ready · {data.done} of {data.total} done
                  </div>
                  <div style={{ marginTop: 6, maxWidth: 320 }}>
                    <Bar percent={Math.round((data.done / data.total) * 100)} />
                  </div>
                </div>
                <Btn kind="ghost" onClick={() => setOpen((o) => !o)} style={{ height: 30, padding: '0 8px' }}>
                  {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                  {open ? 'Hide' : isMobile ? 'Show' : 'Show what’s left'}
                </Btn>
                <button
                  type="button"
                  aria-label="Hide for a day"
                  title="Hide for a day"
                  onClick={later}
                  style={{ border: 'none', background: 'none', cursor: 'pointer', color: MSG_MUTED, display: 'flex' }}
                >
                  <X size={15} />
                </button>
              </div>
              {!open && missing[0] && (
                <div style={{ fontSize: 12.5, color: MSG_MUTED, marginTop: 8 }}>
                  Next: <strong style={{ color: MSG_INK }}>{missing[0].title}</strong>.{' '}
                  <button
                    type="button"
                    onClick={() => go(missing[0])}
                    style={{
                      border: 'none',
                      background: 'none',
                      padding: 0,
                      color: MSG_PINK,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Set up
                  </button>
                </div>
              )}
              {open && (
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {data.items.map((i) => (
                    <div
                      key={i.key}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '7px 0',
                        borderTop: '1px solid #F6F0F3',
                      }}
                    >
                      {i.done ? <CheckCircle2 size={16} color="#2E7D32" /> : <Circle size={16} color="#C9BFC5" />}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: i.done ? MSG_MUTED : MSG_INK }}>
                          {i.title}
                          {i.important && !i.done && (
                            <span
                              style={{
                                marginLeft: 6,
                                fontSize: 10.5,
                                color: '#B26A00',
                                background: '#FFF4E5',
                                padding: '1px 7px',
                                borderRadius: 999,
                              }}
                            >
                              Important
                            </span>
                          )}
                        </div>
                        {!i.done && (
                          <div style={{ fontSize: 11.5, color: MSG_MUTED }}>
                            {i.why}
                            {i.detail ? ` · ${i.detail}` : ''}
                          </div>
                        )}
                        {i.done && i.detail && <div style={{ fontSize: 11.5, color: '#B26A00' }}>{i.detail}</div>}
                      </div>
                      {(!i.done || i.detail) && (
                        <Btn kind="outline" onClick={() => go(i)} style={{ height: 28, padding: '0 10px' }}>
                          {i.done ? 'Fix' : i.where === 'test_order' ? 'Try it' : 'Set up'}
                        </Btn>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {intro && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Get Jane ready"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(20,10,16,.38)',
            zIndex: 1000,
            display: 'flex',
            alignItems: isMobile ? 'flex-end' : 'center',
            justifyContent: 'center',
            padding: isMobile ? 0 : 20,
          }}
        >
          <div
            style={{
              background: '#fff',
              width: isMobile ? '100%' : 440,
              borderRadius: isMobile ? '16px 16px 0 0' : 16,
              padding: 20,
              boxShadow: '0 20px 50px rgba(0,0,0,.18)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={18} color={MSG_PINK} />
              <div style={{ fontSize: 16, fontWeight: 700, color: MSG_INK }}>Get Jane ready for your customers</div>
            </div>
            <div style={{ fontSize: 13, color: MSG_MUTED, marginTop: 8, lineHeight: 1.5 }}>
              Jane can only tell customers what you&apos;ve given her. Add these so she never has to say she&apos;ll
              check:
            </div>
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {missing
                .filter((i) => i.important)
                .map((i) => (
                  <div key={i.key} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                    <Circle size={15} color={MSG_PINK} style={{ marginTop: 2, flexShrink: 0 }} />
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: MSG_INK }}>{i.title}</div>
                      <div style={{ fontSize: 12, color: MSG_MUTED }}>{i.why}</div>
                    </div>
                  </div>
                ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 18, justifyContent: 'flex-end' }}>
              <Btn kind="outline" onClick={later}>
                Later
              </Btn>
              <Btn onClick={() => go(missing.find((i) => i.important) || missing[0])}>Set up now</Btn>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

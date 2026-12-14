'use client';
import { plainError } from '@/src/utils/plainError';

import { useEffect, useRef, useState } from 'react';
import { InboxService, type WhatsAppNumber } from '@/src/api/InboxService';
import { useAuth } from '@/src/providers/AuthProvider';

/*
 * Connect WhatsApp to the inbox with Meta's Embedded Signup: the business logs in with
 * Facebook, picks or creates its WhatsApp Business account and confirms the number in
 * Meta's own popup. Meta posts the account and number ids back to this window and
 * returns a code; the backend exchanges it and registers the number as a channel.
 *
 * Phones (iPhone Safari above all) only let a page open a window straight from a tap. So the
 * settings and Facebook's script are loaded when this dialog opens, and the tap calls FB.login
 * with nothing awaited first. If Meta's window still doesn't appear (pop-ups blocked), the dialog
 * says so after a few seconds and offers Try again / Cancel instead of waiting forever.
 */

type FbLogin = (cb: (r: { authResponse?: { code?: string } | null }) => void, opts: Record<string, unknown>) => void;
type FbSdk = { init: (o: Record<string, unknown>) => void; login: FbLogin };

declare global {
  interface Window {
    FB?: FbSdk;
    fbAsyncInit?: () => void;
  }
}

function loadSdk(appId: string, version: string): Promise<FbSdk> {
  return new Promise((resolve, reject) => {
    if (window.FB) {
      resolve(window.FB);
      return;
    }
    window.fbAsyncInit = () => {
      window.FB?.init({ appId, autoLogAppEvents: true, xfbml: false, version });
      if (window.FB) resolve(window.FB);
    };
    const s = document.createElement('script');
    s.src = 'https://connect.facebook.net/en_US/sdk.js';
    s.async = true;
    s.defer = true;
    s.crossOrigin = 'anonymous';
    s.onerror = () => reject(new Error("Couldn't load Facebook's sign-in."));
    document.body.appendChild(s);
  });
}

function errorText(e: unknown, fallback: string): string {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail;
  return typeof d === 'string' ? d : e instanceof Error ? plainError(e.message) : fallback;
}

export function WhatsAppConnect({
  onConnected,
  onClose,
}: {
  onConnected: (label: string) => void;
  onClose: () => void;
}) {
  const { isAdminUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [keepApp, setKeepApp] = useState(true);
  const [manual, setManual] = useState(false);
  const [waba, setWaba] = useState('');
  const [phone, setPhone] = useState('');
  const [token, setToken] = useState('');
  // Set once the number is connected: the screen then shows its status and waits for the first message.
  const [connected, setConnected] = useState<{ id: string; label: string } | null>(null);
  const [number, setNumber] = useState<WhatsAppNumber | null>(null);
  const session = useRef<{ waba_id?: string; phone_number_id?: string }>({});
  // Facebook's sign-in, ready before the tap (see the note at the top).
  const [fb, setFb] = useState<{ sdk: FbSdk; cfg: { config_id: string } } | null>(null);
  const [fbState, setFbState] = useState<'loading' | 'ready' | 'unavailable' | 'failed'>('loading');
  const [slow, setSlow] = useState(false); // Meta's window hasn't answered for a while
  const attempt = useRef(0); // the current try; a stale Meta answer is ignored
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let stop = false;
    (async () => {
      try {
        const cfg = await InboxService.whatsappConfig();
        if (!cfg.available) {
          if (!stop) setFbState('unavailable');
          return;
        }
        const sdk = await loadSdk(cfg.app_id, cfg.graph_version);
        if (!stop) {
          setFb({ sdk, cfg });
          setFbState('ready');
        }
      } catch {
        if (!stop) setFbState('failed');
      }
    })();
    return () => {
      stop = true;
    };
  }, []);

  // Meta's window answers within seconds once open. No answer at all usually means it never opened.
  useEffect(() => {
    if (!busy || manual) {
      setSlow(false);
      return;
    }
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, [busy, manual, tries]);

  useEffect(() => {
    function onMessage(ev: MessageEvent) {
      if (!/facebook\.com$/.test(new URL(ev.origin).hostname)) return;
      try {
        const data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
        if (data?.type === 'WA_EMBEDDED_SIGNUP' && data.data) {
          session.current = { waba_id: data.data.waba_id, phone_number_id: data.data.phone_number_id };
          if (data.event === 'CANCEL') {
            setError("You closed Meta's window before it finished. Click Continue with Facebook to try again.");
            setBusy(false);
          }
          if (data.event === 'ERROR') {
            setError(data.data.error_message || "Meta's window reported a problem. Please try again.");
            setBusy(false);
          }
        }
      } catch {
        /* not Meta's signup message */
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // After connecting: Meta's status for the number, refreshed until the first customer message lands.
  useEffect(() => {
    if (!connected) return;
    let stop = false;
    const load = async () => {
      try {
        const list = await InboxService.whatsappNumbers();
        if (!stop) setNumber(list.find((n) => n.external_account_id === connected.id) ?? list[0] ?? null);
      } catch {
        /* keep the last status; the next poll tries again */
      }
    };
    load();
    const t = setInterval(load, 5000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [connected]);

  async function finish(body: Record<string, unknown>) {
    const res = await InboxService.connectWhatsApp(body);
    setConnected({
      id: res.connected.external_account_id || String(body.phone_number_id || ''),
      label: res.connected.name || res.connected.display_phone_number,
    });
  }

  // Must stay synchronous up to FB.login: an await before it loses the tap and phones block the window.
  function start() {
    setError('');
    if (!fb) {
      setError(
        fbState === 'unavailable'
          ? "WhatsApp connection isn't available right now. Please try again later or contact support."
          : fbState === 'failed'
            ? "Couldn't load Facebook's sign-in. Check your connection, then close this window and open it again."
            : "Facebook's sign-in is still loading. Give it a moment and tap again."
      );
      return;
    }
    const mine = ++attempt.current;
    setTries((t) => t + 1);
    setSlow(false);
    setBusy(true);
    const { sdk: FB, cfg } = fb;
    try {
      FB.login(
        (r) => {
          if (mine !== attempt.current) return; // an attempt the user already gave up on
          const code = r.authResponse?.code;
          const { waba_id, phone_number_id } = session.current;
          if (!code || !waba_id || !phone_number_id) {
            setError((e) => e || "Meta's window closed before it finished. Click Continue with Facebook to try again.");
            setBusy(false);
            return;
          }
          finish({ code, waba_id, phone_number_id, coexistence: keepApp })
            .catch((e) => setError(errorText(e, "Couldn't connect that number. Please try again.")))
            .finally(() => setBusy(false));
        },
        {
          config_id: cfg.config_id,
          response_type: 'code',
          override_default_response_type: true,
          extras: {
            setup: {},
            sessionInfoVersion: '3',
            ...(keepApp ? { featureType: 'whatsapp_business_app_onboarding' } : {}),
          },
        }
      );
    } catch (e) {
      setError(errorText(e, "Couldn't open Meta's window. Allow pop-ups for this site and try again."));
      setBusy(false);
    }
  }

  // Give up on a window that never opened or was left open, so the dialog is never stuck.
  function stopWaiting() {
    attempt.current += 1;
    setBusy(false);
    setSlow(false);
  }

  async function connectById() {
    setBusy(true);
    setError('');
    try {
      await finish({
        waba_id: waba.trim(),
        phone_number_id: phone.trim(),
        access_token: token.trim(),
        coexistence: keepApp,
      });
    } catch (e) {
      setError(errorText(e, "Couldn't connect that number."));
    }
    setBusy(false);
  }

  function close() {
    if (busy && manual) return; // a direct connect is in flight
    if (busy) stopWaiting();
    if (connected) onConnected(connected.label);
    else onClose();
  }

  const input = {
    border: '1px solid rgba(0,0,0,.15)',
    borderRadius: 8,
    padding: '8px 10px',
    fontSize: 13,
    width: '100%',
    boxSizing: 'border-box' as const,
  };
  const green = '#25D366';
  const option = (on: boolean) => ({
    display: 'flex',
    gap: 10,
    alignItems: 'flex-start',
    textAlign: 'left' as const,
    width: '100%',
    padding: '10px 12px',
    borderRadius: 10,
    border: `1.5px solid ${on ? green : 'rgba(0,0,0,.12)'}`,
    background: on ? '#F1FCF5' : '#fff',
    cursor: busy ? 'default' : 'pointer',
    fontFamily: 'inherit',
  });
  const dot = (on: boolean) => ({
    width: 16,
    height: 16,
    borderRadius: 8,
    flexShrink: 0,
    marginTop: 1,
    border: `2px solid ${on ? green : '#C9C9C9'}`,
    boxShadow: on ? `inset 0 0 0 3px #fff, inset 0 0 0 8px ${green}` : 'none',
  });
  const LEVEL = { ok: '#1E9E54', warn: '#C77700', bad: '#C62828' };
  const arrived = !!number?.last_customer_message_at;

  return (
    <div
      onClick={close}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,.35)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#fff',
          borderRadius: 14,
          padding: 20,
          width: '100%',
          maxWidth: 440,
          maxHeight: '90vh',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        {connected ? (
          <>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#1a1a1a' }}>WhatsApp connected</div>
            <div
              style={{
                display: 'flex',
                gap: 10,
                alignItems: 'center',
                padding: '10px 12px',
                borderRadius: 10,
                background: '#F1FCF5',
              }}
            >
              <span style={{ fontSize: 18, color: green }}>✓</span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 13.5 }}>{number?.name || connected.label}</div>
                <div style={{ fontSize: 12, color: '#555' }}>
                  {number?.display_phone_number}
                  {number ? (number.coexistence ? ' · also in the WhatsApp Business app' : ' · Uri Social only') : ''}
                </div>
              </div>
            </div>
            {number?.status?.map((l) => (
              <div key={l.text} style={{ display: 'flex', gap: 8, fontSize: 12.5, color: '#333', lineHeight: 1.45 }}>
                <span
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: 4,
                    background: LEVEL[l.level],
                    marginTop: 6,
                    flexShrink: 0,
                  }}
                />
                {l.text}
              </div>
            ))}
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                border: `1px solid ${arrived ? green : 'rgba(0,0,0,.12)'}`,
                fontSize: 12.5,
                lineHeight: 1.5,
                color: '#333',
              }}
            >
              {arrived ? (
                <>
                  <b style={{ color: '#1E9E54' }}>✓ Messages are arriving in Onebox.</b> You&apos;re all set.
                </>
              ) : (
                <>
                  <b>Last step: check it works.</b> From another phone, send a WhatsApp message to{' '}
                  <b>{number?.display_phone_number || 'this number'}</b>. This box turns green when it reaches your
                  inbox (usually a few seconds).
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => onConnected(connected.label)}
              style={{
                background: green,
                color: '#fff',
                border: 'none',
                borderRadius: 10,
                padding: '11px 14px',
                fontWeight: 800,
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              {arrived ? 'Done' : "I'll test it later"}
            </button>
          </>
        ) : (
          <>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#1a1a1a' }}>Connect WhatsApp</div>
            <div style={{ fontSize: 12.5, color: '#555', lineHeight: 1.5 }}>
              Messages to your WhatsApp Business number will arrive in Onebox, and Jane can reply for you.
            </div>
            <div style={{ fontSize: 12.5, fontWeight: 700, color: '#1a1a1a' }}>How will you use this number?</div>
            <button type="button" disabled={busy} onClick={() => setKeepApp(true)} style={option(keepApp)}>
              <span style={dot(keepApp)} />
              <span>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#1a1a1a' }}>
                  Keep using the WhatsApp Business app too <span style={{ color: green }}>· Recommended</span>
                </span>
                <span style={{ display: 'block', fontSize: 12, color: '#666', lineHeight: 1.45, marginTop: 2 }}>
                  Reply from your phone or from Onebox. Needs the WhatsApp Business app (not regular WhatsApp) on the
                  phone with this number.
                </span>
              </span>
            </button>
            <button type="button" disabled={busy} onClick={() => setKeepApp(false)} style={option(!keepApp)}>
              <span style={dot(!keepApp)} />
              <span>
                <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#1a1a1a' }}>
                  Use this number only in Uri Social
                </span>
                <span style={{ display: 'block', fontSize: 12, color: '#666', lineHeight: 1.45, marginTop: 2 }}>
                  WhatsApp on the phone stops working for this number; all chats happen in Onebox. Best for a number
                  your team shares.
                </span>
              </span>
            </button>
            <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#555', lineHeight: 1.6 }}>
              <li>Log in with the Facebook account that manages your business.</li>
              <li>Choose your business and your WhatsApp number in Meta&apos;s window.</li>
              <li>Enter the code WhatsApp sends to that number.</li>
            </ol>
            {!manual ? (
              <>
                <button
                  type="button"
                  onClick={start}
                  disabled={busy || fbState === 'loading'}
                  style={{
                    background: green,
                    color: '#fff',
                    border: 'none',
                    borderRadius: 10,
                    padding: '11px 14px',
                    fontWeight: 800,
                    fontSize: 14,
                    cursor: busy || fbState === 'loading' ? 'default' : 'pointer',
                    opacity: busy || fbState === 'loading' ? 0.7 : 1,
                  }}
                >
                  {busy
                    ? 'Finish in the Meta window…'
                    : fbState === 'loading'
                      ? 'Getting Facebook ready…'
                      : 'Continue with Facebook'}
                </button>
                {busy && slow && (
                  <div
                    style={{
                      fontSize: 12.5,
                      color: '#555',
                      lineHeight: 1.5,
                      background: '#FFF8E6',
                      border: '1px solid #F3DFA6',
                      borderRadius: 10,
                      padding: '10px 12px',
                    }}
                  >
                    <b style={{ color: '#1a1a1a' }}>Don&apos;t see Meta&apos;s window?</b> Your browser may have blocked
                    it. On iPhone, turn off Settings → Safari → Block Pop-ups. Other phones: allow pop-ups for
                    urisocial.com. Then tap Try again.
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <button
                        type="button"
                        onClick={() => {
                          stopWaiting();
                          start();
                        }}
                        style={{
                          background: green,
                          color: '#fff',
                          border: 'none',
                          borderRadius: 8,
                          padding: '7px 12px',
                          fontWeight: 700,
                          fontSize: 12.5,
                          cursor: 'pointer',
                        }}
                      >
                        Try again
                      </button>
                      <button
                        type="button"
                        onClick={stopWaiting}
                        style={{
                          background: '#fff',
                          color: '#333',
                          border: '1px solid rgba(0,0,0,.15)',
                          borderRadius: 8,
                          padding: '7px 12px',
                          fontWeight: 700,
                          fontSize: 12.5,
                          cursor: 'pointer',
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <input
                  style={input}
                  placeholder="WhatsApp Business Account ID"
                  value={waba}
                  onChange={(e) => setWaba(e.target.value)}
                />
                <input
                  style={input}
                  placeholder="Phone number ID"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <input
                  style={input}
                  type="password"
                  placeholder="Access token (optional: URI's system token if empty)"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                />
                <button
                  type="button"
                  onClick={connectById}
                  disabled={busy || !waba.trim() || !phone.trim()}
                  style={{
                    background: green,
                    color: '#fff',
                    border: 'none',
                    borderRadius: 10,
                    padding: '10px 14px',
                    fontWeight: 800,
                    cursor: 'pointer',
                    opacity: busy || !waba.trim() || !phone.trim() ? 0.6 : 1,
                  }}
                >
                  {busy ? 'Connecting…' : 'Connect number'}
                </button>
              </>
            )}
            {error && <div style={{ fontSize: 12.5, color: '#C62828', lineHeight: 1.45 }}>{error}</div>}
            {isAdminUser && (
              <button
                type="button"
                onClick={() => setManual((m) => !m)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#888',
                  fontSize: 11.5,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                {manual
                  ? '← Back to Facebook sign-up'
                  : 'Admin: connect by ID (numbers in URI’s own business accounts)'}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

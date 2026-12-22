'use client';

import { useEffect, useState } from 'react';
import { OrdersService, type OrderUpdates as Updates } from '@/src/api/OrdersService';
import { Btn, Label, Muted, Pill, Toggle, apiError } from './ui';

const STATE = {
  approved: { label: 'Approved', fg: '#1B6B3A', bg: '#E7F7EE' },
  waiting: { label: 'Waiting for Meta', fg: '#8F5400', bg: '#FFF4E5' },
  not_sent: { label: 'Not sent yet', fg: '#5C5460', bg: '#F3F2EF' },
  refused: { label: 'Not approved', fg: '#C62828', bg: '#FDECEA' },
};

/** Order updates on WhatsApp after 24 hours: the owner sees every message, then sends them to Meta themselves. */
export default function OrderUpdates({ isMobile }: { isMobile: boolean }) {
  const [saved, setSaved] = useState<Updates | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    OrdersService.updates()
      .then(setSaved)
      .catch(() => {});
  }, []);
  if (!saved) return null;

  const send = async (on: boolean) => {
    setBusy(true);
    setError('');
    try {
      const next = await OrdersService.switchUpdates(on);
      setSaved(next);
      if (next.on === on) setOpen(false);
    } catch (e) {
      setError(apiError(e, "Couldn't save. Try again."));
    } finally {
      setBusy(false);
    }
  };
  const count = (state: keyof typeof STATE) => saved.updates.filter((u) => u.state === state).length;
  const unsent = count('not_sent');
  const flip = (on: boolean) => (on ? (unsent ? setOpen(true) : send(true)) : saved.on ? send(false) : setOpen(false));
  const problem = error || saved.problem;

  return (
    <div style={{ border: '1px solid #EFE8EC', borderRadius: 10, padding: isMobile ? 10 : 12, marginTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <Label>Order updates on WhatsApp</Label>
        {saved.connected && (
          <span style={{ marginLeft: 'auto', display: 'flex' }}>
            <Toggle
              on={saved.on || open}
              onChange={saved.can_edit && !busy ? flip : undefined}
              label="Send order updates after 24 hours"
            />
          </span>
        )}
      </div>
      <Muted style={{ marginTop: 3 }}>
        Updates always go out while the chat is active. Once a customer hasn’t written for 24 hours, WhatsApp only
        delivers messages Meta has approved. Turn this on to keep customers updated then too. Instagram and Messenger
        buyers can ask for these on WhatsApp instead.
        {saved.connected ? ' Meta may charge your WhatsApp account for these messages.' : ' Connect WhatsApp first.'}
      </Muted>
      {saved.connected && (saved.on || open) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 8, fontSize: 12.5 }}>
          <span>
            {[
              count('approved') && `${count('approved')} approved`,
              count('waiting') && `${count('waiting')} waiting for Meta`,
              count('refused') && `${count('refused')} not approved`,
              unsent && `${unsent} not sent yet`,
            ]
              .filter(Boolean)
              .join(', ')}
          </span>
          {saved.on && (
            <Btn kind="ghost" style={{ height: 26, padding: '0 6px' }} onClick={() => setOpen(!open)}>
              {open ? 'Hide messages' : 'See messages'}
            </Btn>
          )}
        </div>
      )}
      {saved.connected && open && (
        <>
          <div style={{ marginTop: 6 }}>
            {saved.updates.map((u) => (
              <div
                key={u.key}
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  padding: '6px 0',
                  borderTop: '1px solid #F7F2F5',
                  fontSize: 12.5,
                }}
              >
                <span>{u.text}</span>
                <Pill fg={STATE[u.state].fg} bg={STATE[u.state].bg} style={{ flexShrink: 0 }}>
                  {STATE[u.state].label}
                </Pill>
              </div>
            ))}
          </div>
          {unsent > 0 && saved.can_edit && (
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <Btn onClick={() => send(true)} disabled={busy}>
                {busy ? 'Sending…' : 'Send to Meta for approval'}
              </Btn>
              <Btn kind="outline" onClick={() => setOpen(false)} disabled={busy}>
                Cancel
              </Btn>
            </div>
          )}
        </>
      )}
      {problem && (
        <div role="alert" style={{ color: '#C62828', fontSize: 12.5, marginTop: 8 }}>
          {problem}
        </div>
      )}
    </div>
  );
}

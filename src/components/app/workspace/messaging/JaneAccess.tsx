'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import {
  InboxService,
  type DeskPrefs,
  type JaneRepliesTo,
  type KnownPerson,
  type PersonToPick,
} from '@/src/api/InboxService';
import { MSG_FONT, MSG_MUTED, MSG_PINK } from './MessagingHeader';
import { Btn, Field, Label, Muted, Toggle, apiError } from './ui';

const PERSONAL = 'personal';
// Jane stays out of these two by default: Personal always (she can't be turned on), Team until the
// business turns her on. Existing Customers / Clients and every other label get Jane unless turned off.
const TEAM = 'team';

const WHO: { id: JaneRepliesTo; title: string; text: string }[] = [
  { id: 'everyone', title: 'Everyone', text: 'Anyone who writes, unless their label says otherwise.' },
  {
    id: 'new_people',
    title: 'Only new people and ad leads',
    text: 'Jane leaves out your saved WhatsApp contacts and anyone you or your team have chatted with.',
  },
  { id: 'ads_only', title: 'Only people who come from an ad', text: 'Everyone else is left for you to answer.' },
];

function Section({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div style={{ borderTop: '1px solid #F1EBEE', marginTop: 20, paddingTop: 16 }}>
      <Label>{title}</Label>
      <Muted style={{ marginTop: 2 }}>{sub}</Muted>
      <div style={{ marginTop: 10 }}>{children}</div>
    </div>
  );
}

/** Settings › Tags: who Jane may reply to, which labels keep her out, and people to label
 *  before they write. A label always wins over the choice of who she replies to. */
export default function JaneAccess({ tags }: { tags: string[] }) {
  const [prefs, setPrefs] = useState<DeskPrefs | null>(null);
  const [people, setPeople] = useState<KnownPerson[]>([]);
  const [contacts, setContacts] = useState(0);
  const [draft, setDraft] = useState('');
  const [label, setLabel] = useState('Personal');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pickQ, setPickQ] = useState('');
  const [toPick, setToPick] = useState<PersonToPick[] | null>(null);
  const [picked, setPicked] = useState<Record<string, PersonToPick>>({});
  const [typing, setTyping] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      InboxService.listPeopleToPick(pickQ)
        .then((r) => setToPick(r.people))
        .catch(() => setToPick([]));
    }, 250);
    return () => clearTimeout(t);
  }, [pickQ, people]);

  useEffect(() => {
    InboxService.getDeskPrefs()
      .then(setPrefs)
      .catch(() => setError("Couldn't load these settings."));
    InboxService.listPeople()
      .then((r) => {
        setPeople(r.people);
        setContacts(r.phone_contacts);
      })
      .catch(() => undefined);
  }, []);

  if (!prefs) return <Muted style={{ marginTop: 16 }}>{error || 'Loading…'}</Muted>;

  const save = async (change: Partial<DeskPrefs>) => {
    const before = prefs;
    setPrefs({ ...prefs, ...change });
    try {
      setPrefs(await InboxService.saveDeskPrefs(change));
      setError('');
    } catch (e) {
      setPrefs(before);
      setError(apiError(e, "Couldn't save that."));
    }
  };
  const janeOn = (t: string) => {
    const key = t.toLowerCase();
    if (key === PERSONAL) return false;
    const rule = prefs.label_rules.find((r) => r.label.toLowerCase() === key);
    return rule ? rule.jane : key !== TEAM;
  };
  const setJane = (t: string, jane: boolean) =>
    save({
      label_rules: [...prefs.label_rules.filter((r) => r.label.toLowerCase() !== t.toLowerCase()), { label: t, jane }],
    });
  const pickedList = Object.values(picked);
  const toggle = (p: PersonToPick) =>
    setPicked((cur) => {
      const next = { ...cur };
      if (next[p.phone]) delete next[p.phone];
      else next[p.phone] = p;
      return next;
    });
  const add = async () => {
    setBusy(true);
    try {
      const picks = pickedList.map((p) => ({ phone: p.phone, name: p.name }));
      setPeople((await InboxService.addPeople(typing ? draft : '', label, picks)).people);
      setDraft('');
      setPicked({});
      setError('');
    } catch (e) {
      setError(apiError(e, "Couldn't add those numbers."));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (phone: string) => {
    try {
      setPeople((await InboxService.removePerson(phone)).people);
      setError('');
    } catch (e) {
      setError(apiError(e, "Couldn't remove that number."));
    }
  };
  const labels = tags.some((t) => t.toLowerCase() === PERSONAL) ? tags : ['Personal', ...tags];

  return (
    <div style={{ maxWidth: 620 }}>
      <Section
        title="Who Jane replies to"
        sub="Useful when you also use this number for your own chats. Comments on your posts are not affected."
      >
        <div role="radiogroup" aria-label="Who Jane replies to" style={{ display: 'grid', gap: 8 }}>
          {WHO.map((w) => {
            const on = prefs.jane_replies_to === w.id;
            return (
              <button
                key={w.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => !on && save({ jane_replies_to: w.id })}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  textAlign: 'left',
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: `1px solid ${on ? MSG_PINK : '#ECE6EA'}`,
                  background: on ? '#FFF7FA' : '#fff',
                  fontFamily: MSG_FONT,
                  cursor: 'pointer',
                }}
              >
                <span
                  style={{
                    width: 14,
                    height: 14,
                    marginTop: 2,
                    borderRadius: '50%',
                    border: on ? `4px solid ${MSG_PINK}` : '1.5px solid #CFC6CC',
                    boxSizing: 'border-box',
                    flexShrink: 0,
                  }}
                />
                <span>
                  <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: '#2A2230' }}>{w.title}</span>
                  <span style={{ display: 'block', fontSize: 12, color: MSG_MUTED, marginTop: 1, lineHeight: 1.45 }}>
                    {w.text}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        {prefs.jane_replies_to === 'new_people' && (
          <Muted style={{ marginTop: 8 }}>
            {contacts > 0
              ? `Jane knows ${contacts.toLocaleString()} ${contacts === 1 ? 'person' : 'people'} from your WhatsApp.`
              : 'Your phone has not shared its WhatsApp contacts yet. Until it does, add people you know below.'}
          </Muted>
        )}
      </Section>

      <Section title="Labels and Jane" sub="When a label is off, Jane never replies in a chat that has it.">
        <div style={{ border: '1px solid #F1EBEE', borderRadius: 10 }}>
          {labels.map((t, i) => {
            const locked = t.toLowerCase() === PERSONAL;
            const on = janeOn(t);
            return (
              <div
                key={t}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '9px 12px',
                  borderTop: i ? '1px solid #F6F1F4' : 'none',
                }}
              >
                <span style={{ flex: 1, fontSize: 12.5, fontWeight: 500, color: '#2A2230' }}>{t}</span>
                <span style={{ fontSize: 12, color: MSG_MUTED }}>
                  {locked ? 'Always off' : on ? 'Jane replies' : 'Jane stays out'}
                </span>
                {!locked && <Toggle on={on} onChange={(v) => setJane(t, v)} label={`Jane replies to ${t}`} />}
              </div>
            );
          })}
        </div>
      </Section>

      <Section
        title="Label people"
        sub="Tick people who have chatted with you or are in your phone, choose a label and tap Add. Jane follows that label from their next message."
      >
        <div style={{ position: 'relative' }}>
          <Search
            size={14}
            style={{ position: 'absolute', left: 10, top: 10, color: MSG_MUTED, pointerEvents: 'none' }}
          />
          <Field value={pickQ} onChange={setPickQ} placeholder="Search by name or number" style={{ paddingLeft: 30 }} />
        </div>
        <div style={{ border: '1px solid #F1EBEE', borderRadius: 10, marginTop: 8, maxHeight: 280, overflowY: 'auto' }}>
          {toPick === null && <Muted style={{ padding: '10px 12px' }}>Loading…</Muted>}
          {toPick?.length === 0 && (
            <Muted style={{ padding: '10px 12px' }}>
              {pickQ
                ? 'Nobody matches. Type their number below instead.'
                : 'Nobody yet. People appear here once they chat with your WhatsApp number, or once your phone shares its contacts.'}
            </Muted>
          )}
          {toPick?.map((p, i) => {
            const on = !!picked[p.phone];
            const current = p.label || p.tags[0] || '';
            return (
              <label
                key={p.phone}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 12px',
                  borderTop: i ? '1px solid #F6F1F4' : 'none',
                  fontSize: 12.5,
                  color: '#2A2230',
                  cursor: 'pointer',
                  background: on ? '#FFF5FA' : undefined,
                }}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => toggle(p)}
                  style={{ accentColor: MSG_PINK, width: 15, height: 15, margin: 0 }}
                />
                <span style={{ flex: 1, minWidth: 0 }}>
                  {p.name && <b style={{ fontWeight: 600 }}>{p.name} </b>}
                  <span style={{ color: p.name ? MSG_MUTED : undefined }}>+{p.phone}</span>
                  <span style={{ display: 'block', fontSize: 11, color: MSG_MUTED, marginTop: 1 }}>
                    {p.chatted_here ? 'Chatted with you here' : 'In your phone'}
                  </span>
                </span>
                {current && <span style={{ fontSize: 12, color: MSG_MUTED }}>{current}</span>}
              </label>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setTyping((v) => !v)}
          style={{
            border: 'none',
            background: 'none',
            padding: 0,
            marginTop: 8,
            fontSize: 12,
            color: MSG_PINK,
            cursor: 'pointer',
            fontFamily: MSG_FONT,
          }}
        >
          {typing ? 'Hide' : "Someone who hasn't messaged yet? Type their number"}
        </button>
        {typing && (
          <div style={{ marginTop: 6 }}>
            <Field
              value={draft}
              onChange={setDraft}
              multiline
              placeholder={'One per line, for example:\nGloria 0803 123 4567\nNaomi +234 803 000 1111'}
            />
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <select
            aria-label="Label for these people"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            style={{
              flex: 1,
              minWidth: 0,
              height: 34,
              border: '1px solid #ECE6EA',
              borderRadius: 9,
              padding: '0 9px',
              fontSize: 12.5,
              fontFamily: MSG_FONT,
              background: '#fff',
              color: '#2A2230',
            }}
          >
            {labels.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <Btn onClick={add} disabled={busy || (!pickedList.length && !(typing && draft.trim()))}>
            {pickedList.length ? `Add ${pickedList.length} as ${label}` : 'Add'}
          </Btn>
        </div>
        {people.length > 0 && <Label style={{ marginTop: 14 }}>Already labelled</Label>}
        {people.length > 0 && (
          <div
            style={{ border: '1px solid #F1EBEE', borderRadius: 10, marginTop: 10, maxHeight: 260, overflowY: 'auto' }}
          >
            {people.map((p, i) => (
              <div
                key={p.phone}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 12px',
                  borderTop: i ? '1px solid #F6F1F4' : 'none',
                  fontSize: 12.5,
                  color: '#2A2230',
                }}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  {p.name && <b style={{ fontWeight: 600 }}>{p.name} </b>}
                  <span style={{ color: p.name ? MSG_MUTED : undefined }}>+{p.phone}</span>
                </span>
                <span style={{ fontSize: 12, color: MSG_MUTED }}>{p.label}</span>
                <button
                  type="button"
                  aria-label={`Remove ${p.name || p.phone}`}
                  onClick={() => remove(p.phone)}
                  style={{
                    border: 'none',
                    background: 'none',
                    padding: 2,
                    cursor: 'pointer',
                    color: '#8A8290',
                    display: 'flex',
                  }}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </Section>
      {error && <Muted style={{ color: '#C62828', marginTop: 10 }}>{error}</Muted>}
    </div>
  );
}

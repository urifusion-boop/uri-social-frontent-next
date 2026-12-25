'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  BookOpenCheck,
  Bot,
  Brain,
  Clock,
  ListChecks,
  Megaphone,
  MessageCircle,
  Pencil,
  Siren,
  Trash2,
} from 'lucide-react';
import {
  InboxService,
  type ConversationRule,
  type ConversationRuleLimits,
  type InboxAgentSettings,
  type InboxHoursNow,
  type InboxConversationDTO,
  type InboxKnowledgeEntry,
  type InboxKnowledgeGap,
  type InboxLinkKind,
  type InboxSiteKnowledge,
} from '@/src/api/InboxService';
import { AutomationRules } from './AutomationRules';
import { ConversationRules } from './ConversationRules';
import { MSG_MUTED } from './MessagingHeader';
import { Box, Btn, Col, Field, Label, Muted, Pane, Pill, Title, Toggle, apiError } from './ui';
import { Modal } from './catalogUi';

type AutomationId = 'dm' | 'comments' | 'away' | 'faq' | 'rules' | 'alerts' | 'ad_welcome' | 'knowledge';

// The links Jane may share, in the order owners usually have them.
const LINK_FIELDS: { kind: InboxLinkKind; label: string; placeholder: string }[] = [
  { kind: 'signup', label: 'Sign-up', placeholder: 'https://yourbusiness.com/signup' },
  { kind: 'shop', label: 'Shop', placeholder: 'https://yourbusiness.com/shop' },
  { kind: 'booking', label: 'Booking', placeholder: 'https://yourbusiness.com/book' },
  { kind: 'pricing', label: 'Pricing', placeholder: 'https://yourbusiness.com/pricing' },
  { kind: 'menu', label: 'Menu', placeholder: 'https://yourbusiness.com/menu' },
  { kind: 'whatsapp', label: 'WhatsApp', placeholder: 'https://wa.me/234...' },
];

function siteLine(k: InboxSiteKnowledge | null): string {
  if (!k) return '';
  if (!k.website) return 'No website in your Brand Playbook';
  if (k.status === 'reading') return 'Reading your website…';
  if (k.status === 'failed') return `Couldn't read ${k.website}${k.error ? `: ${k.error}` : ''}`;
  if (k.status === 'ready')
    return `Read ${k.pages} page${k.pages === 1 ? '' : 's'} of ${k.website}${
      k.read_at ? ` · ${new Date(k.read_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : ''
    }`;
  return `Jane reads ${k.website} with the next message`;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES: Record<string, string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
};
// Always sent to a person, whatever the settings (the agent's own exclusions).
// After someone on the team replies, how long Jane stays out of that chat (the backend allows 5 to 1440).
const STEP_BACK_CHOICES: [number, string][] = [
  [5, '5 minutes'],
  [15, '15 minutes'],
  [30, '30 minutes'],
  [60, '1 hour'],
  [120, '2 hours'],
  [240, '4 hours'],
  [720, '12 hours'],
  [1440, '24 hours'],
];

const NEVER_AUTOMATED = ['Payment disputes', 'Refunds', 'Safety concerns', 'Legal threats', 'Ambiguous stock or price'];

/** Turning a channel on turns auto-replies on; turning the last one off turns them off. */
function withChannel(s: InboxAgentSettings, channel: 'dm' | 'comment', on: boolean): InboxAgentSettings {
  const channels = { ...s.auto_reply_channels, [channel]: on };
  return {
    ...s,
    auto_reply_channels: channels,
    auto_reply_enabled: on ? true : s.auto_reply_enabled && (channels.dm || channels.comment),
  };
}

function fmtTime(t: string): string {
  const [h, m] = t.split(':').map(Number);
  const ap = h >= 12 ? 'pm' : 'am';
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''}${ap}`;
}

function hoursText(open: string, close: string): string {
  return open === '00:00' && (close === '23:59' || close === '00:00')
    ? 'all day'
    : `${fmtTime(open)}–${fmtTime(close)}`;
}

const TONE = {
  pink: { bg: '#FDEEF4', fg: '#D0145C' },
  amber: { bg: '#FFF4E5', fg: '#B26A00' },
  blue: { bg: '#EAF2FF', fg: '#2563EB' },
  green: { bg: '#E7F7EE', fg: '#15803D' },
  red: { bg: '#FDECEA', fg: '#C62828' },
  grey: { bg: '#F3F2EF', fg: '#777' },
};

export default function AutomationsPage({ isMobile }: { isMobile: boolean }) {
  const [settings, setSettings] = useState<InboxAgentSettings | null>(null);
  const [faqs, setFaqs] = useState<InboxKnowledgeEntry[]>([]);
  const [convs, setConvs] = useState<InboxConversationDTO[]>([]);
  const [selected, setSelected] = useState<AutomationId>('away');
  // Phones: a tapped card opens its settings in a bottom sheet. Desktop keeps the side panel.
  const [sheetOpen, setSheetOpen] = useState(false);
  const openCard = (id: AutomationId) => {
    setSelected(id);
    if (isMobile) setSheetOpen(true);
  };
  const showSheet = isMobile && sheetOpen;
  useEffect(() => {
    if (!showSheet) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSheetOpen(false);
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [showSheet]);
  const [draft, setDraft] = useState<InboxAgentSettings | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');
  // The answer being edited, in a pop-up: editing it in the add form further down the panel
  // left people pressing the pencil with nothing visibly happening.
  const [faqEdit, setFaqEdit] = useState<{ id: string; question: string; answer: string } | null>(null);
  const [faqEditSaving, setFaqEditSaving] = useState(false);
  // The FAQ waiting for "Delete this answer?" to be confirmed.
  const [faqDelete, setFaqDelete] = useState<InboxKnowledgeEntry | null>(null);
  const [faqDeleting, setFaqDeleting] = useState(false);
  const [emails, setEmails] = useState('');
  const [gaps, setGaps] = useState<InboxKnowledgeGap[]>([]);
  const [site, setSite] = useState<InboxSiteKnowledge | null>(null);
  const [names, setNames] = useState('');
  const [rules, setRules] = useState<ConversationRule[]>([]);
  const [ruleLimits, setRuleLimits] = useState<ConversationRuleLimits>({ max: 30, max_length: 300 });
  const [hoursNow, setHoursNow] = useState<InboxHoursNow | null>(null);
  const loadHoursNow = () =>
    InboxService.getHoursNow()
      .then((r) => setHoursNow(r.hoursNow))
      .catch(() => undefined);

  useEffect(() => {
    Promise.all([InboxService.getAgentSettings(), InboxService.listKnowledge()])
      .then(([s, k]) => {
        setSettings(s);
        setDraft(s);
        setFaqs(k);
        setEmails((s.alert_emails ?? []).join(', '));
        setNames((s.assistant_names ?? []).join(', '));
      })
      .catch(() => setError("Couldn't load your automations."));
    loadHoursNow();
    InboxService.listKnowledgeGaps()
      .then(setGaps)
      .catch(() => undefined);
    InboxService.getSiteKnowledge()
      .then(setSite)
      .catch(() => undefined);
    InboxService.listConversationRules()
      .then((r) => {
        setRules(r.rules);
        setRuleLimits(r.limits);
      })
      .catch(() => undefined);
    InboxService.listConversations({ limit: 200 })
      .then(setConvs)
      .catch(() => undefined);
  }, []);

  const save = async (next: InboxAgentSettings, okMessage = 'Saved') => {
    setStatus('Saving…');
    try {
      const saved = await InboxService.saveAgentSettings(next);
      setSettings(saved);
      setDraft(saved);
      setStatus(okMessage);
      loadHoursNow();
    } catch (e) {
      setStatus('');
      setError(apiError(e, "Couldn't save."));
    }
  };

  const handedToYou = useMemo(() => convs.filter((c) => c.needs_human && c.status !== 'resolved').length, [convs]);

  if (!settings || !draft)
    return (
      <div style={{ padding: 28 }}>
        <Muted>{error || 'Loading…'}</Muted>
      </div>
    );

  const away = settings.away_message ?? { enabled: false, text: '' };
  const welcome = settings.ad_lead_welcome ?? { enabled: false, text: '' };
  const hours = settings.business_hours;
  const openDays = DAYS.filter((d) => hours.days[d]);
  // A day with its own hours makes the shared open–close wrong for that day, so don't quote it then.
  const ownHours = openDays.some((d) => hours.day_hours?.[d]);
  const hoursLine =
    openDays.length === 0
      ? 'Always closed'
      : `${openDays.length === 7 ? 'Every day' : `${openDays[0]}–${openDays[openDays.length - 1]}`}, ${
          ownHours ? 'hours vary by day' : hoursText(hours.open, hours.close)
        }`;
  // Edits on a panel only count once saved: say so, so a new closing time isn't left unsaved.
  const unsaved = JSON.stringify(draft) !== JSON.stringify(settings);

  const cards: {
    id: AutomationId;
    icon: ReactNode;
    tone: keyof typeof TONE;
    title: string;
    desc: string;
    state: string;
    on: boolean;
    meta: string;
    toggle?: (v: boolean) => void;
  }[] = [
    {
      id: 'dm',
      icon: <Bot size={17} />,
      tone: 'pink',
      title: 'Auto-reply to DMs',
      desc: 'Jane answers direct messages by herself, in your brand voice, when she is sure.',
      on: settings.auto_reply_enabled && settings.auto_reply_channels.dm,
      state: settings.auto_reply_enabled && settings.auto_reply_channels.dm ? 'Auto-send' : 'Off',
      meta: `Sure at ${settings.confidence_threshold}%+`,
      toggle: (v) => save(withChannel(draft, 'dm', v)),
    },
    {
      id: 'comments',
      icon: <MessageCircle size={17} />,
      tone: 'amber',
      title: 'Reply to comments',
      desc: 'Jane drafts replies to public comments for you to approve, or sends them herself.',
      on: settings.auto_reply_enabled && settings.auto_reply_channels.comment,
      state: settings.auto_reply_enabled && settings.auto_reply_channels.comment ? 'Auto-send' : 'Draft only',
      meta: 'Public replies',
      toggle: (v) => save(withChannel(draft, 'comment', v)),
    },
    {
      id: 'away',
      icon: <Clock size={17} />,
      tone: 'blue',
      title: 'Away message',
      desc: 'Sent outside business hours, so no one waits in silence.',
      on: away.enabled,
      state: away.enabled ? 'Out of hours' : 'Off',
      meta: hoursLine,
      toggle: (v) => save({ ...draft, away_message: { ...(draft.away_message ?? away), enabled: v } }),
    },
    {
      id: 'faq',
      icon: <BookOpenCheck size={17} />,
      tone: 'green',
      title: 'FAQ answers',
      desc: "Your own answers, and the questions Jane couldn't answer yet.",
      on: faqs.some((f) => f.approved),
      state: `${faqs.length} answer${faqs.length === 1 ? '' : 's'}`,
      meta: `${faqs.filter((f) => f.approved).length} approved`,
    },
    {
      id: 'rules',
      icon: <ListChecks size={17} />,
      tone: 'pink',
      title: 'Conversation rules',
      desc: 'Tell Jane how to handle situations, in your own words: pricing, objections, ad leads.',
      on: rules.some((r) => r.enabled),
      state: rules.length ? `${rules.filter((r) => r.enabled).length} on` : 'None yet',
      meta: (settings.goal_enabled ?? true) && settings.goal ? 'Goal on' : 'No goal',
    },
    {
      id: 'knowledge',
      icon: <Brain size={17} />,
      tone: 'blue',
      title: 'What Jane knows',
      desc: 'Your website, links, product names and sales goal, so Jane answers like your team.',
      on: site?.status === 'ready' || Object.keys(settings.links ?? {}).length > 0,
      state: site?.status === 'ready' ? 'Website read' : site?.website ? 'Website not read' : 'Add your website',
      meta: `${Object.keys(settings.links ?? {}).length} link${Object.keys(settings.links ?? {}).length === 1 ? '' : 's'}${
        gaps.length ? ` · ${gaps.length} to answer` : ''
      }`,
    },
    {
      id: 'alerts',
      icon: <Siren size={17} />,
      tone: 'red',
      title: 'Escalation alerts',
      desc: 'When a customer is waiting for a person, you are emailed and sent a WhatsApp.',
      on: true,
      state: 'Alerts on',
      meta: `${(settings.alert_emails ?? []).length + 1} recipient${settings.alert_emails?.length ? 's' : ''}`,
    },
    {
      id: 'ad_welcome',
      icon: <Megaphone size={17} />,
      tone: welcome.enabled ? 'pink' : 'grey',
      title: 'Ad lead welcome',
      desc: 'First reply to people who message you from your ads.',
      on: welcome.enabled,
      state: welcome.enabled ? 'On' : 'Off',
      meta: welcome.enabled ? 'Sent once per lead' : 'Not set up',
      toggle: (v) => save({ ...draft, ad_lead_welcome: { ...(draft.ad_lead_welcome ?? welcome), enabled: v } }),
    },
  ];

  const sel = cards.find((c) => c.id === selected)!;
  const setDraftHours = (h: Partial<InboxAgentSettings['business_hours']>) =>
    setDraft({ ...draft, business_hours: { ...draft.business_hours, ...h } });

  const saveFaq = async () => {
    if (!faqQ.trim() || !faqA.trim()) return;
    try {
      const id = await InboxService.createKnowledge({ question: faqQ.trim(), answer: faqA.trim(), approved: true });
      setFaqs([...faqs, { id, question: faqQ.trim(), answer: faqA.trim(), approved: true }]);
      setFaqQ('');
      setFaqA('');
      setStatus('Saved');
    } catch (e) {
      setError(apiError(e, "Couldn't save the answer."));
    }
  };

  const saveFaqEdit = async () => {
    if (!faqEdit || !faqEdit.question.trim() || !faqEdit.answer.trim()) return;
    const entry = faqs.find((f) => f.id === faqEdit.id);
    if (!entry) return;
    const question = faqEdit.question.trim();
    const answer = faqEdit.answer.trim();
    setFaqEditSaving(true);
    try {
      await InboxService.updateKnowledge({ ...entry, question, answer });
      setFaqs(faqs.map((f) => (f.id === faqEdit.id ? { ...f, question, answer } : f)));
      setFaqEdit(null);
      setStatus('Saved');
    } catch (e) {
      setError(apiError(e, "Couldn't save the answer."));
    } finally {
      setFaqEditSaving(false);
    }
  };

  const detailHead = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 9,
            background: TONE[sel.tone].bg,
            color: TONE[sel.tone].fg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {sel.icon}
        </div>
        <Title sub={sel.meta}>{sel.title}</Title>
      </div>
      {sel.toggle && <Toggle on={sel.on} onChange={sel.toggle} label={sel.title} />}
    </div>
  );

  const detail = (
    <>
      {detailHead}
      {selected === 'dm' && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
            <div>
              <Label>Auto-replies</Label>
              <Muted>Off — nothing sends itself; Jane only drafts.</Muted>
            </div>
            <Toggle on={draft.auto_reply_enabled} onChange={(v) => setDraft({ ...draft, auto_reply_enabled: v })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
            <Label>How sure Jane must be</Label>
            <span style={{ color: '#D0145C', fontWeight: 700, fontSize: 13 }}>{draft.confidence_threshold}%</span>
          </div>
          <input
            type="range"
            min={50}
            max={99}
            value={draft.confidence_threshold}
            onChange={(e) => setDraft({ ...draft, confidence_threshold: Number(e.target.value) })}
            style={{ width: '100%', accentColor: '#E0156B', marginTop: 6 }}
          />
          <Muted>Below this, a reply is drafted for you to check instead of sent.</Muted>
          <div
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 16 }}
          >
            <Label>When your team replies, Jane steps back for</Label>
            <select
              aria-label="How long Jane steps back after your team replies"
              value={draft.step_back_minutes ?? 30}
              onChange={(e) => setDraft({ ...draft, step_back_minutes: Number(e.target.value) })}
              style={{
                border: '1px solid #ECE6EA',
                borderRadius: 7,
                padding: '5px 8px',
                fontSize: 12.5,
                fontWeight: 600,
                fontFamily: 'inherit',
                color: '#2A2230',
                background: '#fff',
                flexShrink: 0,
              }}
            >
              {STEP_BACK_CHOICES.map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
              {!STEP_BACK_CHOICES.some(([v]) => v === (draft.step_back_minutes ?? 30)) && (
                <option value={draft.step_back_minutes}>{draft.step_back_minutes} minutes</option>
              )}
            </select>
          </div>
          <Muted>
            She stays out of that chat while you&apos;re talking, then picks it up again by herself. Let Jane continue
            in the chat hands it back sooner.
          </Muted>
          <Label style={{ marginTop: 16 }}>Always sent to you, never automated</Label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
            {NEVER_AUTOMATED.map((t) => (
              <Pill key={t} fg="#5C5460" bg="#F3F2EF">
                {t}
              </Pill>
            ))}
          </div>
          <Btn style={{ marginTop: 16 }} onClick={() => save(draft)}>
            Save changes
          </Btn>
        </>
      )}
      {selected === 'comments' && (
        <>
          <Muted style={{ marginTop: 14 }}>
            Comments are public: everyone on the post sees the reply. With this off, Jane drafts a reply on each comment
            and it waits in your inbox for you to send.
          </Muted>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
            <Label>Let Jane send comment replies herself</Label>
            <Toggle
              on={draft.auto_reply_channels.comment}
              onChange={(v) => setDraft(withChannel(draft, 'comment', v))}
            />
          </div>
          <Btn style={{ marginTop: 16 }} onClick={() => save(draft)}>
            Save changes
          </Btn>
        </>
      )}
      {selected === 'away' && (
        <>
          <Label style={{ marginTop: 16 }}>Business hours · {draft.business_hours.timezone.replace('_', ' ')}</Label>
          <Muted style={{ marginTop: 4 }}>
            {hoursNow && (
              <strong style={{ color: hoursNow.open ? '#15803D' : '#6B4FA8' }}>
                {hoursNow.open ? 'Open now' : 'Closed now'}
                {hoursNow.changes_at && hoursNow.changes_at !== '23:59'
                  ? ` · ${hoursNow.open ? 'closes' : 'opens'} ${fmtTime(hoursNow.changes_at)} ${
                      hoursNow.changes_day === 'today' || hoursNow.changes_day === 'tomorrow'
                        ? hoursNow.changes_day
                        : `on ${hoursNow.changes_day}`
                    }`
                  : ''}
                .{' '}
              </strong>
            )}
            Outside these hours Jane doesn&apos;t reply by herself: messages wait for you in the inbox.
          </Muted>
          <div style={{ marginTop: 6 }}>
            {DAYS.map((d) => {
              const on = draft.business_hours.days[d];
              const own = draft.business_hours.day_hours?.[d];
              const open = own?.open ?? draft.business_hours.open;
              const close = own?.close ?? draft.business_hours.close;
              const setDay = (o: string, c: string) => {
                const dh = { ...(draft.business_hours.day_hours ?? {}) };
                if (o === draft.business_hours.open && c === draft.business_hours.close) delete dh[d];
                else dh[d] = { open: o, close: c };
                setDraftHours({ day_hours: dh });
              };
              return (
                <div
                  key={d}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '4px 0',
                    fontSize: 12.5,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Toggle
                      on={on}
                      onChange={(v) => setDraftHours({ days: { ...draft.business_hours.days, [d]: v } })}
                      label={DAY_NAMES[d]}
                    />
                    <span style={{ width: 78 }}>{DAY_NAMES[d]}</span>
                  </div>
                  {on ? (
                    <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <input
                        type="time"
                        value={open}
                        onChange={(e) => setDay(e.target.value, close)}
                        style={{
                          border: '1px solid #ECE6EA',
                          borderRadius: 7,
                          fontSize: 12,
                          padding: '3px 4px',
                          width: 78,
                          fontFamily: 'inherit',
                        }}
                      />
                      –
                      <input
                        type="time"
                        value={close}
                        onChange={(e) => setDay(open, e.target.value)}
                        style={{
                          border: '1px solid #ECE6EA',
                          borderRadius: 7,
                          fontSize: 12,
                          padding: '3px 4px',
                          width: 78,
                          fontFamily: 'inherit',
                        }}
                      />
                    </span>
                  ) : (
                    <span style={{ color: MSG_MUTED }}>Closed</span>
                  )}
                </div>
              );
            })}
          </div>
          {/* One change for every open day: changing one row only changes that day. */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, fontSize: 12.5 }}>
            <span style={{ color: MSG_MUTED }}>Same hours every open day:</span>
            {(['open', 'close'] as const).map((k, i) => (
              <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                {i === 1 && '–'}
                <input
                  type="time"
                  aria-label={k === 'open' ? 'Opening time for every open day' : 'Closing time for every open day'}
                  value={draft.business_hours[k]}
                  onChange={(e) => e.target.value && setDraftHours({ [k]: e.target.value, day_hours: {} })}
                  style={{
                    border: '1px solid #ECE6EA',
                    borderRadius: 7,
                    fontSize: 12,
                    padding: '3px 4px',
                    width: 78,
                    fontFamily: 'inherit',
                  }}
                />
              </span>
            ))}
          </div>
          <Label style={{ marginTop: 12 }}>Message sent out of hours</Label>
          <Field
            multiline
            value={draft.away_message?.text ?? ''}
            onChange={(v) =>
              setDraft({ ...draft, away_message: { enabled: draft.away_message?.enabled ?? false, text: v } })
            }
            style={{ marginTop: 6 }}
          />
          <Muted style={{ marginTop: 4 }}>
            <Pill fg="#D0145C" bg="#FDEBF2">
              {'{first_name}'}
            </Pill>{' '}
            is replaced with the customer&apos;s first name. Sent once per closed stretch, on DMs only.
          </Muted>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14 }}>
            <Btn onClick={() => save(draft)}>Save changes</Btn>
            {unsaved && (
              <span style={{ fontSize: 12, color: '#B26A00', fontWeight: 600 }}>
                Not saved yet: Jane keeps using the old settings until you save.
              </span>
            )}
          </div>
        </>
      )}
      {selected === 'ad_welcome' && (
        <>
          <Label style={{ marginTop: 16 }}>Welcome message</Label>
          <Field
            multiline
            value={draft.ad_lead_welcome?.text ?? ''}
            onChange={(v) =>
              setDraft({ ...draft, ad_lead_welcome: { enabled: draft.ad_lead_welcome?.enabled ?? false, text: v } })
            }
            style={{ marginTop: 6 }}
          />
          <Muted style={{ marginTop: 4 }}>
            Sent once, on the first message from someone who came from one of your ads. Jane still answers their
            question after it.
          </Muted>
          <Btn style={{ marginTop: 14 }} onClick={() => save(draft)}>
            Save changes
          </Btn>
        </>
      )}
      {selected === 'faq' && (
        <>
          <Muted style={{ marginTop: 12 }}>Only approved answers can be sent automatically.</Muted>
          <div style={{ marginTop: 8 }}>
            {faqs.map((f) => (
              <div
                key={f.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '9px 0',
                  borderBottom: '1px dashed #EFE6EA',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 12.5 }}>{f.question}</div>
                  <Muted>{f.answer}</Muted>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                  <Toggle
                    on={f.approved}
                    label="Approved"
                    onChange={async (v) => {
                      await InboxService.updateKnowledge({ ...f, approved: v });
                      setFaqs(faqs.map((x) => (x.id === f.id ? { ...x, approved: v } : x)));
                    }}
                  />
                  <button
                    type="button"
                    aria-label="Edit"
                    onClick={() => setFaqEdit({ id: f.id, question: f.question, answer: f.answer })}
                    style={{ border: 'none', background: 'none', cursor: 'pointer', color: MSG_MUTED }}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete"
                    onClick={() => setFaqDelete(f)}
                    style={{ border: 'none', background: 'none', cursor: 'pointer', color: MSG_MUTED }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
            {faqs.length === 0 && (
              <Muted>No answers yet. Add the questions customers ask most — hours, delivery, how to order.</Muted>
            )}
          </div>
          <Field
            value={faqQ}
            onChange={setFaqQ}
            placeholder="Question, e.g. Do you deliver outside Lagos?"
            style={{ marginTop: 12 }}
          />
          <Field
            multiline
            value={faqA}
            onChange={setFaqA}
            placeholder="Your answer, exactly as a customer should hear it"
            style={{ marginTop: 8 }}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            <Btn onClick={saveFaq} disabled={!faqQ.trim() || !faqA.trim()}>
              Add answer
            </Btn>
          </div>
          {gaps.length > 0 && (
            <>
              <Label style={{ marginTop: 18 }}>Questions Jane couldn&apos;t answer</Label>
              <Muted style={{ marginTop: 2 }}>
                Answer one and Jane uses it from then on. Your team&apos;s reply is filled in when there was one.
              </Muted>
              <div style={{ marginTop: 6 }}>
                {gaps.slice(0, 8).map((g) => (
                  <div
                    key={g.question}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      padding: '8px 0',
                      borderBottom: '1px dashed #EFE6EA',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{g.question}</div>
                      <Muted>
                        Asked {g.count} time{g.count === 1 ? '' : 's'}
                        {g.team_reply ? ' · your team replied' : ''}
                      </Muted>
                    </div>
                    <Btn
                      kind="outline"
                      style={{ flexShrink: 0 }}
                      onClick={() => {
                        setFaqQ(g.question);
                        setFaqA(g.team_reply);
                        setGaps(gaps.filter((x) => x.question !== g.question));
                      }}
                    >
                      Add as FAQ
                    </Btn>
                  </div>
                ))}
              </div>
            </>
          )}
          {faqDelete && (
            <Modal title="Delete this answer?" onClose={() => !faqDeleting && setFaqDelete(null)} width={460}>
              <div style={{ fontWeight: 700, fontSize: 12.5 }}>{faqDelete.question}</div>
              <Muted>{faqDelete.answer}</Muted>
              <Muted style={{ marginTop: 10 }}>Jane will stop using it. This can't be undone.</Muted>
              <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
                <Btn kind="outline" onClick={() => setFaqDelete(null)} disabled={faqDeleting}>
                  Cancel
                </Btn>
                <Btn
                  disabled={faqDeleting}
                  onClick={async () => {
                    setFaqDeleting(true);
                    try {
                      await InboxService.deleteKnowledge(faqDelete.id);
                      setFaqs((prev) => prev.filter((x) => x.id !== faqDelete.id));
                      setFaqDelete(null);
                      setStatus('Deleted');
                    } catch (e) {
                      setFaqDelete(null);
                      setError(apiError(e, "Couldn't delete the answer."));
                    } finally {
                      setFaqDeleting(false);
                    }
                  }}
                >
                  {faqDeleting ? 'Deleting…' : 'Delete'}
                </Btn>
              </div>
            </Modal>
          )}
          {faqEdit && (
            <Modal title="Edit answer" onClose={() => !faqEditSaving && setFaqEdit(null)} width={520}>
              <Label>Question</Label>
              <Field
                value={faqEdit.question}
                onChange={(v) => setFaqEdit({ ...faqEdit, question: v })}
                style={{ marginTop: 6 }}
              />
              <Label style={{ marginTop: 12 }}>Answer</Label>
              <Field
                multiline
                value={faqEdit.answer}
                onChange={(v) => setFaqEdit({ ...faqEdit, answer: v })}
                style={{ marginTop: 6 }}
              />
              <Muted style={{ marginTop: 4 }}>Exactly as a customer should hear it.</Muted>
              <div style={{ display: 'flex', gap: 8, marginTop: 14, justifyContent: 'flex-end' }}>
                <Btn kind="outline" onClick={() => setFaqEdit(null)} disabled={faqEditSaving}>
                  Cancel
                </Btn>
                <Btn
                  onClick={saveFaqEdit}
                  disabled={faqEditSaving || !faqEdit.question.trim() || !faqEdit.answer.trim()}
                >
                  {faqEditSaving ? 'Saving…' : 'Save answer'}
                </Btn>
              </div>
            </Modal>
          )}
        </>
      )}
      {selected === 'rules' && (
        <ConversationRules
          settings={settings}
          draft={draft}
          setDraft={setDraft}
          save={save}
          rules={rules}
          setRules={setRules}
          limits={ruleLimits}
          setStatus={setStatus}
          setError={setError}
        />
      )}
      {selected === 'knowledge' && (
        <>
          <Label style={{ marginTop: 16 }}>Your website</Label>
          <Muted style={{ marginTop: 2 }}>{siteLine(site)}</Muted>
          {site?.website && (
            <Btn
              kind="outline"
              style={{ marginTop: 8 }}
              disabled={site.status === 'reading'}
              onClick={async () => {
                try {
                  setSite(await InboxService.refreshSiteKnowledge());
                  setStatus('Reading your website. It takes a minute.');
                } catch (e) {
                  setError(apiError(e, "Couldn't start reading your website."));
                }
              }}
            >
              {site.status === 'reading' ? 'Reading…' : 'Read website again'}
            </Btn>
          )}
          <Label style={{ marginTop: 16 }}>Product and assistant names</Label>
          <Field value={names} onChange={setNames} placeholder="e.g. Jane, Onebox" style={{ marginTop: 6 }} />
          <Muted style={{ marginTop: 4 }}>
            Names of your own product or AI assistant. Jane treats questions about them as product questions, never as a
            request for a person.
          </Muted>
          <Label style={{ marginTop: 16 }}>Links Jane can share</Label>
          {LINK_FIELDS.map((f) => (
            <div key={f.kind} style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <span style={{ width: 66, fontSize: 12, color: MSG_MUTED, flexShrink: 0 }}>{f.label}</span>
              <Field
                value={draft.links?.[f.kind] ?? ''}
                onChange={(v) => setDraft({ ...draft, links: { ...(draft.links ?? {}), [f.kind]: v } })}
                placeholder={f.placeholder}
                style={{ flex: 1, minWidth: 0 }}
              />
            </div>
          ))}
          <Label style={{ marginTop: 16 }}>What a sales chat should lead to</Label>
          <Field
            multiline
            value={draft.goal ?? ''}
            onChange={(v) => setDraft({ ...draft, goal: v })}
            placeholder="e.g. Get them to sign up, or book a visit, or order on WhatsApp"
            style={{ marginTop: 6 }}
          />
          <Btn
            style={{ marginTop: 14 }}
            onClick={() => {
              const links = Object.fromEntries(
                Object.entries(draft.links ?? {}).filter(([, v]) => (v ?? '').trim())
              ) as InboxAgentSettings['links'];
              save({
                ...draft,
                links,
                assistant_names: names
                  .split(',')
                  .map((n) => n.trim())
                  .filter(Boolean),
              });
            }}
          >
            Save changes
          </Btn>
        </>
      )}
      {selected === 'alerts' && (
        <>
          <Muted style={{ marginTop: 12 }}>
            The account owner is always alerted. Add up to 5 more addresses, separated by commas.
          </Muted>
          <Field
            value={emails}
            onChange={setEmails}
            placeholder="support@yourbusiness.com, manager@yourbusiness.com"
            style={{ marginTop: 8 }}
          />
          <Btn
            style={{ marginTop: 10 }}
            onClick={() => {
              const list = emails
                .split(',')
                .map((e) => e.trim())
                .filter(Boolean);
              if (list.length > 5) {
                setError('Add up to 5 addresses.');
                return;
              }
              save({ ...settings, alert_emails: list });
            }}
          >
            Save
          </Btn>
          <Label style={{ marginTop: 16 }}>Always sent to a person</Label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
            {NEVER_AUTOMATED.map((t) => (
              <Pill key={t} fg="#5C5460" bg="#F3F2EF">
                {t}
              </Pill>
            ))}
          </div>
        </>
      )}
      {status && <Muted style={{ marginTop: 10, color: status === 'Saved' ? '#15803D' : MSG_MUTED }}>{status}</Muted>}
      {error && <Muted style={{ marginTop: 6, color: '#C62828' }}>{error}</Muted>}
    </>
  );

  const stats = [
    {
      label: 'Auto-replies',
      value: settings.auto_reply_enabled ? 'On' : 'Off',
      sub: settings.auto_reply_enabled ? `when ${settings.confidence_threshold}%+ sure` : 'Jane drafts only',
    },
    { label: 'Handed to you', value: String(handedToYou), sub: 'waiting for a person' },
    { label: 'FAQ answers', value: String(faqs.filter((f) => f.approved).length), sub: 'approved for Jane' },
    { label: 'Never automated', value: `${NEVER_AUTOMATED.length} topics`, sub: 'always sent to you' },
  ];

  const grid = (
    <>
      <Title sub="What Jane does on her own, and when she hands over to you.">Automations</Title>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(4, 1fr)',
          gap: 10,
          marginTop: 14,
        }}
      >
        {stats.map((s) => (
          <Box key={s.label} style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: 11, color: MSG_MUTED }}>{s.label}</div>
            <div style={{ fontSize: 21, fontWeight: 700, marginTop: 3 }}>{s.value}</div>
            <div style={{ fontSize: 11, color: MSG_MUTED, marginTop: 2 }}>{s.sub}</div>
          </Box>
        ))}
      </div>
      <div
        style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 12, marginTop: 14 }}
      >
        {cards.map((c) => (
          <div
            key={c.id}
            role="button"
            tabIndex={0}
            onClick={() => openCard(c.id)}
            onKeyDown={(e) => e.key === 'Enter' && openCard(c.id)}
            style={{ cursor: 'pointer', display: 'flex' }}
          >
            <Box
              selected={selected === c.id && (!isMobile || sheetOpen)}
              style={{ padding: '13px 14px', flex: 1, display: 'flex', flexDirection: 'column' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <div
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 9,
                    background: TONE[c.tone].bg,
                    color: TONE[c.tone].fg,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {c.icon}
                </div>
                {c.toggle && (
                  <span onClick={(e) => e.stopPropagation()}>
                    <Toggle on={c.on} onChange={c.toggle} label={c.title} />
                  </span>
                )}
              </div>
              <div style={{ fontWeight: 700, fontSize: 13.5, marginTop: 10 }}>{c.title}</div>
              <div style={{ color: MSG_MUTED, fontSize: 11.8, lineHeight: 1.45, marginTop: 3 }}>{c.desc}</div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 'auto',
                  paddingTop: 9,
                  gap: 6,
                }}
              >
                <Pill fg={TONE[c.tone].fg} bg={TONE[c.tone].bg}>
                  {c.state}
                </Pill>
                <span
                  style={{
                    fontSize: 11,
                    color: MSG_MUTED,
                    textAlign: 'right',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    minWidth: 0,
                  }}
                >
                  {c.meta}
                </span>
              </div>
            </Box>
          </div>
        ))}
      </div>
      <AutomationRules />
    </>
  );

  if (isMobile) {
    return (
      <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Pane style={{ display: 'block', padding: 14 }}>{grid}</Pane>
        {showSheet && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={sel.title}
            onClick={() => setSheetOpen(false)}
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 1000,
              background: 'rgba(27,21,32,.45)',
              display: 'flex',
              alignItems: 'flex-end',
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '100%',
                maxHeight: '88vh',
                overflowY: 'auto',
                overscrollBehavior: 'contain',
                background: '#fff',
                borderRadius: '16px 16px 0 0',
                padding: '10px 16px calc(20px + env(safe-area-inset-bottom))',
                boxShadow: '0 -12px 40px rgba(40,10,30,.18)',
              }}
            >
              <div
                style={{ position: 'relative', display: 'flex', justifyContent: 'center', height: 26, marginBottom: 6 }}
              >
                <span style={{ width: 36, height: 4, borderRadius: 2, background: '#E6DDE3', marginTop: 2 }} />
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  aria-label="Close"
                  style={{
                    position: 'absolute',
                    right: -4,
                    top: -4,
                    border: 'none',
                    background: 'none',
                    fontSize: 24,
                    lineHeight: 1,
                    cursor: 'pointer',
                    color: MSG_MUTED,
                    padding: 4,
                  }}
                >
                  ×
                </button>
              </div>
              {detail}
            </div>
          </div>
        )}
      </div>
    );
  }
  return (
    <div style={{ padding: '0 28px 28px' }}>
      <Pane style={{ minHeight: 560 }}>
        <Col style={{ flex: 1, minWidth: 0, padding: '18px 20px' }}>{grid}</Col>
        <Col style={{ width: 340, flexShrink: 0, padding: '18px 18px', background: '#FFFCFD', borderRight: 'none' }}>
          {detail}
        </Col>
      </Pane>
    </div>
  );
}

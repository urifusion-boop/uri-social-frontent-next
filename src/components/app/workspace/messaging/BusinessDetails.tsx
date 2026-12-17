'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CreditCard, MapPin, Package, RotateCcw, Truck } from 'lucide-react';
import {
  InboxService,
  type BusinessDetails as Details,
  type BusinessDetailsResponse,
  type BusinessSection,
} from '@/src/api/InboxService';
import { MSG_MUTED, MSG_PINK } from './MessagingHeader';
import { Box, Btn, Field, Label, Muted, Title, apiError } from './ui';

/** Where the "Get Jane ready" card asks this page to scroll to. */
export const BUSINESS_FOCUS_KEY = 'onebox-business-focus';

const ORDER: BusinessSection[] = ['payments', 'delivery', 'orders', 'returns', 'contact'];

const ICONS: Record<BusinessSection, ReactNode> = {
  payments: <CreditCard size={15} />,
  delivery: <Truck size={15} />,
  orders: <Package size={15} />,
  returns: <RotateCcw size={15} />,
  contact: <MapPin size={15} />,
};

const INTRO: Record<BusinessSection, string> = {
  payments: 'Jane sends these the moment a customer asks how to pay.',
  delivery: 'Where you deliver, what it costs and how long it takes.',
  orders: 'How an order is confirmed, and any deposit or minimum.',
  returns: 'What you do when a customer wants to return or swap something.',
  contact: 'Where customers can find you.',
};

const PLACEHOLDERS: Record<string, string> = {
  'payments.bank_name': 'e.g. GTBank',
  'payments.account_name': 'e.g. Naomi’s Prestige Ltd',
  'payments.account_number': 'e.g. 0123456789',
  'payments.payment_link': 'Optional, e.g. paystack.com/pay/yourshop',
  'payments.note': 'Optional, e.g. Send your proof of payment in this chat',
  'delivery.areas': 'e.g. Lagos, Abuja and nationwide by waybill',
  'delivery.fees': 'e.g. Lagos mainland ₦3,000, island ₦4,500, other states from ₦6,000',
  'delivery.time': 'e.g. 1–2 days in Lagos, 3–5 days elsewhere',
  'delivery.pickup': 'Optional, e.g. Pickup at our Lekki store, Mon–Sat 10am–6pm',
  'orders.how': 'e.g. We confirm stock, then you pay and we ship the same day',
  'orders.deposit': 'Optional, e.g. 50% deposit for custom orders',
  'orders.minimum': 'Optional, e.g. No minimum',
  'returns.policy': 'e.g. Exchanges within 3 days if unworn and in the original packaging. No cash refunds.',
  'contact.address': 'e.g. 12 Admiralty Way, Lekki Phase 1, Lagos',
  'contact.landmark': 'Optional, e.g. Opposite the filling station',
  'contact.social': 'Optional, e.g. instagram.com/yourshop',
};

const LONG = new Set([
  'payments.note',
  'delivery.fees',
  'delivery.areas',
  'delivery.pickup',
  'orders.how',
  'returns.policy',
]);

function sectionDone(section: BusinessSection, v: Record<string, string>): boolean {
  if (section === 'payments') return !!(v.account_number || v.payment_link);
  if (section === 'delivery') return !!(v.areas || v.fees || v.pickup);
  if (section === 'returns') return !!v.policy;
  if (section === 'contact') return !!(v.address || v.social);
  return Object.values(v).some(Boolean);
}

/** Messaging › Settings › Business details. */
export default function BusinessDetails({ isMobile }: { isMobile: boolean }) {
  const [meta, setMeta] = useState<BusinessDetailsResponse | null>(null);
  const [draft, setDraft] = useState<Details | null>(null);
  const [saved, setSaved] = useState<Details | null>(null);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);
  const refs = useRef<Partial<Record<BusinessSection, HTMLDivElement | null>>>({});

  useEffect(() => {
    InboxService.getBusinessDetails()
      .then((r) => {
        setMeta(r);
        setDraft(r.details);
        setSaved(r.details);
      })
      .catch(() => setStatus("Couldn't load your business details."));
  }, []);

  // Opened from the "Get Jane ready" card: go straight to the section it named.
  useEffect(() => {
    if (!draft) return;
    let focus = '';
    try {
      focus = sessionStorage.getItem(BUSINESS_FOCUS_KEY) || '';
      sessionStorage.removeItem(BUSINESS_FOCUS_KEY);
    } catch {
      /* private mode */
    }
    const el = refs.current[focus as BusinessSection];
    if (el) setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
  }, [draft]);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved), [draft, saved]);

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setStatus('');
    try {
      const out = await InboxService.saveBusinessDetails(draft);
      setDraft(out);
      setSaved(out);
      setStatus('Saved. Jane uses these from her next reply.');
    } catch (e) {
      setStatus(apiError(e, "Couldn't save."));
    } finally {
      setSaving(false);
    }
  };

  if (!meta || !draft) return <Muted>{status || 'Loading…'}</Muted>;

  const set = (section: BusinessSection, key: string, value: string) =>
    setDraft((d) => (d ? { ...d, [section]: { ...d[section], [key]: value } } : d));

  return (
    <div>
      <Title sub="Fill these in once. Jane answers customers from them, word for word, instead of saying she'll check.">
        Business details
      </Title>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
        {ORDER.map((section) => {
          const values = draft[section] || {};
          const done = sectionDone(section, values);
          return (
            <div
              key={section}
              ref={(el) => {
                refs.current[section] = el;
              }}
              style={{ scrollMarginTop: 12 }}
            >
              <Box style={{ padding: isMobile ? 12 : 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ color: MSG_PINK, display: 'flex' }}>{ICONS[section]}</span>
                  <Label style={{ fontSize: 13.5 }}>{meta.titles[section]}</Label>
                  {section === 'payments' && !done && (
                    <span
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: '#B26A00',
                        background: '#FFF4E5',
                        padding: '2px 8px',
                        borderRadius: 999,
                      }}
                    >
                      Important
                    </span>
                  )}
                  {done && <span style={{ fontSize: 11.5, color: '#2E7D32', fontWeight: 600 }}>✓ Set</span>}
                </div>
                <Muted style={{ marginTop: 3 }}>{INTRO[section]}</Muted>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                    gap: 10,
                    marginTop: 10,
                  }}
                >
                  {Object.entries(meta.fields[section]).map(([key, label]) => {
                    const id = `${section}.${key}`;
                    return (
                      <div key={key} style={{ gridColumn: LONG.has(id) && !isMobile ? '1 / -1' : undefined }}>
                        <label
                          htmlFor={`bd-${id}`}
                          style={{ fontSize: 12, color: MSG_MUTED, display: 'block', marginBottom: 4 }}
                        >
                          {label}
                        </label>
                        <Field
                          id={`bd-${id}`}
                          value={values[key] || ''}
                          onChange={(v) => set(section, key, v)}
                          placeholder={PLACEHOLDERS[id]}
                          multiline={LONG.has(id)}
                        />
                      </div>
                    );
                  })}
                </div>
              </Box>
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: 'sticky',
          bottom: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
          padding: '12px 0 2px',
          background: 'linear-gradient(rgba(255,255,255,0), #fff 30%)',
        }}
      >
        <Btn onClick={save} disabled={saving || !dirty}>
          {saving ? 'Saving…' : 'Save changes'}
        </Btn>
        {dirty && !saving && <Muted>Not saved yet: Jane keeps using the old details until you save.</Muted>}
        {!dirty && status && <Muted>{status}</Muted>}
      </div>
    </div>
  );
}

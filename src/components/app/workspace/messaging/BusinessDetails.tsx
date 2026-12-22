'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CreditCard, MapPin, Package, Plus, RotateCcw, Star, Truck, X } from 'lucide-react';
import {
  InboxService,
  type BusinessDetails as Details,
  type BusinessDetailsResponse,
  type BusinessSection,
  type PaymentMethod,
  type PaymentMethodType,
} from '@/src/api/InboxService';
import { MSG_MUTED, MSG_PINK } from './MessagingHeader';
import MoneyIn from './MoneyIn';
import OnlinePayments from './OnlinePayments';
import OrderUpdates from './OrderUpdates';
import PickupHours from './PickupHours';
import Riders from './Riders';
import Selling from './Selling';
import UriFees from './UriFees';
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
  payments:
    'Every way you take money, in any country or currency. Jane sends the right one the moment a customer asks how to pay.',
  delivery: 'Where you deliver, what it costs and how long it takes.',
  orders: 'How an order is confirmed, and any deposit or minimum.',
  returns: 'What you do when a customer wants to return or swap something.',
  contact: 'Where customers can find you.',
};

const PLACEHOLDERS: Record<string, string> = {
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

const METHOD_ORDER: PaymentMethodType[] = ['bank', 'link', 'mobile', 'cash', 'other'];
const METHOD_PLACEHOLDERS: Record<string, string> = {
  'bank.bank_name': 'e.g. GTBank, Barclays, Chase',
  'bank.account_name': 'e.g. Naomi’s Prestige Ltd',
  'bank.account_number': 'e.g. 0123456789, or an IBAN',
  'bank.currency': 'e.g. NGN, USD, GBP',
  'bank.extra': 'Optional, e.g. Sort code 60-16-13, SWIFT GTBINGLA',
  'link.provider': 'e.g. Paystack, Flutterwave, PayPal, Stripe',
  'link.url': 'e.g. paystack.com/pay/yourshop',
  'link.currency': 'Optional, e.g. NGN',
  'mobile.provider': 'e.g. M-Pesa, MTN MoMo, OPay, PalmPay',
  'mobile.number': 'e.g. +254 712 345678',
  'mobile.account_name': 'e.g. Naomi Okafor',
  'mobile.currency': 'Optional, e.g. KES, GHS',
  'cash.when': 'e.g. On delivery in Lagos, or at pickup',
  'cash.details': 'Optional, e.g. POS available. Exact change, please.',
  'other.name': 'e.g. Instalments, USDT, Cheque',
  'other.details': 'e.g. Pay 50% now and 50% on delivery',
};
const METHOD_NEEDS: Record<PaymentMethodType, string | null> = {
  bank: 'account_number',
  link: 'url',
  mobile: 'number',
  cash: null,
  other: 'details',
};
const SHORT = new Set(['currency']);
const LONG_METHOD = new Set(['other.details', 'cash.details', 'bank.extra']);

function methodReady(m: PaymentMethod): boolean {
  const need = METHOD_NEEDS[m.type];
  return need === null || !!m[need];
}

const LONG = new Set([
  'payments.note',
  'delivery.fees',
  'delivery.areas',
  'delivery.pickup',
  'orders.how',
  'returns.policy',
]);

function sectionDone(section: BusinessSection, details: Details): boolean {
  if (section === 'payments') {
    const p = details.payments;
    return (p?.methods || []).some(methodReady) || !!p?.note || !!p?.online;
  }
  const v = (details[section] || {}) as Record<string, string>;
  if (section === 'delivery') return !!(v.areas || v.fees || v.pickup);
  if (section === 'returns') return !!v.policy;
  if (section === 'contact') return !!(v.address || v.social);
  return Object.values(v).some(Boolean);
}

/** Messaging › Settings › Business details. */
const LOCK = { border: 0, padding: 0, margin: 0, minWidth: 0 } as const;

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
  // Bank details customers are given are a payment setting: only for those allowed to change where money goes.
  const canPay = meta.can_change_payments !== false;

  const set = (section: BusinessSection, key: string, value: string) =>
    setDraft((d) => (d ? ({ ...d, [section]: { ...d[section], [key]: value } } as Details) : d));
  const methods = draft.payments?.methods || [];
  const setMethods = (next: PaymentMethod[]) =>
    setDraft((d) => (d ? { ...d, payments: { ...d.payments, methods: next } } : d));
  const addMethod = (type: PaymentMethodType) => setMethods([...methods, { type, preferred: methods.length === 0 }]);
  const editMethod = (i: number, key: string, value: string) =>
    setMethods(methods.map((m, j) => (j === i ? { ...m, [key]: value } : m)));
  const removeMethod = (i: number) => {
    const next = methods.filter((_, j) => j !== i);
    if (next.length && !next.some((m) => m.preferred)) next[0] = { ...next[0], preferred: true };
    setMethods(next);
  };
  const preferMethod = (i: number) => setMethods(methods.map((m, j) => ({ ...m, preferred: j === i })));
  const fieldLabel = (htmlFor: string, text: string) => (
    <label htmlFor={htmlFor} style={{ fontSize: 12, color: MSG_MUTED, display: 'block', marginBottom: 4 }}>
      {text}
    </label>
  );

  return (
    <div>
      <Title sub="Fill these in once. Jane answers customers from them, word for word, instead of saying she'll check.">
        Business details
      </Title>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
        {ORDER.map((section) => {
          const values = (
            section === 'payments' ? { note: draft.payments?.note || '' } : draft[section] || {}
          ) as Record<string, string>;
          const done = sectionDone(section, draft);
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
                {section === 'payments' && <OnlinePayments isMobile={isMobile} />}
                {section === 'payments' && <UriFees isMobile={isMobile} />}
                {section === 'payments' && <MoneyIn isMobile={isMobile} />}
                {section === 'orders' && <Selling isMobile={isMobile} />}
                {section === 'delivery' && <PickupHours isMobile={isMobile} />}
                {section === 'delivery' && <Riders isMobile={isMobile} />}
                {section === 'delivery' && <OrderUpdates isMobile={isMobile} />}
                {section === 'payments' && !canPay && (
                  <Muted style={{ marginTop: 10 }}>
                    Only the owner can change how customers pay you. See Settings, Who can do what.
                  </Muted>
                )}
                {section === 'payments' && (
                  <fieldset disabled={!canPay} style={LOCK}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
                      {methods.map((m, i) => {
                        const type = meta.method_types[m.type];
                        if (!type) return null;
                        const missing = !methodReady(m);
                        return (
                          <div
                            key={i}
                            style={{
                              border: `1px solid ${m.preferred && methods.length > 1 ? '#F2B8CF' : '#EFE8EC'}`,
                              borderRadius: 10,
                              padding: isMobile ? 10 : 12,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <Label style={{ fontSize: 12.5 }}>{type.title}</Label>
                              {methods.length > 1 &&
                                (m.preferred ? (
                                  <span
                                    style={{
                                      fontSize: 11,
                                      fontWeight: 600,
                                      color: MSG_PINK,
                                      background: '#FDEAF2',
                                      padding: '2px 8px',
                                      borderRadius: 999,
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4,
                                    }}
                                  >
                                    <Star size={11} /> Preferred
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => preferMethod(i)}
                                    style={{
                                      fontSize: 11.5,
                                      color: MSG_MUTED,
                                      background: 'none',
                                      border: 'none',
                                      cursor: 'pointer',
                                      padding: 0,
                                      textDecoration: 'underline',
                                    }}
                                  >
                                    Make preferred
                                  </button>
                                ))}
                              {missing && (
                                <span style={{ fontSize: 11.5, color: '#B26A00' }}>
                                  Add the {type.fields[METHOD_NEEDS[m.type] || '']?.toLowerCase()} so Jane can send it
                                </span>
                              )}
                              <button
                                type="button"
                                aria-label={`Remove ${type.title}`}
                                onClick={() => removeMethod(i)}
                                style={{
                                  marginLeft: 'auto',
                                  background: 'none',
                                  border: 'none',
                                  cursor: 'pointer',
                                  color: MSG_MUTED,
                                  display: 'flex',
                                  padding: 2,
                                }}
                              >
                                <X size={15} />
                              </button>
                            </div>
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                                gap: 10,
                                marginTop: 8,
                              }}
                            >
                              {Object.entries(type.fields).map(([key, label]) => {
                                const id = `pm-${i}-${key}`;
                                return (
                                  <div
                                    key={key}
                                    style={{
                                      gridColumn:
                                        LONG_METHOD.has(`${m.type}.${key}`) && !isMobile ? '1 / -1' : undefined,
                                      maxWidth: SHORT.has(key) && !isMobile ? 160 : undefined,
                                    }}
                                  >
                                    {fieldLabel(id, label)}
                                    <Field
                                      id={id}
                                      value={String(m[key] ?? '')}
                                      onChange={(v) => editMethod(i, key, v)}
                                      placeholder={METHOD_PLACEHOLDERS[`${m.type}.${key}`]}
                                      multiline={LONG_METHOD.has(`${m.type}.${key}`)}
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                      {methods.length < 10 && (
                        <div>
                          <Muted style={{ marginBottom: 6 }}>
                            {methods.length ? 'Add another way to pay:' : 'Add a way customers can pay you:'}
                          </Muted>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                            {METHOD_ORDER.map((t) => (
                              <Btn key={t} kind="outline" onClick={() => addMethod(t)} style={{ fontSize: 12 }}>
                                <Plus size={13} style={{ marginRight: 4, verticalAlign: -2 }} />
                                {meta.method_types[t]?.title || t}
                              </Btn>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </fieldset>
                )}
                <fieldset disabled={section === 'payments' && !canPay} style={LOCK}>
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
                </fieldset>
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

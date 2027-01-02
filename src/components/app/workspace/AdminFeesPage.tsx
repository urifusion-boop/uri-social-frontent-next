'use client';

/**
 * Admin — Checkout Fees
 * The CEO sets, in plain language:
 *   1. The payment company's rate (Paystack, normally 1.5%) — editable here so a rate change never waits on a deploy.
 *   2. Uri's own commission, as bands by order size — fully configurable, no hard-coded rate.
 * A live calculator shows, for any order, exactly what goes to Paystack, what goes to Uri (each as a % and a ₦
 * amount), the total that leaves the sale, and what the shop keeps.
 *
 * The config is valid BY CONSTRUCTION: there is always exactly one "bigger orders" band that can't be deleted and
 * has no upper limit, and every sized band must carry a distinct order size. So a save never silently fails.
 */

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  AdminService,
  type CheckoutFeeConfig,
  type CheckoutFeeTier,
  type ProcessorShape,
} from '@/src/api/AdminService';

const PINK = '#E0156B';
const PINK_DK = '#C21A5B';
const INK = '#1a1320';
const MUTE = '#6b6472';
const LINE = 'rgba(0,0,0,.07)';
const GREEN = '#1A9D55';
const PROVIDER = '#7A3FF2';
const PINK_SOFT = '#FDF1F6';
const CARD: CSSProperties = {
  background: '#fff',
  border: `1px solid ${LINE}`,
  borderRadius: 14,
  boxShadow: '0 1px 2px rgba(16,12,20,.04)',
};

// ── inline icon set ───────────────────────────────────────────────────────────
const I = ({ n, s = 16, c = 'currentColor' }: { n: string; s?: number; c?: string }) => {
  const p: Record<string, React.ReactNode> = {
    back: <path d="M15 18l-6-6 6-6" />,
    save: (
      <>
        <path d="M19 21H5a2 2 0 01-2-2V5a2 2 0 012-2h11l5 5v11a2 2 0 01-2 2z" />
        <polyline points="17 21 17 13 7 13 7 21" />
        <polyline points="7 3 7 8 15 8" />
      </>
    ),
    plus: (
      <>
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
      </>
    ),
    trash: (
      <>
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2" />
      </>
    ),
    calc: (
      <>
        <rect x="4" y="2" width="16" height="20" rx="2" />
        <line x1="8" y1="6" x2="16" y2="6" />
        <line x1="8" y1="14" x2="16" y2="18" />
        <line x1="8" y1="18" x2="12" y2="18" />
      </>
    ),
    uri: (
      <>
        <ellipse cx="12" cy="6" rx="8" ry="3" />
        <path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
      </>
    ),
    card: (
      <>
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <line x1="2" y1="10" x2="22" y2="10" />
      </>
    ),
    store: (
      <>
        <path d="M3 9l1.5-5h15L21 9" />
        <path d="M4 9v11a1 1 0 001 1h14a1 1 0 001-1V9" />
        <path d="M3 9a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0" />
      </>
    ),
    reset: (
      <>
        <path d="M3 12a9 9 0 109-9 9 9 0 00-6.7 3" />
        <polyline points="3 3 3 7 7 7" />
      </>
    ),
    spark: <path d="M12 2l2.4 5.8L20 9l-5.6 2.4L12 17l-2.4-5.6L4 9l5.6-1.2L12 2z" />,
  };
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {p[n]}
    </svg>
  );
};

const naira = (n: number) => '₦' + Math.round(n ?? 0).toLocaleString();
const pct = (n: number) => `${(Math.round((n ?? 0) * 100) / 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
const PRESETS = [5000, 20000, 50000, 100000];

const blankBand = (upTo: number, percent: number): CheckoutFeeTier => ({
  up_to_naira: upTo,
  percent,
  cap_naira: 0,
  min_naira: 0,
  flat_naira: 0,
});

// Uri's banded fee for one amount — mirrors the backend (cap → min → cap).
function uriFeeFor(amountNaira: number, t: CheckoutFeeTier): number {
  let fee = (amountNaira * (t.percent || 0)) / 100 + (t.flat_naira || 0);
  if (t.cap_naira) fee = Math.min(fee, t.cap_naira);
  if (t.min_naira) fee = Math.max(fee, t.min_naira);
  if (t.cap_naira) fee = Math.min(fee, t.cap_naira);
  return Math.max(0, Math.round(fee));
}

// The company's part of the customer's processing fee — its headline % on the GOODS only (no flat, capped at its
// "most"). This is the piece payment_fee adds for the company; the flat and its cut on delivery are carried by Uri.
// Returned in kobo so the total rounds once.
function companyShareKobo(amountNaira: number, s: ProcessorShape): number {
  const items = Math.round(Math.max(0, amountNaira) * 100);
  const bp = Math.round((s.percent || 0) * 100);
  let fee = Math.floor((items * bp) / 10000);
  const most = Math.round((s.cap_naira || 0) * 100);
  if (most) fee = Math.min(fee, most);
  return Math.max(0, fee);
}

const EMPTY_SHAPE: ProcessorShape = { percent: 0, flat_naira: 0, flat_from_naira: 0, cap_naira: 0 };

interface Split {
  band: CheckoutFeeTier;
  fee: number; // the Processing fee the customer is charged on top (goods only) — Uri's cut + the company's %
  feeUri: number; // Uri's part of that fee
  feeCompany: number; // the payment company's part of that fee (on goods, no flat)
  customerPays: number; // goods + fee (delivery is added separately, fee-free)
  feePct: number; // fee as % of the goods
  uriPct: number; // Uri's part as % of the goods
  provPct: number; // the company's part as % of the goods
}

export default function AdminFeesPage({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<CheckoutFeeConfig | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [bounded, setBounded] = useState<CheckoutFeeTier[]>([]);
  const [catchAll, setCatchAll] = useState<CheckoutFeeTier>(blankBand(0, 2));
  const [note, setNote] = useState('');

  // Payment-company rate: off = use the provider's own; on = a custom override.
  const [processorOn, setProcessorOn] = useState(false);
  const [processor, setProcessor] = useState<ProcessorShape>(EMPTY_SHAPE);
  const [showProcAdvanced, setShowProcAdvanced] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [amount, setAmount] = useState(30000);

  const providerName = data?.provider?.name
    ? data.provider.name.charAt(0).toUpperCase() + data.provider.name.slice(1)
    : 'Paystack';
  const providerDefault: ProcessorShape = data?.provider?.provider_default ?? EMPTY_SHAPE;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await AdminService.getCheckoutFees();
      setData(d);
      setEnabled(d.config.enabled);
      const tiers = d.config.tiers || [];
      setBounded(tiers.filter((t) => t.up_to_naira !== null));
      setCatchAll(tiers.find((t) => t.up_to_naira === null) ?? blankBand(0, d.default_percent || 2));
      const pOverride = d.config.processor;
      setProcessorOn(!!pOverride);
      setProcessor(pOverride ?? d.provider.provider_default ?? EMPTY_SHAPE);
      setNote(d.config.note || '');
      setShowProcAdvanced(false);
      setDirty(false);
    } catch {
      setMsg({ kind: 'err', text: 'Could not load the fee settings.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const touch = () => setDirty(true);
  const setBand = (index: number, patch: Partial<CheckoutFeeTier>) => {
    setBounded((bs) => bs.map((b, i) => (i === index ? { ...b, ...patch } : b)));
    touch();
  };
  const setCatch = (patch: Partial<CheckoutFeeTier>) => {
    setCatchAll((c) => ({ ...c, ...patch }));
    touch();
  };
  const setProc = (patch: Partial<ProcessorShape>) => {
    setProcessor((p) => ({ ...p, ...patch }));
    touch();
  };

  const maxBound = useMemo(
    () => bounded.reduce((m, t) => Math.max(m, Number(t.up_to_naira) || 0), 0),
    [bounded],
  );

  const addBand = () => {
    const nextUp = maxBound ? maxBound * 2 : 20000;
    setBounded((bs) => [...bs, blankBand(nextUp, catchAll.percent || 1)]);
    touch();
  };
  const removeBand = (index: number) => {
    setBounded((bs) => bs.filter((_, i) => i !== index));
    touch();
  };

  // ── validity (so a save never silently fails) ─────────────────────────────────
  const bandErrors = useMemo(() => {
    const errs: Record<number, string> = {};
    const seen = new Map<number, number>();
    bounded.forEach((b, i) => {
      const v = Number(b.up_to_naira);
      if (!v || v < 1) errs[i] = 'Enter the order size for this band.';
      else if (seen.has(v)) errs[i] = 'Two bands have the same order size.';
      else seen.set(v, i);
      if (b.cap_naira && b.min_naira && b.min_naira > b.cap_naira) errs[i] = 'The “least” can’t be more than the “most”.';
    });
    return errs;
  }, [bounded]);

  const catchError = useMemo(
    () => (catchAll.cap_naira && catchAll.min_naira && catchAll.min_naira > catchAll.cap_naira ? 'The “least” can’t be more than the “most”.' : ''),
    [catchAll],
  );
  const hasErrors = Object.keys(bandErrors).length > 0 || !!catchError;

  // ── the live split used by the calculator and every band example ─────────────
  const shapeInForce: ProcessorShape = processorOn ? processor : providerDefault;
  const bandFor = useCallback(
    (amt: number): CheckoutFeeTier => {
      const sorted = [...bounded].filter((b) => Number(b.up_to_naira) > 0).sort((a, b) => Number(a.up_to_naira) - Number(b.up_to_naira));
      for (const b of sorted) if (amt <= Number(b.up_to_naira)) return b;
      return catchAll;
    },
    [bounded, catchAll],
  );
  const splitFor = useCallback(
    (amt: number): Split => {
      const band = bandFor(amt);
      const uriKobo = enabled ? Math.round(uriFeeFor(amt, band) * 100) : 0;
      const companyKobo = companyShareKobo(amt, shapeInForce);
      const feeKobo = Math.ceil((uriKobo + companyKobo) / 100) * 100; // mirror payment_fee: round the total up to whole naira
      const fee = feeKobo / 100;
      const feeUri = uriKobo / 100;
      const feeCompany = companyKobo / 100;
      return {
        band,
        fee,
        feeUri,
        feeCompany,
        customerPays: amt + fee,
        feePct: amt > 0 ? (fee / amt) * 100 : 0,
        uriPct: amt > 0 ? (feeUri / amt) * 100 : 0,
        provPct: amt > 0 ? (feeCompany / amt) * 100 : 0,
      };
    },
    [bandFor, enabled, shapeInForce],
  );
  const calc = splitFor(Math.max(0, amount));
  const calcFee = Math.max(1, calc.feeUri + calc.feeCompany); // for the split-bar widths

  const save = async () => {
    if (hasErrors) {
      setMsg({ kind: 'err', text: 'Fix the highlighted bands first.' });
      return;
    }
    setSaving(true);
    setMsg(null);
    try {
      const tiers: CheckoutFeeTier[] = [
        ...[...bounded]
          .map((b) => ({ ...b, up_to_naira: Number(b.up_to_naira) }))
          .sort((a, b) => Number(a.up_to_naira) - Number(b.up_to_naira)),
        { ...catchAll, up_to_naira: null },
      ];
      const d = await AdminService.saveCheckoutFees({
        enabled,
        tiers,
        processor: processorOn ? processor : null,
        note,
      });
      setData(d);
      const back = d.config.tiers || [];
      setBounded(back.filter((t) => t.up_to_naira !== null));
      setCatchAll(back.find((t) => t.up_to_naira === null) ?? blankBand(0, d.default_percent || 2));
      setProcessorOn(!!d.config.processor);
      setProcessor(d.config.processor ?? d.provider.provider_default ?? EMPTY_SHAPE);
      setDirty(false);
      setMsg({ kind: 'ok', text: 'Saved. Every new order uses this straight away.' });
    } catch (e: unknown) {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        'Could not save — please check the bands below.';
      setMsg({ kind: 'err', text: detail });
    } finally {
      setSaving(false);
    }
  };

  const input: CSSProperties = {
    width: '100%',
    border: `1px solid ${LINE}`,
    borderRadius: 9,
    padding: '9px 11px',
    fontSize: 14,
    color: INK,
    fontVariantNumeric: 'tabular-nums',
    background: '#fff',
    fontFamily: 'inherit',
    outline: 'none',
  };

  const procLine = `${pct(shapeInForce.percent)}${shapeInForce.flat_naira ? ` + ${naira(shapeInForce.flat_naira)} over ${naira(shapeInForce.flat_from_naira)}` : ''}${shapeInForce.cap_naira ? `, max ${naira(shapeInForce.cap_naira)}` : ''}`;

  return (
    <div
      style={{
        width: '100%',
        height: '100vh',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        background: '#faf7f9',
        fontFamily: "'Urbanist',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
        color: INK,
      }}
    >
      {/* Header */}
      <div style={{ padding: '18px 28px', borderBottom: `1px solid ${LINE}`, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button onClick={onBack} aria-label="Back" style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 9, width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <I n="back" s={18} c={INK} />
          </button>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, letterSpacing: -0.3 }}>Checkout Fees</h1>
            <p style={{ fontSize: 12.5, color: MUTE, margin: '3px 0 0' }}>
              Set <b style={{ color: PROVIDER }}>{providerName}</b>&apos;s rate and <b style={{ color: PINK }}>Uri</b>&apos;s commission on every sale.
            </p>
          </div>
        </div>
        <button
          onClick={save}
          disabled={saving || loading || !dirty || hasErrors}
          style={{
            display: 'flex', alignItems: 'center', gap: 8,
            background: dirty && !hasErrors ? `linear-gradient(135deg,${PINK_DK},${PINK})` : '#EDE9ED',
            color: dirty && !hasErrors ? '#fff' : MUTE,
            border: 'none', borderRadius: 10, padding: '11px 20px', fontSize: 13.5, fontWeight: 800,
            cursor: saving || loading || !dirty || hasErrors ? 'default' : 'pointer',
            opacity: saving || loading ? 0.6 : 1,
            boxShadow: dirty && !hasErrors ? '0 3px 12px rgba(224,21,107,.3)' : 'none',
            transition: 'all .15s',
          }}
        >
          <I n="save" s={16} c={dirty && !hasErrors ? '#fff' : MUTE} />
          {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
        </button>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 22 }}>
        <div style={{ maxWidth: 940, margin: '0 auto' }}>
          {msg && (
            <div style={{ ...CARD, padding: '12px 16px', marginBottom: 16, background: msg.kind === 'ok' ? '#EAF8EF' : PINK_SOFT, borderColor: msg.kind === 'ok' ? '#B7E4C7' : '#F3C6D6', color: msg.kind === 'ok' ? '#1A7E43' : '#B0184F', fontSize: 13, fontWeight: 600 }}>
              {msg.text}
            </div>
          )}

          {loading ? (
            <div style={{ ...CARD, padding: 20, color: MUTE }}>Loading…</div>
          ) : (
            <>
              {/* HERO — the whole story in one line */}
              <div style={{ borderRadius: 16, padding: '18px 22px', marginBottom: 16, background: `linear-gradient(135deg,${PINK_DK},${PINK})`, color: '#fff', boxShadow: '0 6px 20px rgba(224,21,107,.22)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15, letterSpacing: -0.2 }}>
                  <I n="spark" s={17} c="#fff" /> One Processing fee, on the goods only
                </div>
                <p style={{ fontSize: 13.5, lineHeight: 1.6, margin: '8px 0 0', color: 'rgba(255,255,255,.95)', maxWidth: 720 }}>
                  At checkout the customer pays one <b>Processing fee</b> on the goods — <b>{providerName}</b>&apos;s processing rate
                  plus the <b>Uri</b> commission you set. Delivery is added on its own and never carries this fee. You control the two
                  rates below; use the calculator to see the exact fee on any order.
                </p>
              </div>

              {/* ── 1. PAYMENT COMPANY RATE (editable) ─────────────────────────── */}
              <div style={{ ...CARD, padding: '18px 18px 20px', marginBottom: 16, borderTop: `4px solid ${PROVIDER}` }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ width: 30, height: 30, borderRadius: 9, background: PROVIDER, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <I n="card" s={16} c="#fff" />
                    </span>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: -0.2 }}>1. {providerName}&apos;s rate</div>
                      <div style={{ fontSize: 12.5, color: MUTE, marginTop: 2 }}>
                        What the payment company keeps on every payment.
                      </div>
                    </div>
                  </div>
                  <span style={{ fontSize: 12.5, fontWeight: 800, color: PROVIDER, background: '#F2ECFE', borderRadius: 999, padding: '6px 12px', whiteSpace: 'nowrap' }}>
                    Now: {procLine}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 16, padding: '12px 14px', borderRadius: 11, background: '#FBFAFE', border: `1px solid ${LINE}` }}>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 800 }}>Set a custom {providerName} rate</div>
                    <div style={{ fontSize: 12, color: MUTE, marginTop: 2, maxWidth: 560, lineHeight: 1.45 }}>
                      {processorOn
                        ? `New orders will use the rate you type below instead of ${providerName}'s standard rate.`
                        : `Off — Uri uses ${providerName}'s standard rate (${procLine}). Turn on only if ${providerName} changes their pricing.`}
                    </div>
                  </div>
                  <Toggle
                    on={processorOn}
                    onChange={(v) => {
                      setProcessorOn(v);
                      if (v && processor.percent === 0 && processor.flat_naira === 0) setProcessor(providerDefault);
                      touch();
                    }}
                    color={PROVIDER}
                  />
                </div>

                {processorOn && (
                  <div style={{ marginTop: 14 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 14, color: INK, fontWeight: 600 }}>{providerName} keeps</span>
                      <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                        <input type="number" min={0} step={0.1} value={processor.percent} onChange={(e) => setProc({ percent: Number(e.target.value) })} style={{ ...input, width: 100, paddingRight: 26, fontSize: 18, fontWeight: 800, color: PROVIDER, textAlign: 'center' }} />
                        <span style={{ position: 'absolute', right: 11, fontSize: 15, fontWeight: 800, color: PROVIDER, pointerEvents: 'none' }}>%</span>
                      </span>
                      <span style={{ fontSize: 14, color: INK, fontWeight: 600 }}>of each payment</span>
                      <button onClick={() => setShowProcAdvanced((sx) => !sx)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: PROVIDER, fontSize: 12.5, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>
                        {showProcAdvanced ? 'Hide extra charges' : 'Extra charges (flat fee, cap)…'}
                      </button>
                    </div>

                    {showProcAdvanced && (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginTop: 14 }}>
                        <LimitField label="Flat fee" help={`A fixed amount ${providerName} adds to each payment, on top of the %.`} value={processor.flat_naira} onChange={(v) => setProc({ flat_naira: v })} input={input} />
                        <LimitField label="Flat fee applies from" help={`The flat fee is only added once the payment reaches this amount (e.g. ${providerName} waives it on small payments).`} value={processor.flat_from_naira} onChange={(v) => setProc({ flat_from_naira: v })} input={input} />
                        <LimitField label="Most they take" help="A cap — the company never takes more than this on one payment. Leave 0 for no cap." value={processor.cap_naira} onChange={(v) => setProc({ cap_naira: v })} input={input} />
                      </div>
                    )}

                    <button
                      onClick={() => { setProcessor(providerDefault); setProcessorOn(false); touch(); }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 14, background: '#fff', border: `1px solid ${LINE}`, borderRadius: 9, padding: '8px 13px', fontSize: 12.5, fontWeight: 700, color: MUTE, cursor: 'pointer', fontFamily: 'inherit' }}
                    >
                      <I n="reset" s={14} c={MUTE} /> Use {providerName}&apos;s standard rate ({pct(providerDefault.percent)})
                    </button>
                  </div>
                )}
              </div>

              {/* ── 2. URI'S COMMISSION ────────────────────────────────────────── */}
              <div style={{ ...CARD, padding: '18px 18px 20px', marginBottom: 16, borderTop: `4px solid ${PINK}` }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ width: 30, height: 30, borderRadius: 9, background: PINK, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <I n="uri" s={16} c="#fff" />
                    </span>
                    <div>
                      <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: -0.2 }}>2. Uri&apos;s commission</div>
                      <div style={{ fontSize: 12.5, color: MUTE, marginTop: 2 }}>
                        What Uri keeps, on the product subtotal (delivery &amp; tax excluded).
                      </div>
                    </div>
                  </div>
                  <Toggle on={enabled} onChange={(v) => { setEnabled(v); touch(); }} color={PINK} />
                </div>

                {!enabled ? (
                  <div style={{ marginTop: 14, padding: '12px 14px', borderRadius: 11, background: '#FBFAFB', border: `1px dashed ${LINE}`, fontSize: 13, color: MUTE }}>
                    Off — Uri keeps nothing. The shop gets everything after {providerName}&apos;s fee.
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14, marginBottom: 4 }}>
                      <div style={{ fontSize: 13, color: MUTE, maxWidth: 560, lineHeight: 1.5 }}>
                        Charge a different rate by order size. The <b>whole order</b> uses the rate of the band it falls into.
                      </div>
                      <button onClick={addBand} style={{ display: 'flex', alignItems: 'center', gap: 6, background: PINK_SOFT, border: `1px solid ${PINK}`, borderRadius: 9, padding: '9px 14px', fontSize: 12.5, fontWeight: 800, color: PINK_DK, cursor: 'pointer', flexShrink: 0 }}>
                        <I n="plus" s={14} c={PINK_DK} /> Add a size band
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
                      {bounded.map((t, i) => {
                        const err = bandErrors[i];
                        const sample = Number(t.up_to_naira) || 0;
                        const s = splitFor(sample);
                        return (
                          <BandCard
                            key={i}
                            index={i}
                            tint={PINK}
                            titleNode={
                              <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 700, color: INK, flexWrap: 'wrap' }}>
                                Orders up to
                                <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                                  <span style={{ position: 'absolute', left: 10, fontSize: 13.5, color: MUTE, pointerEvents: 'none' }}>₦</span>
                                  <input type="number" min={1} value={t.up_to_naira ?? ''} onChange={(e) => setBand(i, { up_to_naira: e.target.value === '' ? 0 : Number(e.target.value) })} style={{ ...input, width: 128, paddingLeft: 22, fontWeight: 800, borderColor: err ? PINK : LINE }} />
                                </span>
                              </span>
                            }
                            onRemove={() => removeBand(i)}
                            percent={t.percent}
                            onPercent={(v) => setBand(i, { percent: v })}
                            cap={t.cap_naira}
                            min={t.min_naira}
                            flat={t.flat_naira}
                            onLimit={(patch) => setBand(i, patch)}
                            input={input}
                            error={err}
                            exampleNode={<SplitLine amount={sample} s={s} providerName={providerName} />}
                          />
                        );
                      })}

                      {/* The fixed, non-deletable top band — guarantees a valid config */}
                      <BandCard
                        index={bounded.length}
                        tint={PINK_DK}
                        locked
                        titleNode={
                          <span style={{ fontSize: 13.5, fontWeight: 800, color: INK }}>
                            {bounded.length ? <>Bigger orders — <b style={{ color: PINK_DK }}>above {naira(maxBound)}</b></> : 'Every order (one flat rate)'}
                          </span>
                        }
                        percent={catchAll.percent}
                        onPercent={(v) => setCatch({ percent: v })}
                        cap={catchAll.cap_naira}
                        min={catchAll.min_naira}
                        flat={catchAll.flat_naira}
                        onLimit={(patch) => setCatch(patch)}
                        input={input}
                        error={catchError}
                        exampleNode={<SplitLine amount={Math.max(maxBound * 2, 50000)} s={splitFor(Math.max(maxBound * 2, 50000))} providerName={providerName} />}
                      />
                    </div>
                  </>
                )}
              </div>

              {/* ── CALCULATOR — the full split ────────────────────────────────── */}
              <div style={{ ...CARD, padding: '18px', marginBottom: 16, background: `linear-gradient(180deg,#fff,${PINK_SOFT})` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <I n="calc" s={17} c={PINK} />
                  <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: -0.2 }}>Try a real sale</div>
                </div>
                <div style={{ fontSize: 12.5, color: MUTE, marginBottom: 14 }}>Type the goods in an order to see the exact Processing fee the customer is charged.</div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
                  <span style={{ fontSize: 13.5, color: INK, fontWeight: 600 }}>Goods in the order</span>
                  <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                    <span style={{ position: 'absolute', left: 11, fontSize: 14, color: MUTE, pointerEvents: 'none' }}>₦</span>
                    <input type="number" min={0} value={amount} onChange={(e) => setAmount(Number(e.target.value))} style={{ ...input, width: 160, paddingLeft: 24, fontWeight: 800 }} />
                  </span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {PRESETS.map((p) => (
                      <button key={p} onClick={() => setAmount(p)} style={{ border: `1px solid ${amount === p ? PINK : LINE}`, background: amount === p ? PINK : '#fff', color: amount === p ? '#fff' : MUTE, borderRadius: 999, padding: '6px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>
                        {naira(p)}
                      </button>
                    ))}
                  </div>
                </div>

                {/* the headline: the Processing fee the customer sees at checkout */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '14px 16px', borderRadius: 12, background: PINK_DK, color: '#fff', marginBottom: 14, flexWrap: 'wrap', boxShadow: '0 4px 14px rgba(224,21,107,.2)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 700 }}>
                    <I n="card" s={16} c="#fff" /> Processing fee the customer pays
                  </span>
                  <span style={{ fontSize: 24, fontWeight: 800, letterSpacing: -0.5, fontVariantNumeric: 'tabular-nums' }}>
                    {naira(calc.fee)} <span style={{ fontWeight: 700, fontSize: 13, opacity: 0.9 }}>({pct(calc.feePct)} of the goods)</span>
                  </span>
                </div>

                {/* what that fee is made of */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 14 }}>
                  <ResultTile icon="card" label={`${providerName}'s share`} value={naira(calc.feeCompany)} note={pct(calc.provPct) + ' of the goods'} accent={PROVIDER} />
                  <ResultTile icon="uri" label="Uri's share" value={naira(calc.feeUri)} note={pct(calc.uriPct) + ' of the goods'} accent={PINK} />
                  <ResultTile icon="store" label="Customer pays in total" value={naira(calc.customerPays)} note="goods + fee (+ delivery, separate)" accent={GREEN} big />
                </div>

                {/* split bar — the two parts of the fee */}
                <div style={{ display: 'flex', height: 34, borderRadius: 10, overflow: 'hidden', border: `1px solid ${LINE}`, fontSize: 11, fontWeight: 800, color: '#fff' }}>
                  <Seg w={(calc.feeCompany / calcFee) * 100} c={PROVIDER} label={naira(calc.feeCompany)} />
                  <Seg w={(calc.feeUri / calcFee) * 100} c={PINK} label={naira(calc.feeUri)} />
                </div>
                <div style={{ display: 'flex', gap: 16, marginTop: 9, flexWrap: 'wrap' }}>
                  <Legend c={PROVIDER} label={`${providerName} (to process the payment)`} />
                  <Legend c={PINK} label="Uri (commission)" />
                </div>

                <div style={{ fontSize: 11.5, color: MUTE, marginTop: 14, lineHeight: 1.5 }}>
                  This is the exact <b>Processing fee</b> the customer sees at checkout, worked out on the goods only — delivery
                  is added on its own and never carries this fee. If a shop turns this off, it absorbs the fee out of its price instead.
                </div>
              </div>

              {/* Note + meta */}
              <div style={{ ...CARD, padding: '16px 18px' }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: MUTE, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 7 }}>Note (optional)</div>
                <input style={input} value={note} maxLength={500} placeholder="Why you're making this change — for the record…" onChange={(e) => { setNote(e.target.value); touch(); }} />
                {data?.config.updated_at && (
                  <div style={{ fontSize: 11.5, color: MUTE, marginTop: 10 }}>
                    Last changed {new Date(data.config.updated_at).toLocaleString()} {data.config.updated_by ? `by ${data.config.updated_by}` : ''}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// A single band card (sized, or the fixed top band).
function BandCard({
  index, tint, titleNode, onRemove, locked, percent, onPercent, cap, min, flat, onLimit, input, error, exampleNode,
}: {
  index: number;
  tint: string;
  titleNode: React.ReactNode;
  onRemove?: () => void;
  locked?: boolean;
  percent: number;
  onPercent: (v: number) => void;
  cap: number;
  min: number;
  flat: number;
  onLimit: (patch: { cap_naira?: number; min_naira?: number; flat_naira?: number }) => void;
  input: CSSProperties;
  error?: string;
  exampleNode: React.ReactNode;
}) {
  const [showAdv, setShowAdv] = useState(false);
  return (
    <div style={{ border: `1px solid ${error ? '#F3C6D6' : LINE}`, borderRadius: 13, overflow: 'hidden', background: '#fff' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '11px 14px', background: PINK_SOFT, borderBottom: `1px solid ${LINE}` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          <span style={{ width: 22, height: 22, borderRadius: 7, background: tint, color: '#fff', fontSize: 11.5, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{index + 1}</span>
          {titleNode}
        </div>
        {!locked && onRemove ? (
          <button onClick={onRemove} aria-label="Remove band" style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 8, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
            <I n="trash" s={15} c="#C0392B" />
          </button>
        ) : (
          <span style={{ fontSize: 11, fontWeight: 800, color: PINK_DK, background: '#fff', border: `1px solid ${LINE}`, borderRadius: 999, padding: '4px 10px', whiteSpace: 'nowrap' }}>always on</span>
        )}
      </div>

      <div style={{ padding: '14px 14px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 14, color: INK, fontWeight: 600 }}>Uri keeps</span>
          <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
            <input type="number" min={0} step={0.1} value={percent} onChange={(e) => onPercent(Number(e.target.value))} style={{ ...input, width: 96, paddingRight: 26, fontSize: 18, fontWeight: 800, color: PINK_DK, textAlign: 'center' }} />
            <span style={{ position: 'absolute', right: 11, fontSize: 15, fontWeight: 800, color: PINK_DK, pointerEvents: 'none' }}>%</span>
          </span>
          <span style={{ fontSize: 14, color: INK, fontWeight: 600 }}>of the order</span>
          <button onClick={() => setShowAdv((s) => !s)} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: PINK_DK, fontSize: 12.5, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' }}>
            {showAdv ? 'Hide limits' : 'Limits (floor, cap, add-on)…'}
          </button>
        </div>

        {showAdv && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginTop: 14 }}>
            <LimitField label="Least Uri takes" help="A floor. Uri never charges less than this on an order in this band. Leave 0 for no floor." value={min} onChange={(v) => onLimit({ min_naira: v })} input={input} />
            <LimitField label="Most Uri takes" help="A cap. Uri never charges more than this, even on a big order. Leave 0 for no cap." value={cap} onChange={(v) => onLimit({ cap_naira: v })} input={input} />
            <LimitField label="Fixed add-on" help="A flat amount added on top of the %, on every order in this band. Leave 0 for none." value={flat} onChange={(v) => onLimit({ flat_naira: v })} input={input} />
          </div>
        )}

        {error ? (
          <div style={{ fontSize: 12, color: '#B0184F', fontWeight: 700, marginTop: 12 }}>{error}</div>
        ) : (
          <div style={{ marginTop: 14 }}>{exampleNode}</div>
        )}
      </div>
    </div>
  );
}

// One-line full split for a band's example amount: what Paystack keeps, what Uri keeps, what the shop gets.
function SplitLine({ amount, s, providerName }: { amount: number; s: Split; providerName: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 12px', borderRadius: 9, background: '#FBFAFB', border: `1px dashed ${LINE}`, fontSize: 12.5, color: MUTE, flexWrap: 'wrap' }}>
      <I n="spark" s={14} c={PINK} />
      On <b style={{ color: INK }}>{naira(amount)}</b> of goods, the customer&apos;s fee is
      <b style={{ color: PINK_DK }}>{naira(s.fee)}</b> <span style={{ color: MUTE }}>({pct(s.feePct)})</span>
      <span style={{ color: MUTE }}>—</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <Dot c={PROVIDER} /> {providerName} <b style={{ color: PROVIDER }}>{naira(s.feeCompany)}</b>
      </span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <Dot c={PINK} /> Uri <b style={{ color: PINK_DK }}>{naira(s.feeUri)}</b>
      </span>
    </div>
  );
}

function Dot({ c }: { c: string }) {
  return <span style={{ width: 8, height: 8, borderRadius: '50%', background: c, display: 'inline-block' }} />;
}

function Toggle({ on, onChange, color = PINK }: { on: boolean; onChange: (v: boolean) => void; color?: string }) {
  return (
    <button onClick={() => onChange(!on)} aria-pressed={on} style={{ width: 50, height: 29, borderRadius: 999, border: 'none', cursor: 'pointer', background: on ? color : '#cfc9d4', position: 'relative', transition: 'background .15s', flexShrink: 0 }}>
      <span style={{ position: 'absolute', top: 3, left: on ? 24 : 3, width: 23, height: 23, borderRadius: '50%', background: '#fff', transition: 'left .15s', boxShadow: '0 1px 3px rgba(0,0,0,.25)' }} />
    </button>
  );
}

function LimitField({ label, help, value, onChange, input }: { label: string; help: string; value: number; onChange: (v: number) => void; input: CSSProperties }) {
  return (
    <div>
      <div style={{ fontSize: 12, fontWeight: 700, color: INK, marginBottom: 5 }}>{label}</div>
      <span style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <span style={{ position: 'absolute', left: 11, fontSize: 13.5, color: MUTE, pointerEvents: 'none' }}>₦</span>
        <input type="number" min={0} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ ...input, paddingLeft: 22 }} />
      </span>
      <div style={{ fontSize: 11, color: MUTE, marginTop: 5, lineHeight: 1.4 }}>{help}</div>
    </div>
  );
}

function ResultTile({ icon, label, value, note, accent, big }: { icon: string; label: string; value: string; note?: string; accent: string; big?: boolean }) {
  return (
    <div style={{ border: `1px solid ${accent}22`, borderRadius: 12, padding: '14px 15px', background: '#fff' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
        <I n={icon} s={14} c={accent} />
        <span style={{ fontSize: 11, color: MUTE, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.3 }}>{label}</span>
      </div>
      <div style={{ fontSize: big ? 23 : 20, fontWeight: 800, color: accent, letterSpacing: -0.5, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      {note && <div style={{ fontSize: 11.5, color: MUTE, marginTop: 3 }}>{note}</div>}
    </div>
  );
}

function Seg({ w, c, label }: { w: number; c: string; label: string }) {
  return (
    <span style={{ width: `${w}%`, background: c, display: 'flex', alignItems: 'center', justifyContent: 'center', whiteSpace: 'nowrap', overflow: 'hidden' }} title={label}>
      {w > 12 ? label : ''}
    </span>
  );
}

function Legend({ c, label }: { c: string; label: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: MUTE, fontWeight: 600 }}>
      <span style={{ width: 11, height: 11, borderRadius: 3, background: c }} />
      {label}
    </span>
  );
}

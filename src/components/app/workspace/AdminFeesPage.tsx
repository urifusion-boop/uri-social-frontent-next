'use client';

/**
 * Admin — Checkout Fees
 * The CEO sets Uri's own commission on checkout sales here: a banded tier table,
 * fully configurable, no hard-coded rate. Written to be understood by a non-technical
 * owner — plain language, per-field explanations, and a live worked example on every band.
 * The payment provider's own fee (Paystack 1.5% …) is shown for reference but set by the
 * provider, not here.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  AdminService,
  type CheckoutFeeConfig,
  type CheckoutFeeTier,
  type CheckoutFeePreview,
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
    info: (
      <>
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="16" x2="12" y2="12" />
        <line x1="12" y1="8" x2="12.01" y2="8" />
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
    spark: <path d="M12 2l2.4 5.8L20 9l-5.6 2.4L12 17l-2.4-5.6L4 9l5.6-1.2L12 2z" />,
  };
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {p[n]}
    </svg>
  );
};

const naira = (n: number) => '₦' + Math.round(n ?? 0).toLocaleString();
const PRESETS = [5000, 20000, 50000, 100000];

const emptyTier = (): CheckoutFeeTier => ({
  up_to_naira: 20000,
  percent: 1,
  cap_naira: 0,
  min_naira: 0,
  flat_naira: 0,
});

// Mirror of the backend's banded math (cap → min → cap), for the live per-band example.
function tierFee(amountNaira: number, t: CheckoutFeeTier): number {
  let fee = (amountNaira * (t.percent || 0)) / 100 + (t.flat_naira || 0);
  if (t.cap_naira) fee = Math.min(fee, t.cap_naira);
  if (t.min_naira) fee = Math.max(fee, t.min_naira);
  if (t.cap_naira) fee = Math.min(fee, t.cap_naira);
  return Math.max(0, Math.round(fee));
}

export default function AdminFeesPage({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<CheckoutFeeConfig | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [tiers, setTiers] = useState<CheckoutFeeTier[]>([]);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [amount, setAmount] = useState(30000);
  const [preview, setPreview] = useState<CheckoutFeePreview | null>(null);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await AdminService.getCheckoutFees();
      setData(d);
      setEnabled(d.config.enabled);
      setTiers(d.config.tiers.length ? d.config.tiers : [{ ...emptyTier(), up_to_naira: null }]);
      setNote(d.config.note || '');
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

  const runPreview = useCallback(async (amt: number) => {
    try {
      setPreview(await AdminService.previewCheckoutFee(Math.max(0, amt)));
    } catch {
      setPreview(null);
    }
  }, []);

  useEffect(() => {
    if (previewTimer.current) clearTimeout(previewTimer.current);
    previewTimer.current = setTimeout(() => runPreview(amount), 300);
    return () => {
      if (previewTimer.current) clearTimeout(previewTimer.current);
    };
  }, [amount, runPreview, tiers, enabled]);

  const bounded = useMemo(() => tiers.filter((t) => t.up_to_naira !== null), [tiers]);
  const catchAll = useMemo(() => tiers.find((t) => t.up_to_naira === null) ?? null, [tiers]);
  const maxBound = useMemo(
    () => bounded.reduce((m, t) => Math.max(m, t.up_to_naira || 0), 0),
    [bounded],
  );

  const mutate = (fn: (ts: CheckoutFeeTier[]) => CheckoutFeeTier[]) => {
    setTiers((ts) => fn(ts));
    setDirty(true);
  };
  const setTier = (index: number, patch: Partial<CheckoutFeeTier>) =>
    mutate((ts) => ts.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  const addTier = () =>
    mutate((ts) => {
      const idx = ts.findIndex((t) => t.up_to_naira === null);
      const at = idx === -1 ? ts.length : idx;
      const next = [...ts];
      next.splice(at, 0, emptyTier());
      return next;
    });
  const removeTier = (index: number) => mutate((ts) => ts.filter((_, i) => i !== index));

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const d = await AdminService.saveCheckoutFees({ enabled, tiers, note });
      setData(d);
      setTiers(d.config.tiers);
      setDirty(false);
      setMsg({ kind: 'ok', text: 'Saved. Every new order uses this straight away.' });
      runPreview(amount);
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

  const prov = data?.provider;
  const providerLine = prov
    ? `${prov.percent ?? 0}%${prov.flat_naira ? ` + ${naira(prov.flat_naira)}` : ''}${prov.cap_naira ? `, max ${naira(prov.cap_naira)}` : ''}`
    : '—';

  const split = preview
    ? {
        shop: preview.shop_receives_naira,
        uri: preview.uri_fee_naira,
        provider: preview.provider_fee_naira,
        total: Math.max(1, preview.shop_receives_naira + preview.uri_fee_naira + preview.provider_fee_naira),
      }
    : null;

  // A representative order amount for a band's live example.
  const sampleFor = (t: CheckoutFeeTier): number => {
    if (t.up_to_naira !== null) return t.up_to_naira; // top of the band
    return Math.max(maxBound * 2, 50000); // catch-all: something above the last bound
  };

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
      <div
        style={{
          padding: '18px 28px',
          borderBottom: `1px solid ${LINE}`,
          background: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexShrink: 0,
          gap: 16,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button
            onClick={onBack}
            aria-label="Back"
            style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 9, width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
          >
            <I n="back" s={18} c={INK} />
          </button>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, letterSpacing: -0.3 }}>Checkout Fees</h1>
            <p style={{ fontSize: 12.5, color: MUTE, margin: '3px 0 0' }}>
              Set how much <b style={{ color: PINK }}>Uri</b> keeps on every checkout sale.
            </p>
          </div>
        </div>
        <button
          onClick={save}
          disabled={saving || loading || !dirty}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: dirty ? `linear-gradient(135deg,${PINK_DK},${PINK})` : '#EDE9ED',
            color: dirty ? '#fff' : MUTE,
            border: 'none',
            borderRadius: 10,
            padding: '11px 20px',
            fontSize: 13.5,
            fontWeight: 800,
            cursor: saving || loading || !dirty ? 'default' : 'pointer',
            opacity: saving || loading ? 0.6 : 1,
            boxShadow: dirty ? '0 3px 12px rgba(224,21,107,.3)' : 'none',
            transition: 'all .15s',
          }}
        >
          <I n="save" s={16} c={dirty ? '#fff' : MUTE} />
          {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
        </button>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 22 }}>
        <div style={{ maxWidth: 940, margin: '0 auto' }}>
          {msg && (
            <div
              style={{
                ...CARD,
                padding: '12px 16px',
                marginBottom: 16,
                background: msg.kind === 'ok' ? '#EAF8EF' : PINK_SOFT,
                borderColor: msg.kind === 'ok' ? '#B7E4C7' : '#F3C6D6',
                color: msg.kind === 'ok' ? '#1A7E43' : '#B0184F',
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {msg.text}
            </div>
          )}

          {loading ? (
            <div style={{ ...CARD, padding: 20, color: MUTE }}>Loading…</div>
          ) : (
            <>
              {/* HERO — how it works, in plain language */}
              <div
                style={{
                  borderRadius: 16,
                  padding: '20px 22px',
                  marginBottom: 16,
                  background: `linear-gradient(135deg,${PINK_DK},${PINK})`,
                  color: '#fff',
                  boxShadow: '0 6px 20px rgba(224,21,107,.22)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: 15, letterSpacing: -0.2 }}>
                  <I n="spark" s={17} c="#fff" /> How the money splits
                </div>
                <p style={{ fontSize: 13.5, lineHeight: 1.6, margin: '8px 0 14px', color: 'rgba(255,255,255,.95)', maxWidth: 680 }}>
                  When a customer pays, the money is split three ways. The <b>shop</b> keeps most of it. The{' '}
                  <b>payment company</b> ({prov?.name || 'Paystack'}) takes its own fee. And <b>Uri</b> keeps the
                  percentage you set below. You only control Uri&apos;s share.
                </p>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <WhoChip color="#fff" ink={GREEN} icon="store" label="Shop keeps the rest" />
                  <WhoChip color="#fff" ink={PINK} icon="uri" label="Uri keeps your %" />
                  <WhoChip color="#fff" ink={PROVIDER} icon="card" label={`${prov?.name || 'Provider'} takes its fee`} />
                </div>
              </div>

              {/* Summary tiles */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, marginBottom: 16 }}>
                <Tile icon="uri" tint={PINK} label="Uri's commission" value={enabled ? `${bounded.length + (catchAll ? 1 : 0)} size band${bounded.length + (catchAll ? 1 : 0) === 1 ? '' : 's'}` : 'Turned off'} sub={enabled ? 'by order size, below' : 'Uri keeps nothing'} />
                <Tile icon="card" tint={PROVIDER} label={`${prov?.name || 'Provider'} fee`} value={providerLine} sub="set by them, not here" />
                <Tile icon="calc" tint={GREEN} label="Charged on" value="Product subtotal" sub="delivery & tax excluded" />
              </div>

              {/* Enable */}
              <div style={{ ...CARD, padding: '16px 18px', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderLeft: `4px solid ${enabled ? PINK : '#d9d4dd'}` }}>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 800, letterSpacing: -0.2 }}>Charge a Uri commission</div>
                  <div style={{ fontSize: 12.5, color: MUTE, marginTop: 3 }}>
                    {enabled
                      ? 'On — Uri keeps a share of every sale, using the bands below.'
                      : 'Off — Uri keeps nothing; the shop gets everything after the payment company fee.'}
                  </div>
                </div>
                <Toggle on={enabled} onChange={(v) => { setEnabled(v); setDirty(true); }} />
              </div>

              {/* TIERS — the heart of the page, in plain language */}
              <div style={{ ...CARD, padding: '18px 18px 20px', marginBottom: 16, opacity: enabled ? 1 : 0.55, pointerEvents: enabled ? 'auto' : 'none' }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 4 }}>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: -0.2 }}>Uri&apos;s fee, by order size</div>
                    <div style={{ fontSize: 12.5, color: MUTE, marginTop: 3, maxWidth: 560, lineHeight: 1.5 }}>
                      Charge a different percentage depending on how big the order is. The <b>whole order</b> uses the
                      rate of the band it falls into. The last band covers every order above your biggest size.
                    </div>
                  </div>
                  <button
                    onClick={addTier}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, background: PINK_SOFT, border: `1px solid ${PINK}`, borderRadius: 9, padding: '9px 14px', fontSize: 12.5, fontWeight: 800, color: PINK_DK, cursor: 'pointer', flexShrink: 0 }}
                  >
                    <I n="plus" s={14} c={PINK_DK} /> Add a size band
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 16 }}>
                  {tiers.map((t, i) => {
                    const isCatch = t.up_to_naira === null;
                    const sample = sampleFor(t);
                    const feeAtSample = tierFee(sample, t);
                    const effPct = sample > 0 ? ((feeAtSample / sample) * 100).toFixed(feeAtSample / sample < 0.1 ? 2 : 1) : '0';
                    return (
                      <div key={i} style={{ border: `1px solid ${LINE}`, borderRadius: 13, overflow: 'hidden', background: '#fff' }}>
                        {/* band header */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '11px 14px', background: PINK_SOFT, borderBottom: `1px solid ${LINE}` }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                            <span style={{ width: 22, height: 22, borderRadius: 7, background: PINK, color: '#fff', fontSize: 11.5, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                              {i + 1}
                            </span>
                            {isCatch ? (
                              <span style={{ fontSize: 13.5, fontWeight: 800, color: INK }}>
                                Orders <b style={{ color: PINK_DK }}>above {naira(maxBound)}</b>
                              </span>
                            ) : (
                              <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13.5, fontWeight: 700, color: INK, flexWrap: 'wrap' }}>
                                Orders up to
                                <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                                  <span style={{ position: 'absolute', left: 10, fontSize: 13.5, color: MUTE, pointerEvents: 'none' }}>₦</span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={t.up_to_naira ?? ''}
                                    onChange={(e) => setTier(i, { up_to_naira: e.target.value === '' ? 0 : Number(e.target.value) })}
                                    style={{ ...input, width: 128, paddingLeft: 22, fontWeight: 800 }}
                                  />
                                </span>
                              </span>
                            )}
                          </div>
                          {!isCatch && (
                            <button onClick={() => removeTier(i)} aria-label="Remove band" style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 8, width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
                              <I n="trash" s={15} c="#C0392B" />
                            </button>
                          )}
                        </div>

                        {/* the one thing that matters: the % */}
                        <div style={{ padding: '14px 14px 4px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <span style={{ fontSize: 14, color: INK, fontWeight: 600 }}>Uri keeps</span>
                            <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                              <input
                                type="number"
                                min={0}
                                step={0.1}
                                value={t.percent}
                                onChange={(e) => setTier(i, { percent: Number(e.target.value) })}
                                style={{ ...input, width: 96, paddingRight: 26, fontSize: 18, fontWeight: 800, color: PINK_DK, textAlign: 'center' }}
                              />
                              <span style={{ position: 'absolute', right: 11, fontSize: 15, fontWeight: 800, color: PINK_DK, pointerEvents: 'none' }}>%</span>
                            </span>
                            <span style={{ fontSize: 14, color: INK, fontWeight: 600 }}>of the order</span>
                          </div>

                          {/* advanced limits with plain-language help */}
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginTop: 14 }}>
                            <LimitField
                              label="Least Uri takes"
                              help="A floor. Uri never charges less than this on an order in this band. Leave 0 for no floor."
                              value={t.min_naira}
                              onChange={(v) => setTier(i, { min_naira: v })}
                              input={input}
                            />
                            <LimitField
                              label="Most Uri takes"
                              help="A cap. Uri never charges more than this, even on a big order. Leave 0 for no cap."
                              value={t.cap_naira}
                              onChange={(v) => setTier(i, { cap_naira: v })}
                              input={input}
                            />
                            <LimitField
                              label="Fixed add-on"
                              help="A flat amount added on top of the %, on every order in this band. Leave 0 for none."
                              value={t.flat_naira}
                              onChange={(v) => setTier(i, { flat_naira: v })}
                              input={input}
                            />
                          </div>

                          {/* live example */}
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 14, padding: '9px 12px', borderRadius: 9, background: '#FBFAFB', border: `1px dashed ${LINE}`, fontSize: 12.5, color: MUTE, flexWrap: 'wrap' }}>
                            <I n="spark" s={14} c={PINK} />
                            On a <b style={{ color: INK }}>{naira(sample)}</b> order, Uri keeps{' '}
                            <b style={{ color: PINK_DK, fontSize: 13.5 }}>{naira(feeAtSample)}</b>
                            <span style={{ color: MUTE }}>(that&apos;s about {effPct}%).</span>
                          </div>
                        </div>
                        <div style={{ height: 8 }} />
                      </div>
                    );
                  })}
                </div>

                {!catchAll && (
                  <div style={{ fontSize: 12.5, color: '#C0392B', marginTop: 12, fontWeight: 600 }}>
                    Add a top band so every order is covered — the last band should read “Orders above …”.
                  </div>
                )}
                {bounded.length === 0 && catchAll && (
                  <div style={{ fontSize: 12.5, color: MUTE, marginTop: 12 }}>
                    One flat rate for every order. Add a size band to charge different rates for small vs large orders.
                  </div>
                )}
              </div>

              {/* CALCULATOR */}
              <div style={{ ...CARD, padding: '18px', marginBottom: 16, background: `linear-gradient(180deg,#fff,${PINK_SOFT})` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <I n="calc" s={17} c={PINK} />
                  <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: -0.2 }}>Try a real sale</div>
                </div>
                <div style={{ fontSize: 12.5, color: MUTE, marginBottom: 14 }}>Type any order amount to see exactly who gets what.</div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                  <span style={{ fontSize: 13.5, color: INK, fontWeight: 600 }}>A customer pays</span>
                  <span style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                    <span style={{ position: 'absolute', left: 11, fontSize: 14, color: MUTE, pointerEvents: 'none' }}>₦</span>
                    <input type="number" min={0} value={amount} onChange={(e) => setAmount(Number(e.target.value))} style={{ ...input, width: 160, paddingLeft: 24, fontWeight: 800 }} />
                  </span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {PRESETS.map((p) => (
                      <button
                        key={p}
                        onClick={() => setAmount(p)}
                        style={{ border: `1px solid ${amount === p ? PINK : LINE}`, background: amount === p ? PINK : '#fff', color: amount === p ? '#fff' : MUTE, borderRadius: 999, padding: '6px 12px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                      >
                        {naira(p)}
                      </button>
                    ))}
                  </div>
                </div>

                {preview && split && (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 16 }}>
                      <ResultTile icon="store" label="Shop receives" value={naira(preview.shop_receives_naira)} accent={GREEN} big />
                      <ResultTile icon="uri" label={`Uri keeps (${preview.uri_percent_effective}%)`} value={naira(preview.uri_fee_naira)} accent={PINK} big />
                      <ResultTile icon="card" label={`${preview.provider_name || 'Provider'} takes`} value={naira(preview.provider_fee_naira)} accent={PROVIDER} />
                    </div>

                    {/* split bar */}
                    <div style={{ display: 'flex', height: 34, borderRadius: 10, overflow: 'hidden', border: `1px solid ${LINE}`, fontSize: 11, fontWeight: 800, color: '#fff' }}>
                      <Seg w={(split.shop / split.total) * 100} c={GREEN} label={naira(split.shop)} />
                      <Seg w={(split.uri / split.total) * 100} c={PINK} label={naira(split.uri)} />
                      <Seg w={(split.provider / split.total) * 100} c={PROVIDER} label={naira(split.provider)} />
                    </div>
                    <div style={{ display: 'flex', gap: 16, marginTop: 9, flexWrap: 'wrap' }}>
                      <Legend c={GREEN} label="Shop" />
                      <Legend c={PINK} label="Uri" />
                      <Legend c={PROVIDER} label={preview.provider_name || 'Provider'} />
                    </div>
                  </>
                )}

                <div style={{ fontSize: 11.5, color: MUTE, marginTop: 14, lineHeight: 1.5 }}>
                  This assumes the shop absorbs the fees. If a shop chooses to pass fees to the customer, the customer
                  pays these on top and the shop still receives the full {naira(amount)}.
                </div>
              </div>

              {/* Note + meta */}
              <div style={{ ...CARD, padding: '16px 18px' }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: MUTE, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 7 }}>Note (optional)</div>
                <input
                  style={input}
                  value={note}
                  maxLength={500}
                  placeholder="Why you're making this change — for the record…"
                  onChange={(e) => { setNote(e.target.value); setDirty(true); }}
                />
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

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!on)}
      aria-pressed={on}
      style={{ width: 50, height: 29, borderRadius: 999, border: 'none', cursor: 'pointer', background: on ? PINK : '#cfc9d4', position: 'relative', transition: 'background .15s', flexShrink: 0 }}
    >
      <span style={{ position: 'absolute', top: 3, left: on ? 24 : 3, width: 23, height: 23, borderRadius: '50%', background: '#fff', transition: 'left .15s', boxShadow: '0 1px 3px rgba(0,0,0,.25)' }} />
    </button>
  );
}

function WhoChip({ color, ink, icon, label }: { color: string; ink: string; icon: string; label: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, background: color, borderRadius: 999, padding: '6px 12px 6px 9px' }}>
      <span style={{ width: 20, height: 20, borderRadius: '50%', background: ink, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <I n={icon} s={12} c="#fff" />
      </span>
      <span style={{ fontSize: 12, fontWeight: 800, color: ink }}>{label}</span>
    </span>
  );
}

function Tile({ icon, tint, label, value, sub }: { icon: string; tint: string; label: string; value: string; sub: string }) {
  return (
    <div style={{ ...CARD, padding: '14px 16px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
        <span style={{ width: 24, height: 24, borderRadius: 7, background: tint, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <I n={icon} s={14} c="#fff" />
        </span>
        <span style={{ fontSize: 11.5, color: MUTE, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.3 }}>{label}</span>
      </div>
      <div style={{ fontSize: 18, fontWeight: 800, letterSpacing: -0.3, color: INK, lineHeight: 1.25, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
      <div style={{ fontSize: 11.5, color: MUTE, marginTop: 2 }}>{sub}</div>
    </div>
  );
}

function LimitField({
  label,
  help,
  value,
  onChange,
  input,
}: {
  label: string;
  help: string;
  value: number;
  onChange: (v: number) => void;
  input: CSSProperties;
}) {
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

function ResultTile({ icon, label, value, accent, big }: { icon: string; label: string; value: string; accent: string; big?: boolean }) {
  return (
    <div style={{ border: `1px solid ${accent}22`, borderRadius: 12, padding: '14px 15px', background: '#fff' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 8 }}>
        <I n={icon} s={14} c={accent} />
        <span style={{ fontSize: 11, color: MUTE, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.3 }}>{label}</span>
      </div>
      <div style={{ fontSize: big ? 23 : 20, fontWeight: 800, color: accent, letterSpacing: -0.5, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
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

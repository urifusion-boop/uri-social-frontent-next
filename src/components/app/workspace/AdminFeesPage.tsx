'use client';

/**
 * Admin — Checkout Fees
 * The CEO sets Uri's own commission on checkout sales here: a banded tier table,
 * fully configurable, no hard-coded rate. The payment provider's own fee
 * (Paystack 1.5% …) is shown for reference but set by the provider, not here.
 * A live calculator shows exactly what Uri keeps, what the payment company
 * takes, and what the shop receives for any sale amount.
 *
 * Matches the AI Usage admin page's design language (full-height flex layout,
 * Urbanist, shadowed cards, KPI tiles, gradient primary button).
 */

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  AdminService,
  type CheckoutFeeConfig,
  type CheckoutFeeTier,
  type CheckoutFeePreview,
} from '@/src/api/AdminService';

const PINK = '#E0156B';
const INK = '#1a1320';
const MUTE = '#6b6472';
const LINE = 'rgba(0,0,0,.07)';
const GREEN = '#1A9D55';
const PROVIDER = '#7A3FF2';
const CARD: CSSProperties = {
  background: '#fff',
  border: `1px solid ${LINE}`,
  borderRadius: 14,
  boxShadow: '0 1px 2px rgba(16,12,20,.04)',
};

// ── inline icon set (matches the AI Usage page's hand-rolled style) ──────────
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
        <line x1="8" y1="10" x2="8" y2="10" />
        <line x1="12" y1="10" x2="12" y2="10" />
        <line x1="16" y1="10" x2="16" y2="10" />
        <line x1="8" y1="14" x2="8" y2="14" />
        <line x1="12" y1="14" x2="12" y2="14" />
        <line x1="16" y1="14" x2="16" y2="18" />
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
  };
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {p[n]}
    </svg>
  );
};

const naira = (n: number) =>
  '₦' + (n ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
const PRESETS = [5000, 20000, 50000, 100000];

const emptyTier = (): CheckoutFeeTier => ({
  up_to_naira: 20000,
  percent: 1,
  cap_naira: 0,
  min_naira: 0,
  flat_naira: 0,
});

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
      setMsg({ kind: 'ok', text: 'Saved. New orders use this straight away.' });
      runPreview(amount);
    } catch (e: unknown) {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        'Could not save — check the tiers.';
      setMsg({ kind: 'err', text: detail });
    } finally {
      setSaving(false);
    }
  };

  const input: CSSProperties = {
    width: '100%',
    border: `1px solid ${LINE}`,
    borderRadius: 9,
    padding: '9px 10px',
    fontSize: 13.5,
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

  // split bar proportions (guard against div-by-zero)
  const split = preview
    ? {
        shop: preview.shop_receives_naira,
        uri: preview.uri_fee_naira,
        provider: preview.provider_fee_naira,
        total: Math.max(1, preview.shop_receives_naira + preview.uri_fee_naira + preview.provider_fee_naira),
      }
    : null;

  return (
    <div
      style={{
        width: '100%',
        height: '100vh',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        background: '#fafafa',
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
              What Uri keeps on each sale — tiered and fully configurable.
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
            background: dirty ? `linear-gradient(135deg,#C21A5B,${PINK})` : '#EDE9ED',
            color: dirty ? '#fff' : MUTE,
            border: 'none',
            borderRadius: 9,
            padding: '10px 18px',
            fontSize: 13,
            fontWeight: 700,
            cursor: saving || loading || !dirty ? 'default' : 'pointer',
            opacity: saving || loading ? 0.6 : 1,
            boxShadow: dirty ? '0 2px 8px rgba(194,24,91,.22)' : 'none',
            transition: 'all .15s',
          }}
        >
          <I n="save" s={16} c={dirty ? '#fff' : MUTE} />
          {saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}
        </button>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 22 }}>
        <div style={{ maxWidth: 960, margin: '0 auto' }}>
          {msg && (
            <div
              style={{
                ...CARD,
                padding: '12px 16px',
                marginBottom: 16,
                background: msg.kind === 'ok' ? '#EAF8EF' : '#FDF2F7',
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
              {/* Top summary tiles */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 16 }}>
                <div style={{ ...CARD, padding: '14px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: MUTE, marginBottom: 8 }}>
                    <I n="uri" s={15} c={PINK} />
                    <span style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.3 }}>Uri commission</span>
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.5, color: enabled ? INK : MUTE }}>
                    {enabled ? `${bounded.length + (catchAll ? 1 : 0)} tier${bounded.length + (catchAll ? 1 : 0) === 1 ? '' : 's'}` : 'Off'}
                  </div>
                </div>
                <div style={{ ...CARD, padding: '14px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: MUTE, marginBottom: 8 }}>
                    <I n="card" s={15} c={PROVIDER} />
                    <span style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.3 }}>
                      {prov?.name || 'Provider'} fee
                    </span>
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: -0.5, color: INK, fontVariantNumeric: 'tabular-nums' }}>{providerLine}</div>
                </div>
                <div style={{ ...CARD, padding: '14px 16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: MUTE, marginBottom: 8 }}>
                    <I n="calc" s={15} c={GREEN} />
                    <span style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.3 }}>Fee basis</span>
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: -0.3, color: INK, lineHeight: 1.3 }}>Product subtotal</div>
                  <div style={{ fontSize: 11.5, color: MUTE, marginTop: 2 }}>delivery &amp; tax excluded</div>
                </div>
              </div>

              {/* Provider reference */}
              <div style={{ ...CARD, padding: '14px 18px', marginBottom: 16, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <I n="info" s={18} c={PROVIDER} />
                <div style={{ fontSize: 13, color: INK, lineHeight: 1.55 }}>
                  <b style={{ textTransform: 'capitalize' }}>{prov?.name || 'The payment company'}</b> takes <b>{providerLine}</b> on
                  every sale. That is the payment company&apos;s own charge — fixed by them, not set here. Everything below is{' '}
                  <b>Uri&apos;s</b> cut only, and it stacks on top of the provider fee.
                </div>
              </div>

              {/* Enable */}
              <div style={{ ...CARD, padding: '16px 18px', marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 800, letterSpacing: -0.2 }}>Charge a Uri commission</div>
                  <div style={{ fontSize: 12.5, color: MUTE, marginTop: 2 }}>
                    {enabled ? 'On — Uri keeps a cut of each sale, by the tiers below.' : 'Off — Uri keeps nothing; the shop gets everything after the provider fee.'}
                  </div>
                </div>
                <Toggle
                  on={enabled}
                  onChange={(v) => {
                    setEnabled(v);
                    setDirty(true);
                  }}
                />
              </div>

              {/* Tiers */}
              <div style={{ ...CARD, padding: '16px 18px', marginBottom: 16, opacity: enabled ? 1 : 0.55, pointerEvents: enabled ? 'auto' : 'none' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 4 }}>
                  <div>
                    <div style={{ fontSize: 14.5, fontWeight: 800, letterSpacing: -0.2 }}>Rate tiers</div>
                    <div style={{ fontSize: 12, color: MUTE, marginTop: 2 }}>
                      A sale&apos;s product subtotal decides one rate for the whole order (banded). Leave cap / min / flat at 0 for none.
                    </div>
                  </div>
                  <button
                    onClick={addTier}
                    style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#fff', border: `1px solid ${LINE}`, borderRadius: 8, padding: '8px 13px', fontSize: 12.5, fontWeight: 700, color: PINK, cursor: 'pointer', flexShrink: 0 }}
                  >
                    <I n="plus" s={14} c={PINK} /> Add tier
                  </button>
                </div>

                <div style={{ marginTop: 14, overflowX: 'auto' }}>
                  <div style={{ minWidth: 560 }}>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1.3fr 0.8fr 1fr 1fr 1fr 34px',
                        gap: 8,
                        fontSize: 11,
                        fontWeight: 700,
                        color: MUTE,
                        textTransform: 'uppercase',
                        letterSpacing: 0.4,
                        marginBottom: 8,
                      }}
                    >
                      <span>Up to (₦)</span>
                      <span>Rate %</span>
                      <span>Max fee ₦</span>
                      <span>Min fee ₦</span>
                      <span>Flat ₦</span>
                      <span />
                    </div>

                    {tiers.map((t, i) => {
                      const isCatch = t.up_to_naira === null;
                      return (
                        <div key={i} style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.8fr 1fr 1fr 1fr 34px', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                          {isCatch ? (
                            <div style={{ ...input, background: '#F7F4F7', color: MUTE, fontWeight: 700, display: 'flex', alignItems: 'center' }}>and above</div>
                          ) : (
                            <input type="number" min={1} style={input} value={t.up_to_naira ?? ''} onChange={(e) => setTier(i, { up_to_naira: e.target.value === '' ? 0 : Number(e.target.value) })} />
                          )}
                          <input type="number" min={0} step={0.1} style={input} value={t.percent} onChange={(e) => setTier(i, { percent: Number(e.target.value) })} />
                          <input type="number" min={0} style={input} value={t.cap_naira} onChange={(e) => setTier(i, { cap_naira: Number(e.target.value) })} />
                          <input type="number" min={0} style={input} value={t.min_naira} onChange={(e) => setTier(i, { min_naira: Number(e.target.value) })} />
                          <input type="number" min={0} style={input} value={t.flat_naira} onChange={(e) => setTier(i, { flat_naira: Number(e.target.value) })} />
                          {isCatch ? (
                            <span />
                          ) : (
                            <button onClick={() => removeTier(i)} aria-label="Remove tier" style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', justifyContent: 'center' }}>
                              <I n="trash" s={16} c="#C0392B" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {!catchAll && (
                  <div style={{ fontSize: 12, color: '#C0392B', marginTop: 6, fontWeight: 600 }}>
                    Add a top band — the last row should be “and above” so every sale is covered.
                  </div>
                )}
                {bounded.length === 0 && catchAll && (
                  <div style={{ fontSize: 12, color: MUTE, marginTop: 6 }}>One flat rate for every sale. Add a tier to charge different rates by size.</div>
                )}
              </div>

              {/* Calculator */}
              <div style={{ ...CARD, padding: '16px 18px', marginBottom: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                  <I n="calc" s={16} c={PINK} />
                  <div style={{ fontSize: 14.5, fontWeight: 800, letterSpacing: -0.2 }}>Try a sale</div>
                </div>
                <div style={{ fontSize: 12, color: MUTE, marginBottom: 14 }}>See exactly who gets what for any product subtotal.</div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
                  <span style={{ fontSize: 13, color: MUTE }}>Products worth</span>
                  <input type="number" min={0} style={{ ...input, width: 150 }} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {PRESETS.map((p) => (
                      <button
                        key={p}
                        onClick={() => setAmount(p)}
                        style={{ border: `1px solid ${amount === p ? PINK : LINE}`, background: amount === p ? '#FDF1F6' : '#fff', color: amount === p ? PINK : MUTE, borderRadius: 999, padding: '5px 11px', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                      >
                        {naira(p)}
                      </button>
                    ))}
                  </div>
                </div>

                {preview && split && (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 14 }}>
                      <ResultTile icon="store" label="Shop receives" value={naira(preview.shop_receives_naira)} accent={GREEN} />
                      <ResultTile icon="uri" label={`Uri keeps (${preview.uri_percent_effective}%)`} value={naira(preview.uri_fee_naira)} accent={PINK} />
                      <ResultTile icon="card" label={`${preview.provider_name || 'Provider'} takes`} value={naira(preview.provider_fee_naira)} accent={PROVIDER} />
                    </div>

                    {/* split bar */}
                    <div style={{ display: 'flex', height: 14, borderRadius: 8, overflow: 'hidden', border: `1px solid ${LINE}` }}>
                      <span style={{ width: `${(split.shop / split.total) * 100}%`, background: GREEN }} title={`Shop ${naira(split.shop)}`} />
                      <span style={{ width: `${(split.uri / split.total) * 100}%`, background: PINK }} title={`Uri ${naira(split.uri)}`} />
                      <span style={{ width: `${(split.provider / split.total) * 100}%`, background: PROVIDER }} title={`Provider ${naira(split.provider)}`} />
                    </div>
                    <div style={{ display: 'flex', gap: 16, marginTop: 8, flexWrap: 'wrap' }}>
                      <Legend c={GREEN} label="Shop" />
                      <Legend c={PINK} label="Uri" />
                      <Legend c={PROVIDER} label={preview.provider_name || 'Provider'} />
                    </div>
                  </>
                )}

                <div style={{ fontSize: 11.5, color: MUTE, marginTop: 14, lineHeight: 1.5 }}>
                  Assumes the shop absorbs the fees (no delivery or tax). If the shop passes fees to the customer, the customer
                  pays these on top and the shop still receives the full {naira(amount)}.
                </div>
              </div>

              {/* Note + meta */}
              <div style={{ ...CARD, padding: '16px 18px' }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: MUTE, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 7 }}>Note (optional)</div>
                <input
                  style={input}
                  value={note}
                  maxLength={500}
                  placeholder="Why this change…"
                  onChange={(e) => {
                    setNote(e.target.value);
                    setDirty(true);
                  }}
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
      style={{ width: 48, height: 28, borderRadius: 999, border: 'none', cursor: 'pointer', background: on ? PINK : '#cfc9d4', position: 'relative', transition: 'background .15s', flexShrink: 0 }}
    >
      <span style={{ position: 'absolute', top: 3, left: on ? 23 : 3, width: 22, height: 22, borderRadius: '50%', background: '#fff', transition: 'left .15s', boxShadow: '0 1px 3px rgba(0,0,0,.25)' }} />
    </button>
  );
}

function ResultTile({ icon, label, value, accent }: { icon: string; label: string; value: string; accent: string }) {
  return (
    <div style={{ border: `1px solid ${LINE}`, borderRadius: 12, padding: '13px 15px', background: '#fff' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 7 }}>
        <I n={icon} s={14} c={accent} />
        <span style={{ fontSize: 11, color: MUTE, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.3 }}>{label}</span>
      </div>
      <div style={{ fontSize: 21, fontWeight: 800, color: accent, letterSpacing: -0.5, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
    </div>
  );
}

function Legend({ c, label }: { c: string; label: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, color: MUTE, fontWeight: 600 }}>
      <span style={{ width: 10, height: 10, borderRadius: 3, background: c }} />
      {label}
    </span>
  );
}

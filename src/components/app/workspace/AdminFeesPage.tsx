'use client';

/**
 * Admin → Checkout Fees. The CEO sets Uri's own commission on checkout sales here — a banded tier table,
 * fully configurable, no hard-coded rate. The payment provider's own fee (Paystack 1.5% …) is shown for
 * reference but set by the provider, not here. A live calculator shows exactly what Uri keeps, what the
 * payment company takes, and what the shop receives for any sale amount.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Plus, Trash2, Save, Calculator, Info } from 'lucide-react';
import {
  AdminService,
  type CheckoutFeeConfig,
  type CheckoutFeeTier,
  type CheckoutFeePreview,
} from '@/src/api/AdminService';

const PINK = '#E0156B';
const INK = '#1a1320';
const MUTE = '#6b6472';
const LINE = 'rgba(0,0,0,.08)';
const BG = '#faf8fb';

const naira = (n: number) =>
  '₦' + (n ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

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
    previewTimer.current = setTimeout(() => runPreview(amount), 350);
    return () => {
      if (previewTimer.current) clearTimeout(previewTimer.current);
    };
  }, [amount, runPreview, tiers, enabled]);

  const bounded = useMemo(() => tiers.filter((t) => t.up_to_naira !== null), [tiers]);
  const catchAll = useMemo(() => tiers.find((t) => t.up_to_naira === null) ?? null, [tiers]);

  const setTier = (index: number, patch: Partial<CheckoutFeeTier>) =>
    setTiers((ts) => ts.map((t, i) => (i === index ? { ...t, ...patch } : t)));

  const addTier = () =>
    setTiers((ts) => {
      const idx = ts.findIndex((t) => t.up_to_naira === null);
      const at = idx === -1 ? ts.length : idx;
      const next = [...ts];
      next.splice(at, 0, emptyTier());
      return next;
    });

  const removeTier = (index: number) => setTiers((ts) => ts.filter((_, i) => i !== index));

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const d = await AdminService.saveCheckoutFees({ enabled, tiers, note });
      setData(d);
      setTiers(d.config.tiers);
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

  const card: React.CSSProperties = {
    background: '#fff',
    border: `1px solid ${LINE}`,
    borderRadius: 14,
    padding: 20,
    marginBottom: 16,
  };
  const label: React.CSSProperties = { fontSize: 11, fontWeight: 700, color: MUTE, textTransform: 'uppercase', letterSpacing: 0.4 };
  const input: React.CSSProperties = {
    width: '100%',
    border: `1px solid ${LINE}`,
    borderRadius: 9,
    padding: '9px 10px',
    fontSize: 13.5,
    color: INK,
    fontVariantNumeric: 'tabular-nums',
    background: '#fff',
  };

  const prov = data?.provider;

  return (
    <div style={{ minHeight: '100%', background: BG, padding: '0 0 60px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '18px 28px', background: '#fff', borderBottom: `1px solid ${LINE}`, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button onClick={onBack} aria-label="Back" style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 9, width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <ArrowLeft size={18} color={INK} />
          </button>
          <div>
            <div style={{ fontSize: 17, fontWeight: 800, color: INK, letterSpacing: -0.3 }}>Checkout Fees</div>
            <div style={{ fontSize: 12.5, color: MUTE }}>What Uri keeps on each sale — set it however you like.</div>
          </div>
        </div>
        <button onClick={save} disabled={saving || loading} style={{ display: 'flex', alignItems: 'center', gap: 8, background: `linear-gradient(135deg,#C21A5B,${PINK})`, color: '#fff', border: 'none', borderRadius: 9, padding: '10px 18px', fontSize: 13, fontWeight: 700, cursor: saving || loading ? 'default' : 'pointer', opacity: saving || loading ? 0.6 : 1, boxShadow: '0 2px 8px rgba(194,24,91,.22)' }}>
          <Save size={16} /> {saving ? 'Saving…' : 'Save changes'}
        </button>
      </div>

      <div style={{ maxWidth: 920, margin: '0 auto', padding: '22px 20px 0' }}>
        {msg && (
          <div style={{ ...card, padding: '12px 16px', background: msg.kind === 'ok' ? '#EAF8EF' : '#FDECEC', border: `1px solid ${msg.kind === 'ok' ? '#B7E4C7' : '#F5B5B5'}`, color: msg.kind === 'ok' ? '#1A7E43' : '#C0392B', fontSize: 13, fontWeight: 600 }}>
            {msg.text}
          </div>
        )}

        {loading ? (
          <div style={{ ...card, color: MUTE }}>Loading…</div>
        ) : (
          <>
            {/* Provider (read-only) */}
            <div style={{ ...card, display: 'flex', alignItems: 'flex-start', gap: 12, background: '#fff' }}>
              <Info size={18} color={MUTE} style={{ flexShrink: 0, marginTop: 1 }} />
              <div style={{ fontSize: 13, color: INK, lineHeight: 1.5 }}>
                <b style={{ textTransform: 'capitalize' }}>{prov?.name || 'The payment company'}</b> takes{' '}
                <b>{prov?.percent ?? 0}%</b>
                {prov?.flat_naira ? <> + {naira(prov.flat_naira)}{prov?.flat_from_naira ? ` (from ${naira(prov.flat_from_naira)})` : ''}</> : null}
                {prov?.cap_naira ? <>, capped at {naira(prov.cap_naira)}</> : null}. This is the payment company&apos;s own fee — fixed by them, not set here. Everything below is <b>Uri&apos;s</b> cut only.
              </div>
            </div>

            {/* Enable */}
            <div style={{ ...card, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: INK }}>Uri commission</div>
                <div style={{ fontSize: 12.5, color: MUTE }}>{enabled ? 'On — Uri keeps a cut of each sale, by the tiers below.' : 'Off — Uri keeps nothing on sales.'}</div>
              </div>
              <Toggle on={enabled} onChange={setEnabled} />
            </div>

            {/* Tiers */}
            <div style={card}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: INK }}>Rate tiers</div>
                <button onClick={addTier} style={{ display: 'flex', alignItems: 'center', gap: 6, background: '#fff', border: `1px solid ${LINE}`, borderRadius: 8, padding: '7px 12px', fontSize: 12.5, fontWeight: 700, color: PINK, cursor: 'pointer' }}>
                  <Plus size={14} /> Add tier
                </button>
              </div>
              <div style={{ fontSize: 12.5, color: MUTE, marginBottom: 14 }}>
                A sale&apos;s <b>product subtotal</b> (not delivery) decides one rate for the whole order. Leave a cap/min/flat at 0 for none. The last row covers everything above the highest limit.
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.8fr 1fr 1fr 1fr 32px', gap: 8, ...label, marginBottom: 6 }}>
                <span>Up to (₦)</span><span>Rate %</span><span>Max fee ₦</span><span>Min fee ₦</span><span>Flat ₦</span><span />
              </div>

              {tiers.map((t, i) => {
                const isCatch = t.up_to_naira === null;
                return (
                  <div key={i} style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.8fr 1fr 1fr 1fr 32px', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                    {isCatch ? (
                      <div style={{ ...input, background: BG, color: MUTE, fontWeight: 600 }}>and above</div>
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
                        <Trash2 size={16} color="#C0392B" />
                      </button>
                    )}
                  </div>
                );
              })}
              {!catchAll && (
                <div style={{ fontSize: 12, color: '#C0392B', marginTop: 4 }}>Add a top band (the last row should be “and above”).</div>
              )}
              {bounded.length === 0 && catchAll && (
                <div style={{ fontSize: 12, color: MUTE, marginTop: 4 }}>One flat rate for every sale. Add a tier to charge different rates by size.</div>
              )}
            </div>

            {/* Calculator */}
            <div style={{ ...card, background: 'linear-gradient(135deg,#fff,#FFF5FA)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <Calculator size={16} color={PINK} />
                <div style={{ fontSize: 14, fontWeight: 800, color: INK }}>Try a sale</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 13, color: MUTE }}>A sale of</span>
                <input type="number" min={0} style={{ ...input, width: 150 }} value={amount} onChange={(e) => setAmount(Number(e.target.value))} />
                <span style={{ fontSize: 13, color: MUTE }}>in products</span>
              </div>
              {preview && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 16 }}>
                  <Stat label={`Uri keeps (${preview.uri_percent_effective}%)`} value={naira(preview.uri_fee_naira)} accent={PINK} />
                  <Stat label={`${preview.provider_name || 'Provider'} takes`} value={naira(preview.provider_fee_naira)} />
                  <Stat label="Shop receives" value={naira(preview.shop_receives_naira)} accent="#1A7E43" />
                </div>
              )}
              <div style={{ fontSize: 11.5, color: MUTE, marginTop: 12 }}>
                Assumes the shop absorbs the fees (no delivery or tax). If the shop passes fees to the customer, the customer pays these on top and the shop still gets the full {naira(amount)}.
              </div>
            </div>

            {/* Note + meta */}
            <div style={card}>
              <div style={{ ...label, marginBottom: 6 }}>Note (optional)</div>
              <input style={input} value={note} maxLength={500} placeholder="Why this change…" onChange={(e) => setNote(e.target.value)} />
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
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button onClick={() => onChange(!on)} aria-pressed={on} style={{ width: 48, height: 28, borderRadius: 999, border: 'none', cursor: 'pointer', background: on ? PINK : '#cfc9d4', position: 'relative', transition: 'background .15s', flexShrink: 0 }}>
      <span style={{ position: 'absolute', top: 3, left: on ? 23 : 3, width: 22, height: 22, borderRadius: '50%', background: '#fff', transition: 'left .15s', boxShadow: '0 1px 3px rgba(0,0,0,.25)' }} />
    </button>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div style={{ flex: '1 1 150px', border: `1px solid ${LINE}`, borderRadius: 11, padding: '12px 14px', background: '#fff' }}>
      <div style={{ fontSize: 11, color: MUTE, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.3, marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 800, color: accent || INK, letterSpacing: -0.5, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
    </div>
  );
}

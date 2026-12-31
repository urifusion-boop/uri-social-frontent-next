'use client';

/**
 * Admin — AI Usage
 * A per-call audit of OpenAI spend across the whole app: totals, breakdowns by
 * feature, model and user, spend over time, and a live feed of recent calls.
 * Admin-only; re-checks server-side and self-redirects non-admins away.
 */

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/src/providers/AuthProvider';
import {
  AdminService,
  type AiUsageSummary,
  type AiUsageRow,
  type AiUsageCall,
  type OpenAiCosts,
} from '@/src/api/AdminService';

const PINK = '#E0156B';
const INK = '#1a1320';
const MUTE = '#6b6472';
const LINE = 'rgba(0,0,0,.07)';
const CARD: CSSProperties = {
  background: '#fff',
  border: `1px solid ${LINE}`,
  borderRadius: 14,
  boxShadow: '0 1px 2px rgba(16,12,20,.04)',
};

// ── tiny inline icon set ─────────────────────────────────────────────────────
const I = ({ n, s = 16, c = 'currentColor' }: { n: string; s?: number; c?: string }) => {
  const p: Record<string, React.ReactNode> = {
    back: <path d="M15 18l-6-6 6-6" />,
    refresh: (
      <>
        <polyline points="23 4 23 10 17 10" />
        <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" />
      </>
    ),
    coins: (
      <>
        <ellipse cx="12" cy="6" rx="8" ry="3" />
        <path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
      </>
    ),
    bolt: <path d="M13 2L3 14h8l-1 8 10-12h-8l1-8z" />,
    in: <path d="M12 5v14M5 12l7 7 7-7" />,
    out: <path d="M12 19V5M5 12l7-7 7 7" />,
    image: (
      <>
        <rect x="3" y="3" width="18" height="18" rx="2" />
        <circle cx="8.5" cy="8.5" r="1.5" />
        <path d="M21 15l-5-5L5 21" />
      </>
    ),
    warn: (
      <>
        <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </>
    ),
  };
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      {p[n]}
    </svg>
  );
};

// ── formatting ───────────────────────────────────────────────────────────────
const usd = (n: number) => {
  if (!n) return '$0';
  if (n >= 1) return '$' + n.toLocaleString(undefined, { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  return '$' + n.toFixed(n >= 0.01 ? 3 : 4);
};
const num = (n = 0) => n.toLocaleString();
const compact = (n = 0) => Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n);

const KIND_COLOR: Record<string, string> = {
  chat: '#E0156B',
  parse: '#B3157F',
  image: '#7A3FF2',
  audio: '#1CA7A0',
  embedding: '#F0890C',
};

export default function AdminAiUsagePage({ onBack }: { onBack: () => void }) {
  const { isAdminUser, isAdminStatusPending } = useAuth();
  const router = useRouter();

  const [days, setDays] = useState(30);
  const [today, setToday] = useState(false);
  const [summary, setSummary] = useState<AiUsageSummary | null>(null);
  const [recent, setRecent] = useState<AiUsageCall[]>([]);
  const [costs, setCosts] = useState<OpenAiCosts | null>(null);
  const [kind, setKind] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!isAdminStatusPending && !isAdminUser) router.push('/workspace/');
  }, [isAdminUser, isAdminStatusPending, router]);

  const load = useCallback(async () => {
    setLoading(true);
    setErr('');
    try {
      const [s, r] = await Promise.all([
        AdminService.getAiUsageSummary(days, today),
        AdminService.getAiUsageRecent({ days, today, limit: 150, kind: kind || undefined }),
      ]);
      setSummary(s);
      setRecent(r.items || []);
      // Billed cross-project cost is slower and optional — load it on its own so
      // it never blocks or fails the rest of the page. OpenAI's Costs API is daily-grained,
      // so "today" still asks for the 1-day window.
      AdminService.getOpenAiCosts(today ? 1 : days).then(setCosts).catch(() => setCosts(null));
    } catch (e: unknown) {
      setErr('Could not load AI usage. ' + (e instanceof Error ? e.message : ''));
    } finally {
      setLoading(false);
    }
  }, [days, today, kind]);

  useEffect(() => {
    if (isAdminUser) load();
  }, [isAdminUser, load]);

  const maxDay = useMemo(
    () => Math.max(1, ...(summary?.by_day || []).map((d) => d.cost)),
    [summary],
  );

  if (isAdminStatusPending || !isAdminUser) return null;

  const t = summary?.totals;
  const tiles = [
    { icon: 'coins', label: 'Estimated cost', value: usd(t?.cost || 0), accent: PINK, big: true },
    { icon: 'bolt', label: 'Calls', value: num(t?.calls || 0) },
    { icon: 'in', label: 'Input tokens', value: compact(t?.input_tokens || 0) },
    { icon: 'out', label: 'Output tokens', value: compact(t?.output_tokens || 0) },
    { icon: 'image', label: 'Images', value: num(t?.images || 0) },
    { icon: 'warn', label: 'Errors', value: num(t?.errors || 0), warn: (t?.errors || 0) > 0 },
  ];

  return (
    <div style={{ width: '100%', height: '100vh', overflow: 'hidden', display: 'flex', flexDirection: 'column', background: '#fafafa', fontFamily: "'Urbanist',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif", color: INK }}>
      {/* Header */}
      <div style={{ padding: '18px 28px', borderBottom: `1px solid ${LINE}`, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, gap: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button onClick={onBack} aria-label="Back" style={{ background: '#fff', border: `1px solid ${LINE}`, borderRadius: 9, width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
            <I n="back" s={18} c={INK} />
          </button>
          <div>
            <h1 style={{ fontSize: 22, fontWeight: 800, margin: 0, letterSpacing: -0.3 }}>AI Usage</h1>
            <p style={{ fontSize: 12.5, color: MUTE, margin: '3px 0 0' }}>Every OpenAI call across the app — who, what, and the estimated cost.</p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {/* range segmented control */}
          <div style={{ display: 'flex', background: '#F2EEF1', borderRadius: 10, padding: 3 }}>
            {([['today', 'Today'], [7, '7d'], [30, '30d'], [90, '90d']] as [number | 'today', string][]).map(
              ([val, lbl]) => {
                const active = val === 'today' ? today : !today && days === val;
                return (
                  <button
                    key={lbl}
                    onClick={() => {
                      if (val === 'today') setToday(true);
                      else {
                        setToday(false);
                        setDays(val as number);
                      }
                    }}
                    style={{ border: 'none', background: active ? '#fff' : 'transparent', color: active ? PINK : MUTE, fontWeight: 700, fontSize: 12.5, padding: '6px 13px', borderRadius: 8, cursor: 'pointer', boxShadow: active ? '0 1px 2px rgba(0,0,0,.08)' : 'none' }}
                  >
                    {lbl}
                  </button>
                );
              },
            )}
          </div>
          <button onClick={load} disabled={loading} style={{ background: `linear-gradient(135deg,#C21A5B,${PINK})`, color: '#fff', border: 'none', borderRadius: 9, padding: '9px 16px', fontSize: 12.5, fontWeight: 700, cursor: loading ? 'default' : 'pointer', display: 'flex', alignItems: 'center', gap: 8, opacity: loading ? 0.7 : 1, boxShadow: '0 2px 8px rgba(194,24,91,.22)' }}>
            <I n="refresh" s={15} c="#fff" />
            {loading ? 'Loading…' : 'Refresh'}
          </button>
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 22 }}>
        {err && (
          <div style={{ ...CARD, padding: 14, borderColor: '#F3C6D6', background: '#FDF2F7', color: '#B0184F', marginBottom: 16, fontSize: 13 }}>{err}</div>
        )}

        {/* KPI tiles */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 16 }}>
          {tiles.map((tile) => (
            <div key={tile.label} style={{ ...CARD, padding: '14px 16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: tile.warn ? '#C9372C' : MUTE, marginBottom: 8 }}>
                <I n={tile.icon} s={15} c={tile.warn ? '#C9372C' : tile.accent || MUTE} />
                <span style={{ fontSize: 11.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.3 }}>{tile.label}</span>
              </div>
              <div style={{ fontSize: tile.big ? 26 : 22, fontWeight: 800, letterSpacing: -0.5, color: tile.accent || (tile.warn && tile.value !== '0' ? '#C9372C' : INK), fontVariantNumeric: 'tabular-nums' }}>
                {loading && !summary ? '—' : tile.value}
              </div>
            </div>
          ))}
        </div>

        {/* Spend over time */}
        <div style={{ ...CARD, padding: '16px 18px', marginBottom: 16 }}>
          <SectionTitle title="Spend over time" sub={today ? 'Estimated cost · today (per day)' : `Estimated cost per day · last ${days} days`} />
          <DayChart data={summary?.by_day || []} max={maxDay} />
        </div>

        {/* Billed cost across every OpenAI project (authoritative, from OpenAI) */}
        <div style={{ ...CARD, padding: '16px 18px', marginBottom: 16 }}>
          <SectionTitle title="OpenAI billed cost · all projects" sub={today ? 'Actual charges from OpenAI across every project · today' : `Actual charges from OpenAI across every project · last ${days} days`} />
          <OpenAiCostsPanel costs={costs} />
        </div>

        {/* Breakdowns */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 16, marginBottom: 16 }}>
          <BreakdownCard title="Top features by cost" sub="Which parts of the app spend the most" rows={summary?.by_feature || []} />
          <BreakdownCard title="By model" sub="Where the tokens go" rows={summary?.by_model || []} />
          <BreakdownCard title="Top users by cost" sub="Who triggers the spend" rows={summary?.by_user || []} />
        </div>

        {/* By kind chips */}
        {(summary?.by_kind?.length || 0) > 0 && (
          <div style={{ ...CARD, padding: '14px 18px', marginBottom: 16 }}>
            <SectionTitle title="By type of call" />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 10 }}>
              {summary!.by_kind.map((k) => (
                <div key={k.name} style={{ display: 'flex', alignItems: 'center', gap: 9, border: `1px solid ${LINE}`, borderRadius: 999, padding: '7px 13px' }}>
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: KIND_COLOR[k.name] || '#999' }} />
                  <span style={{ fontWeight: 700, fontSize: 13, textTransform: 'capitalize' }}>{k.name}</span>
                  <span style={{ color: MUTE, fontSize: 12.5 }}>{num(k.calls)} calls</span>
                  <span style={{ fontWeight: 800, fontSize: 13, color: PINK, fontVariantNumeric: 'tabular-nums' }}>{usd(k.cost)}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent calls */}
        <div style={{ ...CARD, padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${LINE}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
            <SectionTitle title="Recent calls" sub="The latest individual AI calls · times in West Africa Time (WAT)" nomargin />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {['', 'chat', 'parse', 'image', 'audio', 'embedding'].map((k) => (
                <button key={k || 'all'} onClick={() => setKind(k)} style={{ border: `1px solid ${kind === k ? PINK : LINE}`, background: kind === k ? '#FDF1F6' : '#fff', color: kind === k ? PINK : MUTE, borderRadius: 999, padding: '5px 11px', fontSize: 12, fontWeight: 700, cursor: 'pointer', textTransform: 'capitalize' }}>
                  {k || 'All'}
                </button>
              ))}
            </div>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ color: MUTE, textAlign: 'left' }}>
                  {['Time', 'Who', 'Feature', 'Model', 'Type', 'In', 'Out', 'Cost', 'Latency', ''].map((h, i) => (
                    <th key={h || i} style={{ padding: '10px 14px', fontWeight: 600, fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.3, whiteSpace: 'nowrap', borderBottom: `1px solid ${LINE}` }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recent.map((c) => (
                  <tr key={c.id} style={{ borderBottom: `1px solid ${LINE}` }}>
                    <td style={td}>{new Date(c.at).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                    <td style={{ ...td, maxWidth: 190, overflow: 'hidden', whiteSpace: 'nowrap' }}>
                      {c.actor || c.user_email ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, maxWidth: '100%' }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.actor || c.user_email}</span>
                          {c.actor_kind === 'business' && (
                            <span title="Automated reply — attributed to the business" style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.3, color: '#1D6FD6', background: '#EAF3FF', border: '1px solid #D4E6FB', borderRadius: 5, padding: '1px 5px' }}>Auto</span>
                          )}
                          {c.actor_kind === 'system' && (
                            <span title="A background job the platform ran on its own — no signed-in user and no business to attribute it to (e.g. a system warm-up or health check)." style={{ flexShrink: 0, fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.3, color: '#777', background: '#F1F1F3', border: '1px solid #E4E4E8', borderRadius: 5, padding: '1px 5px' }}>System</span>
                          )}
                        </span>
                      ) : (
                        <span style={{ color: '#aaa' }}>—</span>
                      )}
                    </td>
                    <td style={{ ...td, color: MUTE, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.feature || '—'}</td>
                    <td style={td}>{c.model || '—'}</td>
                    <td style={td}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: KIND_COLOR[c.kind || ''] || '#bbb' }} />
                        <span style={{ textTransform: 'capitalize' }}>{c.kind}</span>
                      </span>
                    </td>
                    <td style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>{compact(c.input_tokens || 0)}</td>
                    <td style={{ ...td, fontVariantNumeric: 'tabular-nums' }}>{compact(c.output_tokens || 0)}</td>
                    <td style={{ ...td, fontWeight: 800, color: PINK, fontVariantNumeric: 'tabular-nums' }}>{usd(c.estimated_cost_usd || 0)}</td>
                    <td style={{ ...td, color: MUTE, fontVariantNumeric: 'tabular-nums' }}>{c.latency_ms ?? '—'}</td>
                    <td style={td}>{c.ok === false ? <span style={{ color: '#C9372C', fontWeight: 700 }}>fail</span> : <span style={{ color: '#1A9D55' }}>✓</span>}</td>
                  </tr>
                ))}
                {!recent.length && !loading && (
                  <tr><td colSpan={10} style={{ ...td, textAlign: 'center', color: MUTE, padding: '30px 14px' }}>No calls recorded in this window yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <p style={{ fontSize: 11.5, color: MUTE, margin: '14px 2px 4px', lineHeight: 1.5 }}>
          {summary?.note || 'Cost is an estimate from token counts and a local price table, not an exact bill. Tokens are exact; image and audio are approximate. The authoritative figure is the OpenAI dashboard.'}
        </p>
      </div>
    </div>
  );
}

const td: CSSProperties = { padding: '10px 14px', whiteSpace: 'nowrap' };

function SectionTitle({ title, sub, nomargin }: { title: string; sub?: string; nomargin?: boolean }) {
  return (
    <div style={{ marginBottom: nomargin ? 0 : 4 }}>
      <div style={{ fontSize: 14.5, fontWeight: 800, letterSpacing: -0.2, color: INK }}>{title}</div>
      {sub && <div style={{ fontSize: 12, color: MUTE, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function BreakdownCard({ title, sub, rows }: { title: string; sub?: string; rows: AiUsageRow[] }) {
  const max = Math.max(1, ...rows.map((r) => r.cost));
  const top = rows.slice(0, 8);
  return (
    <div style={{ ...CARD, padding: '16px 18px' }}>
      <SectionTitle title={title} sub={sub} />
      <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 11 }}>
        {top.map((r) => (
          <div key={r.name}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10, marginBottom: 4 }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: INK, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={r.name}>{r.name}</span>
              <span style={{ fontSize: 12.5, fontWeight: 800, color: PINK, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{usd(r.cost)}</span>
            </div>
            <div style={{ height: 7, borderRadius: 4, background: '#F1ECEF', overflow: 'hidden' }}>
              <div style={{ width: `${Math.max(2, (r.cost / max) * 100)}%`, height: '100%', borderRadius: 4, background: `linear-gradient(90deg,#C21A5B,${PINK})` }} />
            </div>
            <div style={{ fontSize: 11, color: MUTE, marginTop: 3 }}>{num(r.calls)} calls · {compact(r.input_tokens + r.output_tokens)} tokens{r.images ? ` · ${num(r.images)} imgs` : ''}</div>
          </div>
        ))}
        {!top.length && <div style={{ fontSize: 12.5, color: MUTE, padding: '10px 0' }}>Nothing yet.</div>}
      </div>
    </div>
  );
}

// "updated 3m ago" — how fresh the billed snapshot is. OpenAI finalises each day's cost over time,
// so the billed figure can sit a little under the live dashboard; this makes the lag visible.
const ago = (iso?: string) => {
  if (!iso) return '';
  const secs = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (secs < 60) return 'just now';
  const m = Math.round(secs / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return `${h}h ago`;
};

const dayTick = (iso: string) => {
  // "2026-12-31" -> "Dec 31" without constructing a Date (avoids TZ drift on the label)
  const [, m, d] = (iso || '').split('-');
  const months = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return m && d ? `${months[+m] || ''} ${+d}` : iso;
};

function DayChart({ data, max }: { data: { day: string; cost: number; calls: number }[]; max: number }) {
  if (!data.length) return <div style={{ fontSize: 12.5, color: MUTE, padding: '18px 0' }}>No data yet in this window.</div>;
  const totalCost = data.reduce((s, d) => s + (d.cost || 0), 0);
  const totalCalls = data.reduce((s, d) => s + (d.calls || 0), 0);
  // When nothing cost anything (e.g. every call failed, so no tokens were billed)
  // the cost bars would all be invisible — plot call volume instead and say so.
  const byCalls = totalCost <= 0 && totalCalls > 0;
  const scale = byCalls ? Math.max(1, ...data.map((d) => d.calls)) : Math.max(max, 0.0001);
  // With only a handful of days a full-width bar reads as a solid slab, not a chart — cap the
  // bar width and left-align so sparse ranges (and "Today") show discrete bars instead.
  const sparse = data.length <= 4;
  const peak = data.reduce((m, d) => ((byCalls ? d.calls : d.cost) > (byCalls ? m.calls : m.cost) ? d : m), data[0]);
  return (
    <>
      {byCalls && (
        <div style={{ fontSize: 12, color: MUTE, marginTop: 4 }}>
          No billable cost in this window — showing <b style={{ color: INK }}>calls per day</b> instead. {totalCalls} calls recorded at $0 (failed, or a free model).
        </div>
      )}
      {/* peak + total */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 10, fontSize: 11, color: MUTE }}>
        <span>Peak: <b style={{ color: INK }}>{byCalls ? `${num(peak.calls)} calls` : usd(peak.cost)}</b> on {dayTick(peak.day)}</span>
        <span>Total <b style={{ color: INK }}>{byCalls ? `${num(totalCalls)} calls` : usd(totalCost)}</b></span>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: sparse ? 'flex-start' : 'stretch', gap: sparse ? 8 : 3, height: 120, marginTop: 8, borderBottom: `1px solid ${LINE}`, paddingBottom: 1 }}>
        {data.map((d) => {
          const v = byCalls ? d.calls : d.cost;
          const isPeak = d.day === peak.day && v > 0;
          return (
            <div key={d.day} title={`${dayTick(d.day)} · ${usd(d.cost)} · ${d.calls} calls`} style={{ flex: sparse ? '0 0 auto' : '1 1 0', width: sparse ? 44 : undefined, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', height: '100%', minWidth: 3 }}>
              <div style={{ height: `${v > 0 ? Math.max(3, (v / scale) * 100) : 0}%`, background: byCalls ? 'linear-gradient(180deg,#8A8F98,#C9CDD3)' : `linear-gradient(180deg,${isPeak ? '#B0124F' : PINK},#F48FBB)`, borderRadius: '3px 3px 0 0' }} />
            </div>
          );
        })}
      </div>
      {/* date ticks: first · middle · last */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 10.5, color: MUTE }}>
        <span>{dayTick(data[0].day)}</span>
        {data.length > 2 && <span>{dayTick(data[Math.floor(data.length / 2)].day)}</span>}
        <span>{dayTick(data[data.length - 1].day)}</span>
      </div>
    </>
  );
}

function OpenAiCostsPanel({ costs }: { costs: OpenAiCosts | null }) {
  if (!costs) return <div style={{ fontSize: 12.5, color: MUTE, padding: '14px 0' }}>Loading billed cost…</div>;
  if (!costs.available) {
    return (
      <div style={{ fontSize: 12.5, color: MUTE, padding: '14px 0', lineHeight: 1.5 }}>
        Add an OpenAI <b style={{ color: INK }}>org admin key</b> (<code>OPENAI_ADMIN_KEY</code>) to see billed cost across <b style={{ color: INK }}>every</b> project here — uri-social features, Shiplog, everything on the account.
      </div>
    );
  }
  if (costs.error) {
    return <div style={{ fontSize: 12.5, color: '#b4253f', padding: '14px 0' }}>Couldn’t reach OpenAI billing: {costs.error}</div>;
  }
  const max = Math.max(1, ...costs.by_project.map((p) => p.cost));
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 14 }}>
        <span style={{ fontSize: 26, fontWeight: 800, color: PINK }}>{usd(costs.total)}</span>
        <span style={{ fontSize: 12.5, color: MUTE }}>billed by OpenAI across {costs.by_project.length} project{costs.by_project.length === 1 ? '' : 's'}{costs.as_of ? ` · updated ${ago(costs.as_of)}` : ''}</span>
      </div>
      {costs.by_project.length === 0 ? (
        <div style={{ fontSize: 12.5, color: MUTE }}>No billed cost in this window.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {costs.by_project.map((p) => (
            <div key={p.project_id} style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, alignItems: 'center' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, color: INK, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</div>
                <div style={{ height: 7, borderRadius: 4, background: '#F1ECEF', overflow: 'hidden', marginTop: 4 }}>
                  <div style={{ width: `${Math.max(2, (p.cost / max) * 100)}%`, height: '100%', borderRadius: 4, background: `linear-gradient(90deg,#C21A5B,${PINK})` }} />
                </div>
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: INK, whiteSpace: 'nowrap' }}>{usd(p.cost)}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

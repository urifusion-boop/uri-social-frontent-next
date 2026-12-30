'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  Clock,
  CreditCard,
  Inbox,
  LineChart,
  MessageCircle,
  Package,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  ShoppingBag,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { InboxService, type OverviewData } from '@/src/api/InboxService';
import { MSG_MUTED, MSG_PINK, MSG_PINK_DARK } from './MessagingHeader';

/* ---------- helpers ---------- */
function shortNaira(kobo: number) {
  const n = Math.round(kobo) / 100;
  const a = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (a >= 1e6) return `${sign}₦${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '')}m`;
  if (a >= 1e5) return `${sign}₦${Math.round(a / 1e3)}k`;
  return `${sign}₦${a.toLocaleString('en-NG')}`;
}
function fullNaira(kobo: number) {
  return `₦${(Math.round(kobo) / 100).toLocaleString('en-NG')}`;
}
function ago(at: string | null) {
  if (!at) return '';
  const diff = Date.now() - new Date(at).getTime();
  const m = Math.round(diff / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}
/** Give each person a stable, distinct avatar colour from their name (not their channel,
 *  so a list of WhatsApp contacts isn't a wall of green). */
const AVATAR_COLORS = ['#E0156B', '#7A3FF2', '#2E8B8B', '#D98324', '#3B6FD4', '#1F8E63', '#B23A6F', '#C2185B', '#5B6CF0', '#C9476B'];
function avatarColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

const CHANNEL: Record<string, { label: string; dot: string }> = {
  instagram: { label: 'Instagram', dot: '#E1306C' },
  whatsapp: { label: 'WhatsApp', dot: '#25D366' },
  facebook: { label: 'Facebook', dot: '#1877F2' },
  tiktok: { label: 'TikTok', dot: '#111' },
};
const CONV_TAG: Record<string, { label: string; bg: string; fg: string }> = {
  waiting: { label: 'Waiting', bg: '#FFF1DE', fg: '#B9800F' },
  team: { label: 'With team', bg: '#E7F0FF', fg: '#355FB0' },
  suggestion: { label: 'Review label', bg: '#F3ECFB', fg: '#6C3FB0' },
  handled: { label: 'Jane handled', bg: '#E9F7EF', fg: '#1F8E63' },
};
const ORDER_TAG: Record<string, { label: string; bg: string; fg: string }> = {
  paid: { label: 'Paid', bg: '#E9F7EF', fg: '#1F8E63' },
  delivered: { label: 'Delivered', bg: '#E9F7EF', fg: '#1F8E63' },
  cancelled: { label: 'Cancelled', bg: '#FDEBEF', fg: '#C23B5B' },
  open: { label: 'In progress', bg: '#F1EEF1', fg: '#857D85' },
};
/** Where the "Add" on an unfinished setup item takes you. */
const SETUP_VIEW: Record<string, string> = {
  channels: 'connections',
  products: 'catalog',
  catalog: 'catalog',
  auto_reply: 'automations',
  voice: 'voice',
  brand_voice: 'voice',
  test_order: 'orders',
};
const setupView = (key: string) => SETUP_VIEW[key] || 'business';

type Metric = 'conversations' | 'orders' | 'revenue';
const METRICS: { id: Metric; label: string }[] = [
  { id: 'conversations', label: 'Conversations' },
  { id: 'orders', label: 'Orders' },
  { id: 'revenue', label: 'Revenue' },
];

/* ---------- smooth area chart ---------- */
function spline(p: { x: number; y: number }[]) {
  if (p.length < 2) return '';
  let d = `M${p[0].x},${p[0].y}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i];
    const b = p[i + 1];
    const p0 = p[i - 1] || a;
    const p3 = p[i + 2] || b;
    const c1x = a.x + (b.x - p0.x) / 6;
    const c1y = a.y + (b.y - p0.y) / 6;
    const c2x = b.x - (p3.x - a.x) / 6;
    const c2y = b.y - (p3.y - a.y) / 6;
    d += `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${b.x.toFixed(1)},${b.y.toFixed(1)}`;
  }
  return d;
}

function ActivityChart({ data }: { data: OverviewData['activity'] }) {
  const [metric, setMetric] = useState<Metric>('conversations');
  const [range, setRange] = useState<7 | 30>(7);
  const [hover, setHover] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const VB_W = 640;
  const VB_H = 188;
  const mL = 10;
  const mR = 10;
  const mT = 14;
  const mB = 26;

  const full = data[metric] || [];
  const days = data.days || [];
  const { vals, dts, pts, total, pct } = useMemo(() => {
    const v = full.slice(Math.max(0, full.length - range));
    const d = days.slice(Math.max(0, days.length - range));
    const max = Math.max(1, ...v);
    const min = Math.min(...v, 0);
    const span = max - min || 1;
    const top = max + span * 0.25;
    const bot = Math.max(0, min - span * 0.25);
    const plotW = VB_W - mL - mR;
    const plotH = VB_H - mT - mB;
    const n = v.length || 1;
    const p = v.map((val, i) => ({
      x: mL + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW),
      y: mT + plotH - ((val - bot) / (top - bot || 1)) * plotH,
      v: val,
    }));
    const t = v.reduce((s, x) => s + x, 0);
    const prev = full.slice(Math.max(0, full.length - range * 2), Math.max(0, full.length - range));
    const tp = prev.reduce((s, x) => s + x, 0) || t || 1;
    return { vals: v, dts: d, pts: p, total: t, pct: Math.round(((t - tp) / tp) * 100) };
  }, [full, days, range, metric]);

  const fmt = (val: number) => (metric === 'revenue' ? shortNaira(val) : val.toLocaleString());
  const line = spline(pts);
  const area = pts.length
    ? `${line} L${pts[pts.length - 1].x.toFixed(1)},${mT + VB_H - mT - mB} L${pts[0].x.toFixed(1)},${mT + VB_H - mT - mB} Z`
    : '';
  const step = range === 7 ? 1 : 6;
  const h = hover != null && pts[hover] ? pts[hover] : null;

  const onMove = (clientX: number) => {
    const el = wrapRef.current?.querySelector('svg');
    if (!el) return;
    const r = el.getBoundingClientRect();
    const frac = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    setHover(Math.round(frac * (pts.length - 1)));
  };

  return (
    <div className="ovw-card">
      <div className="ovw-ch-head">
        <h3>Activity</h3>
        <div className="ovw-seg">
          {METRICS.map((m) => (
            <button key={m.id} className={metric === m.id ? 'on' : ''} onClick={() => setMetric(m.id)}>
              {m.label}
            </button>
          ))}
        </div>
        <div className="ovw-seg">
          {([7, 30] as const).map((r) => (
            <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>
              {r}d
            </button>
          ))}
        </div>
      </div>
      <div className="ovw-ch-top">
        <span className="big">{metric === 'revenue' ? shortNaira(total) : total.toLocaleString()}</span>
        <span className="delta" style={{ color: pct >= 0 ? '#1F9D6B' : '#D8456B' }}>
          <TrendingUp size={13} style={{ transform: pct < 0 ? 'scaleY(-1)' : 'none' }} />
          {pct >= 0 ? '+' : ''}
          {pct}%
        </span>
        <span className="cap">
          total {METRICS.find((m) => m.id === metric)?.label.toLowerCase()} · last {range} days
        </span>
      </div>
      <div
        className="ovw-ch-wrap"
        ref={wrapRef}
        onMouseMove={(e) => onMove(e.clientX)}
        onMouseLeave={() => setHover(null)}
        onTouchStart={(e) => e.touches[0] && onMove(e.touches[0].clientX)}
        onTouchMove={(e) => e.touches[0] && onMove(e.touches[0].clientX)}
      >
        <svg viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="none" className="ovw-plot">
          <defs>
            <linearGradient id="ovwArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={MSG_PINK} stopOpacity="0.28" />
              <stop offset="1" stopColor={MSG_PINK} stopOpacity="0" />
            </linearGradient>
            <linearGradient id="ovwStroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor={MSG_PINK} />
              <stop offset="1" stopColor="#ff5fa0" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((g) => {
            const gy = mT + ((VB_H - mT - mB) * g) / 3;
            return <line key={g} x1={mL} y1={gy} x2={VB_W - mR} y2={gy} stroke="#f4eef1" strokeWidth="1" />;
          })}
          {area && <path d={area} fill="url(#ovwArea)" />}
          {line && (
            <path
              d={line}
              fill="none"
              stroke="url(#ovwStroke)"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}
          {pts.map((p, i) =>
            i % step === 0 || i === pts.length - 1 ? (
              <text
                key={i}
                x={p.x}
                y={VB_H - 8}
                fontSize="9"
                fill="#a99ba4"
                textAnchor="middle"
                fontFamily="Urbanist"
                fontWeight="600"
              >
                {dts[i] ? `${Number(dts[i].slice(5, 7))}/${Number(dts[i].slice(8, 10))}` : ''}
              </text>
            ) : null
          )}
        </svg>
        {h && (
          <>
            <div className="ovw-cross" style={{ left: `calc(${(h.x / VB_W) * 100}% )`, opacity: 1 }} />
            <div
              className="ovw-cdot"
              style={{ left: `${(h.x / VB_W) * 100}%`, top: `${(h.y / VB_H) * 100}%`, opacity: 1 }}
            />
            <div
              className="ovw-tip"
              style={{ left: `${(h.x / VB_W) * 100}%`, top: `${(h.y / VB_H) * 100}%`, opacity: 1 }}
            >
              <span className="td">
                {dts[hover!] ? `${Number(dts[hover!].slice(5, 7))}/${Number(dts[hover!].slice(8, 10))}` : ''}
              </span>{' '}
              · <span className="tv">{fmt(vals[hover!])}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------- the page ---------- */
export default function OverviewPage({
  isMobile,
  onGo,
  onOpenConversation,
}: {
  isMobile: boolean;
  onGo: (view: string) => void;
  onOpenConversation: (id: string) => void;
}) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    setError(false);
    InboxService.getOverview()
      .then((d) => setData(d))
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const pad = isMobile ? '0 14px 18px' : '0 26px 28px';

  if (loading && !data) {
    return (
      <div style={{ padding: pad, color: MSG_MUTED, fontSize: 13 }}>Loading your overview…</div>
    );
  }
  if (error || !data) {
    return (
      <div style={{ padding: pad }}>
        <div
          style={{
            background: '#fff',
            border: '1px solid #F1EBEE',
            borderRadius: 14,
            padding: 24,
            textAlign: 'center',
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4 }}>Couldn’t load your overview</div>
          <div style={{ color: MSG_MUTED, fontSize: 12.5, marginBottom: 14 }}>Check your connection and try again.</div>
          <button className="ovw-btn" onClick={load}>
            <RefreshCw size={14} /> Retry
          </button>
        </div>
        <Styles />
      </div>
    );
  }

  const c = data.counts;
  const low = data.wallet.low;
  const setupPct = data.setup.total ? Math.round((data.setup.done / data.setup.total) * 100) : 100;
  const missing = data.setup.items.filter((i) => !i.done);
  const ringLeft = data.setup.total - data.setup.done;

  const sub = data.subscription;
  const subTitle =
    sub.status === 'expired'
      ? 'Your plan has ended'
      : sub.exhausted
        ? 'This month’s AI allowance is used up'
        : 'No active plan';

  return (
    <div style={{ padding: pad }}>
      {/* subscription warning: Jane can't auto-reply without a live plan */}
      {!sub.active && (
        <div className="ovw-sub" role="alert">
          <div className="ovw-sub-ic">
            <CreditCard size={18} />
          </div>
          <div className="ovw-sub-txt">
            <b>{subTitle}</b>
            <span>
              {sub.message || 'Jane has paused automatic replies until you subscribe.'}
              {sub.plan ? ` (${sub.plan})` : ''}
            </span>
          </div>
          <a className="ovw-sub-cta" href="/pricing">
            {sub.status === 'expired' || sub.exhausted ? 'Renew plan' : 'See plans'}
            <ArrowRight size={14} />
          </a>
        </div>
      )}

      {/* attention */}
      {(c.waiting > 0 || c.team > 0 || c.compliance > 0 || low) && (
        <div className="ovw-attn">
          <div className="ovw-lead">
            <Zap size={16} /> Needs you now
          </div>
          <div className="ovw-chips">
            {c.waiting > 0 && (
              <button className="ovw-chip" onClick={() => onGo('inbox')}>
                <MessageCircle size={14} /> Waiting to reply <span className="ovw-badge">{c.waiting}</span>
              </button>
            )}
            {c.team > 0 && (
              <button className="ovw-chip" onClick={() => onGo('inbox')}>
                <UserCheck size={14} /> With the team <span className="ovw-badge">{c.team}</span>
              </button>
            )}
            {c.compliance > 0 && (
              <button className="ovw-chip" onClick={() => onGo('cases')}>
                <Shield size={14} /> Compliance <span className="ovw-badge">{c.compliance}</span>
              </button>
            )}
            {low && (
              <button className="ovw-chip" onClick={() => onGo('wallet')}>
                <Wallet size={14} /> Delivery wallet low <b>{shortNaira(data.wallet.balance)}</b>
              </button>
            )}
          </div>
        </div>
      )}

      {/* KPIs */}
      <div className="ovw-kpis">
        <button className="ovw-kpi" onClick={() => onGo('inbox')}>
          <span className="ic" style={{ background: '#FFF1DE', color: '#B9800F' }}>
            <MessageCircle size={17} />
          </span>
          <span className="lab">Open conversations</span>
          <span className="val">{c.open}</span>
          <span className="sub" style={{ color: MSG_MUTED }}>
            {c.waiting} waiting on you
          </span>
        </button>
        <button className="ovw-kpi" onClick={() => onGo('orders')}>
          <span className="ic" style={{ background: '#E9F7EF', color: '#1F8E63' }}>
            <ShoppingBag size={17} />
          </span>
          <span className="lab">Orders today</span>
          <span className="val">{data.today.orders}</span>
          <span className="sub" style={{ color: MSG_MUTED }}>
            from your chats
          </span>
        </button>
        <button className="ovw-kpi" onClick={() => onGo('insights')}>
          <span className="ic" style={{ background: '#E7F0FF', color: '#355FB0' }}>
            <CreditCard size={17} />
          </span>
          <span className="lab">Money in today</span>
          <span className="val">{shortNaira(data.today.money_in)}</span>
          <span className="sub" style={{ color: MSG_MUTED }}>
            {fullNaira(data.today.money_in)}
          </span>
        </button>
        <button className="ovw-kpi" onClick={() => onGo('insights')}>
          <span className="ic" style={{ background: '#FDF1F6', color: MSG_PINK_DARK }}>
            <Bot size={17} />
          </span>
          <span className="lab">Jane handled</span>
          <span className="val">{data.jane_handled_pct == null ? '—' : `${data.jane_handled_pct}%`}</span>
          <span className="sub" style={{ color: MSG_MUTED }}>
            {data.jane_handled_pct == null ? 'no replies yet' : 'of replies this week'}
          </span>
        </button>
      </div>

      <div className="ovw-cols">
        {/* left */}
        <div className="ovw-stack">
          <ActivityChart data={data.activity} />

          <div className="ovw-card">
            <div className="ovw-c-h">
              <h3>Recent conversations</h3>
              <button className="ovw-link" onClick={() => onGo('inbox')}>
                Open Inbox <ArrowRight size={14} />
              </button>
            </div>
            {data.recent_conversations.length === 0 ? (
              <div className="ovw-empty">No conversations yet.</div>
            ) : (
              data.recent_conversations.map((cv) => {
                const ch = CHANNEL[cv.platform] || { label: cv.platform, dot: '#bbb' };
                const tg = CONV_TAG[cv.tag] || CONV_TAG.handled;
                return (
                  <button key={cv.id} className="ovw-row" onClick={() => onOpenConversation(cv.id)}>
                    <span className="ovw-av" style={{ background: avatarColor(cv.name || '?') }}>
                      {(cv.name || '?').slice(0, 1).toUpperCase()}
                    </span>
                    <span className="ovw-rmid">
                      <span className="who">
                        <span className="pd" style={{ background: ch.dot }} />
                        {cv.name}
                        <span className="cn">{ch.label}</span>
                      </span>
                      <span className="msg">{cv.excerpt || '—'}</span>
                    </span>
                    <span className="ovw-meta">
                      <span className="time">{ago(cv.at)}</span>
                      <span className="tag" style={{ background: tg.bg, color: tg.fg }}>
                        {tg.label}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>

          <div className="ovw-card">
            <div className="ovw-c-h">
              <h3>Recent orders</h3>
              <button className="ovw-link" onClick={() => onGo('orders')}>
                Open Orders <ArrowRight size={14} />
              </button>
            </div>
            {data.recent_orders.length === 0 ? (
              <div className="ovw-empty">No orders yet.</div>
            ) : (
              data.recent_orders.map((o) => {
                const tg = ORDER_TAG[o.tag] || ORDER_TAG.open;
                return (
                  <button key={o.id} className="ovw-orow" onClick={() => onGo('orders')}>
                    <span className="ovw-obadge">
                      <ShoppingBag size={15} />
                    </span>
                    <span className="ovw-omid">
                      <span className="ovw-otop">
                        {o.number ? `#${o.number}` : 'Order'}
                        {o.customer ? <span className="ovw-ocust">· {o.customer}</span> : null}
                      </span>
                      <span className="ovw-oamt">{shortNaira(o.amount)}</span>
                    </span>
                    <span className="ovw-ometa">
                      <span className="ovw-otime">{ago(o.at)}</span>
                      <span className="ovw-otag" style={{ background: tg.bg, color: tg.fg }}>
                        {tg.label}
                      </span>
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* right */}
        <div className="ovw-stack">
          <div className="ovw-card ovw-jane">
            <div className="jr">
              <div className="ovw-ring">
                <svg viewBox="0 0 56 56">
                  <circle cx="28" cy="28" r="24" fill="none" stroke="#eadfe6" strokeWidth="6" />
                  <circle
                    cx="28"
                    cy="28"
                    r="24"
                    fill="none"
                    stroke={setupPct >= 70 ? '#1F9D6B' : '#C98A14'}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 24}
                    strokeDashoffset={2 * Math.PI * 24 * (1 - setupPct / 100)}
                    style={{ transition: 'stroke-dashoffset .5s ease' }}
                  />
                </svg>
                <div className="pct" style={{ color: setupPct >= 70 ? '#1F9D6B' : '#C98A14' }}>
                  {setupPct}%
                </div>
              </div>
              <div>
                <div className="big">{setupPct === 100 ? 'Jane is fully set up' : 'Jane is ready'}</div>
                <div className="small">
                  {ringLeft === 0
                    ? 'Everything is in place'
                    : `${ringLeft} ${ringLeft === 1 ? 'thing' : 'things'} would make her sharper`}
                </div>
              </div>
            </div>
            <div className="bars">
              {data.setup.items.map((it) => (
                <button
                  key={it.key}
                  className={`barrow${it.done ? ' done' : ''}`}
                  onClick={() => !it.done && onGo(setupView(it.key))}
                >
                  <span className={`mk ${it.done ? 'ok' : 'todo'}`}>
                    {it.done ? <Check size={12} /> : <Clock size={12} />}
                  </span>
                  <span className="lab">{it.title}</span>
                  {!it.done && (
                    <span className="r">
                      Add <ArrowRight size={13} />
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div className="ovw-card ovw-wallet">
            <div className="wtop">
              <span className="ic" style={{ background: '#FDF1F6', color: MSG_PINK_DARK }}>
                <Wallet size={17} />
              </span>
              <span style={{ fontWeight: 700, fontSize: 14 }}>Delivery wallet</span>
            </div>
            <div className="wbal">{fullNaira(data.wallet.balance)}</div>
            <div className="wnote" style={{ color: low ? '#D8456B' : '#1F9D6B' }}>
              {low
                ? 'Low — top up so riders keep booking.'
                : 'Healthy — enough for the next deliveries.'}
            </div>
            <button className="ovw-btn" onClick={() => onGo('wallet')}>
              <Plus size={15} /> Top up
            </button>
          </div>

          <div className="ovw-card ovw-quick">
            <div className="ovw-c-h">
              <h3>Jump to</h3>
            </div>
            <div className="ovw-grid">
              {[
                { v: 'inbox', icon: <Inbox size={16} />, t: 'Inbox', s: `${c.open} open` },
                { v: 'orders', icon: <ShoppingBag size={16} />, t: 'Orders', s: `${data.today.orders} today` },
                { v: 'catalog', icon: <Package size={16} />, t: 'Products', s: 'Manage' },
                { v: 'cases', icon: <Shield size={16} />, t: 'Compliance', s: `${c.compliance} to action` },
                { v: 'insights', icon: <LineChart size={16} />, t: 'Insights', s: 'This week' },
                { v: 'settings', icon: <Settings size={16} />, t: 'Settings', s: 'Channels, team' },
              ].map((q) => (
                <button key={q.v} className="ovw-ql" onClick={() => onGo(q.v)}>
                  <span className="qi">{q.icon}</span>
                  <span>
                    <span className="qt">{q.t}</span>
                    <span className="qs">{q.s}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      <Styles />
    </div>
  );
}

/* ---------- scoped styles (responsive) ---------- */
function Styles() {
  return (
    <style>{`
      .ovw-sub{display:flex;align-items:center;gap:13px;background:linear-gradient(90deg,#fff4e9,#fffdfb);border:1px solid #f3d9b8;border-left:4px solid #E08A2B;border-radius:14px;padding:12px 15px;margin-bottom:16px;flex-wrap:wrap}
      .ovw-sub-ic{width:34px;height:34px;border-radius:9px;background:#fbe6cc;color:#B9731A;display:grid;place-items:center;flex:none}
      .ovw-sub-txt{flex:1;min-width:150px;display:flex;flex-direction:column;gap:1px}
      .ovw-sub-txt b{font-size:14px;color:#1B1520}
      .ovw-sub-txt span{font-size:12.5px;color:#7A6A52}
      .ovw-sub-cta{display:inline-flex;align-items:center;gap:6px;background:#E08A2B;color:#fff;font-weight:700;font-size:13px;padding:8px 14px;border-radius:10px;text-decoration:none;white-space:nowrap}
      .ovw-sub-cta:hover{background:#c8781f}
      .ovw-attn{display:flex;align-items:center;gap:13px;background:linear-gradient(90deg,#fff6fa,#fff);border:1px solid #f4d6e4;border-left:4px solid ${MSG_PINK};border-radius:14px;padding:11px 15px;margin-bottom:18px;flex-wrap:wrap}
      .ovw-lead{display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px;color:#1B1520}
      .ovw-lead svg{color:${MSG_PINK}}
      .ovw-chips{display:flex;gap:8px;flex-wrap:wrap;margin-left:auto}
      .ovw-chip{display:inline-flex;align-items:center;gap:8px;background:#fff;border:1px solid #F1EBEE;border-radius:999px;padding:6px 12px;font-size:12.5px;font-weight:600;color:#53414b;cursor:pointer;font-family:inherit}
      .ovw-chip:hover{border-color:#f0bcd5;background:#fffafc}
      .ovw-chip svg{color:#8a7682}.ovw-chip b{color:${MSG_PINK_DARK}}
      .ovw-badge{background:${MSG_PINK};color:#fff;border-radius:999px;min-width:19px;height:19px;padding:0 5px;font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center}

      .ovw-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:13px;margin-bottom:16px}
      .ovw-kpi{text-align:left;display:flex;flex-direction:column;background:#fff;border:1px solid #F1EBEE;border-radius:15px;padding:14px 15px;box-shadow:0 1px 2px rgba(27,21,32,.04),0 6px 18px rgba(27,21,32,.05);cursor:pointer;transition:.15s;font-family:inherit}
      .ovw-kpi:hover{transform:translateY(-2px);box-shadow:0 12px 26px rgba(27,21,32,.1);border-color:#f0cfe0}
      .ovw-kpi .ic{width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center}
      .ovw-kpi .lab{font-size:12px;color:${MSG_MUTED};font-weight:600;margin-top:12px}
      .ovw-kpi .val{font-size:26px;font-weight:800;letter-spacing:-.6px;margin-top:3px;line-height:1;color:#1B1520}
      .ovw-kpi .sub{font-size:11.5px;margin-top:7px;font-weight:650}

      .ovw-cols{display:grid;grid-template-columns:1.55fr 1fr;gap:16px}
      .ovw-stack{display:flex;flex-direction:column;gap:16px;min-width:0}
      .ovw-card{background:#fff;border:1px solid #F1EBEE;border-radius:16px;box-shadow:0 1px 2px rgba(27,21,32,.04),0 6px 18px rgba(27,21,32,.05);overflow:hidden}
      .ovw-c-h{display:flex;align-items:center;gap:10px;padding:14px 16px 10px}
      .ovw-c-h h3{margin:0;font-size:14.5px;font-weight:700}
      .ovw-link{margin-left:auto;display:inline-flex;align-items:center;gap:4px;font-size:12.5px;color:${MSG_PINK};font-weight:650;cursor:pointer;background:none;border:none;font-family:inherit}

      .ovw-seg{display:inline-flex;background:#f4eef1;border-radius:10px;padding:3px}
      .ovw-seg button{border:none;background:transparent;padding:6px 11px;border-radius:7px;font-size:12px;font-weight:650;color:#7a6f78;cursor:pointer;font-family:inherit}
      .ovw-seg button.on{background:#fff;color:${MSG_PINK_DARK};box-shadow:0 1px 2px rgba(0,0,0,.07)}

      .ovw-ch-head{display:flex;align-items:center;gap:8px;padding:14px 16px 2px;flex-wrap:wrap}
      .ovw-ch-head h3{margin:0;font-size:14.5px;font-weight:700}
      .ovw-ch-head .ovw-seg:first-of-type{margin-left:auto}
      .ovw-ch-top{display:flex;align-items:baseline;gap:10px;padding:2px 16px 2px;flex-wrap:wrap}
      .ovw-ch-top .big{font-size:25px;font-weight:800;letter-spacing:-.6px}
      .ovw-ch-top .delta{display:inline-flex;align-items:center;gap:3px;font-size:12px;font-weight:700}
      .ovw-ch-top .cap{margin-left:auto;font-size:11.5px;color:${MSG_MUTED}}
      .ovw-ch-wrap{position:relative;padding:6px 8px}
      .ovw-plot{display:block;width:100%;height:188px}
      .ovw-cross{position:absolute;top:6px;bottom:24px;width:1px;background:#e9cada;pointer-events:none;transform:translateX(-0.5px)}
      .ovw-cdot{position:absolute;width:11px;height:11px;border-radius:50%;background:#fff;border:3px solid ${MSG_PINK};pointer-events:none;transform:translate(-50%,-50%);box-shadow:0 2px 6px rgba(224,21,107,.4)}
      .ovw-tip{position:absolute;pointer-events:none;background:#191015;color:#fff;border-radius:9px;padding:7px 10px;font-size:11.5px;font-weight:650;white-space:nowrap;z-index:5;transform:translate(-50%,-135%)}
      .ovw-tip .tv{color:#ffc3df;font-weight:800}.ovw-tip .td{color:#b9acb4}

      .ovw-row{width:100%;text-align:left;display:flex;align-items:center;gap:12px;padding:11px 16px;border:none;border-top:1px solid #f6f1f4;cursor:pointer;background:#fff;font-family:inherit}
      .ovw-row:hover{background:#fffafc}
      .ovw-av{width:36px;height:36px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:13px}
      .ovw-av.num{background:#f1e6ec;color:#8a5a6f;font-size:12px}
      .ovw-rmid{min-width:0;display:flex;flex-direction:column}
      .ovw-rmid .who{font-weight:650;font-size:13.5px;display:flex;align-items:center;gap:7px;color:#1B1520}
      .ovw-rmid .who .pd{width:8px;height:8px;border-radius:50%}
      .ovw-rmid .who .cn{font-size:10.5px;color:#a99ba4;font-weight:600;text-transform:uppercase;letter-spacing:.3px}
      .ovw-rmid .msg{font-size:12.5px;color:${MSG_MUTED};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:340px;margin-top:1px}
      .ovw-meta{margin-left:auto;text-align:right;flex-shrink:0}
      .ovw-meta .time{font-size:11.5px;color:#9a909a;display:block}
      .ovw-meta .tag{display:inline-block;font-size:10.5px;font-weight:700;padding:2px 9px;border-radius:999px;margin-top:3px}
      .ovw-empty{padding:22px 16px;text-align:center;color:#9a909a;font-size:12.5px}

      .ovw-orow{width:100%;text-align:left;display:flex;align-items:center;gap:13px;padding:12px 16px;border:none;border-top:1px solid #f6f1f4;cursor:pointer;background:#fff;font-family:inherit}
      .ovw-orow:hover{background:#fffafc}
      .ovw-obadge{width:36px;height:36px;border-radius:10px;flex-shrink:0;display:flex;align-items:center;justify-content:center;background:#FDF1F6;color:${MSG_PINK_DARK}}
      .ovw-omid{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
      .ovw-otop{font-size:13px;font-weight:650;color:#1B1520;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ovw-ocust{color:${MSG_MUTED};font-weight:500;margin-left:6px}
      .ovw-oamt{font-size:15px;font-weight:800;letter-spacing:-.3px;color:#1B1520}
      .ovw-ometa{margin-left:auto;text-align:right;flex-shrink:0;display:flex;flex-direction:column;align-items:flex-end;gap:5px}
      .ovw-otime{font-size:11.5px;color:#9a909a}
      .ovw-otag{font-size:10.5px;font-weight:700;padding:3px 10px;border-radius:999px}

      .ovw-jane{padding:16px}
      .ovw-jane .jr{display:flex;align-items:center;gap:13px}
      .ovw-jane .ovw-ring{position:relative;width:56px;height:56px;flex-shrink:0}
      .ovw-jane .ovw-ring svg{width:56px;height:56px;transform:rotate(-90deg)}
      .ovw-jane .ovw-ring .pct{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px}
      .ovw-jane .big{font-weight:700;font-size:15px}
      .ovw-jane .small{font-size:12px;color:${MSG_MUTED};margin-top:1px}
      .ovw-jane .bars{margin-top:14px;display:flex;flex-direction:column;gap:2px}
      .barrow{width:100%;text-align:left;display:flex;align-items:center;gap:11px;font-size:13px;padding:8px;border-radius:10px;cursor:pointer;border:none;background:none;font-family:inherit}
      .barrow:hover{background:#faf4f7}
      .barrow.done{cursor:default}.barrow.done:hover{background:none}
      .barrow .mk{width:20px;height:20px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center}
      .barrow .mk.ok{background:#e4f6ee;color:#1F9D6B}
      .barrow .mk.todo{background:#fff2da;color:#C98A14}
      .barrow .lab{color:#473a42;font-weight:600}
      .barrow.done .lab{color:#9a909a;text-decoration:line-through}
      .barrow .r{margin-left:auto;display:inline-flex;align-items:center;gap:3px;font-size:11.5px;color:${MSG_PINK};font-weight:700}

      .ovw-wallet{padding:16px}
      .ovw-wallet .wtop{display:flex;align-items:center;gap:10px}
      .ovw-wallet .wtop .ic{width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center}
      .ovw-wallet .wbal{font-size:25px;font-weight:800;letter-spacing:-.5px;margin-top:9px;color:#1B1520}
      .ovw-wallet .wnote{font-size:11.5px;margin-top:4px;line-height:1.4}

      .ovw-btn{margin-top:13px;display:inline-flex;align-items:center;gap:7px;background:${MSG_PINK};color:#fff;border:none;border-radius:11px;padding:10px 15px;font-weight:700;font-size:12.5px;cursor:pointer;font-family:inherit}

      .ovw-quick .ovw-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:4px 16px 16px}
      .ovw-ql{display:flex;align-items:center;gap:11px;border:1px solid #F1EBEE;border-radius:12px;padding:11px 12px;cursor:pointer;background:#fff;transition:.13s;text-align:left;font-family:inherit}
      .ovw-ql:hover{border-color:#f0c3d8;background:#fffafc;transform:translateY(-1px)}
      .ovw-ql .qi{width:32px;height:32px;border-radius:9px;background:#FDF1F6;display:flex;align-items:center;justify-content:center;color:${MSG_PINK_DARK};flex-shrink:0}
      .ovw-ql .qt{font-weight:650;font-size:13px;display:block;color:#1B1520}
      .ovw-ql .qs{font-size:11px;color:${MSG_MUTED};display:block;margin-top:1px}

      @media(max-width:1060px){.ovw-cols{grid-template-columns:1fr}.ovw-kpis{grid-template-columns:repeat(2,1fr)}}
      @media(max-width:600px){
        .ovw-kpis{grid-template-columns:1fr 1fr;gap:10px}.ovw-kpi{padding:12px 13px}.ovw-kpi .val{font-size:22px}
        .ovw-plot{height:160px}.ovw-rmid .msg{max-width:50vw}.ovw-quick .ovw-grid{grid-template-columns:1fr}
        .ovw-chips{margin-left:0;width:100%}
      }
      @media(max-width:380px){.ovw-kpis{grid-template-columns:1fr}}
    `}</style>
  );
}

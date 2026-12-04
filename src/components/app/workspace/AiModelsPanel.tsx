'use client';

/**
 * Admin: every AI model our services call, checked against OpenAI's and Google's
 * retirement notices. The backend runs this on the 1st of each month and emails the
 * report; admins can run it here at any time and see where each model is used and
 * what replaces it.
 */

import { AdminService, ModelRetirementItem, ModelRetirementReport, ModelStatus } from '@/src/api/AdminService';
import { useCallback, useEffect, useMemo, useState } from 'react';

const C = {
  pink: '#C2185B',
  pinkDeep: '#8E1545',
  pinkSoft: 'rgba(194,24,91,.07)',
  ink: '#1a0a12',
  body: '#4a4046',
  muted: '#8a8085',
  line: 'rgba(26,10,18,.08)',
  green: '#1e7e34',
  greenSoft: 'rgba(30,126,52,.09)',
  amber: '#b45309',
  amberSoft: 'rgba(245,158,11,.12)',
  red: '#c62828',
  redSoft: 'rgba(198,40,40,.08)',
};
const grad = `linear-gradient(135deg, ${C.pink}, ${C.pinkDeep})`;
const font: React.CSSProperties = { fontFamily: 'var(--wf)' };
const mono: React.CSSProperties = { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' };

const STATUS: Record<ModelStatus, { label: string; fg: string; bg: string }> = {
  shut_down: { label: 'Switched off', fg: C.red, bg: C.redSoft },
  retiring_soon: { label: 'Shutting down', fg: C.amber, bg: C.amberSoft },
  not_found: { label: 'Not found', fg: C.pink, bg: C.pinkSoft },
  deprecated: { label: 'Retiring later', fg: C.muted, bg: 'rgba(0,0,0,.05)' },
  ok: { label: 'Fine', fg: C.green, bg: C.greenSoft },
};
const NEEDS_ACTION: ModelStatus[] = ['shut_down', 'retiring_soon', 'not_found'];

const errText = (e: unknown, fallback: string): string => {
  const x = e as { data?: { detail?: unknown }; response?: { data?: { detail?: unknown } } };
  const d = x?.data?.detail ?? x?.response?.data?.detail;
  return typeof d === 'string' ? d : fallback;
};

const fmtDate = (iso: string | null) =>
  iso
    ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : '—';

const fmtWhen = (iso: string) => {
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const Pill = ({ status }: { status: ModelStatus }) => {
  const s = STATUS[status];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        fontSize: 11,
        fontWeight: 700,
        padding: '3px 8px',
        borderRadius: 999,
        background: s.bg,
        color: s.fg,
        whiteSpace: 'nowrap',
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: s.fg }} />
      {s.label}
    </span>
  );
};

const When = ({ item }: { item: ModelRetirementItem }) => {
  if (!item.shutdown) return <span style={{ color: C.muted }}>No date</span>;
  const d = item.days_left ?? 0;
  const tone = d <= 0 ? C.red : NEEDS_ACTION.includes(item.status) ? C.amber : C.body;
  return (
    <span>
      <span style={{ color: C.ink, fontWeight: 600 }}>{fmtDate(item.shutdown)}</span>
      <span style={{ display: 'block', fontSize: 11, color: tone, marginTop: 1 }}>
        {d <= 0 ? `${-d} day${d === -1 ? '' : 's'} ago` : `in ${d} day${d === 1 ? '' : 's'}`}
      </span>
    </span>
  );
};

function Row({ item }: { item: ModelRetirementItem }) {
  const [open, setOpen] = useState(false);
  const services = Object.entries(item.used_in);
  const places = services.reduce((n, [, w]) => n + w.length, 0);
  return (
    <>
      <tr className="aim-row" onClick={() => setOpen((o) => !o)} style={{ cursor: 'pointer' }}>
        <td style={{ padding: '10px 12px', ...mono, fontSize: 12.5, fontWeight: 600, color: C.ink }}>
          {item.model}
          <span style={{ ...font, display: 'block', fontSize: 11, fontWeight: 500, color: C.muted, marginTop: 1 }}>
            {item.provider === 'google' ? 'Google' : 'OpenAI'}
          </span>
        </td>
        <td style={{ padding: '10px 12px' }}>
          <Pill status={item.status} />
        </td>
        <td style={{ padding: '10px 12px', fontSize: 12.5 }}>
          <When item={item} />
        </td>
        <td style={{ padding: '10px 12px', fontSize: 12.5, color: item.replacement ? C.body : C.muted }}>
          {item.replacement || '—'}
        </td>
        <td style={{ padding: '10px 12px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
            {services.map(([svc]) => (
              <span
                key={svc}
                style={{
                  fontSize: 11,
                  color: C.body,
                  border: `1px solid ${C.line}`,
                  borderRadius: 999,
                  padding: '2px 8px',
                  whiteSpace: 'nowrap',
                }}
              >
                {svc}
              </span>
            ))}
            <span style={{ fontSize: 11, color: C.muted }}>
              {places} place{places === 1 ? '' : 's'} {open ? '▴' : '▾'}
            </span>
          </div>
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={5} style={{ padding: '0 12px 12px', background: 'rgba(26,10,18,.015)' }}>
            <div style={{ display: 'grid', gap: 8, paddingTop: 10 }}>
              {services.map(([svc, where]) => (
                <div key={svc}>
                  <div
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: C.muted,
                      textTransform: 'uppercase',
                      letterSpacing: 0.4,
                    }}
                  >
                    {svc}
                  </div>
                  <div style={{ ...mono, fontSize: 11.5, color: C.body, lineHeight: 1.6, wordBreak: 'break-all' }}>
                    {where.map((w) => (
                      <div key={w}>{w}</div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

export default function AiModelsPanel() {
  const [report, setReport] = useState<ModelRetirementReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState<false | 'check' | 'email'>(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await AdminService.getModelRetirements();
      setReport(data.report);
    } catch (e) {
      setError(errText(e, 'Could not load the latest AI model check.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (email: boolean) => {
    setRunning(email ? 'email' : 'check');
    setError(null);
    setNotice(null);
    try {
      const data = await AdminService.runModelRetirementCheck(email);
      setReport(data.report);
      setNotice(email ? 'Check finished and the report was emailed to the admins.' : 'Check finished.');
    } catch (e) {
      setError(errText(e, 'The check could not run. Try again in a minute.'));
    } finally {
      setRunning(false);
    }
  };

  const items = useMemo(() => {
    const all = report?.items ?? [];
    return showAll ? all : all.filter((i) => NEEDS_ACTION.includes(i.status));
  }, [report, showAll]);

  const counts = report?.counts;
  const stats: { label: string; value: number; color: string }[] = counts
    ? [
        { label: 'Switched off', value: counts.shut_down, color: C.red },
        { label: `Shutting down ≤ ${report?.warn_days ?? 90} days`, value: counts.retiring_soon, color: C.amber },
        { label: 'Not found', value: counts.not_found, color: C.pink },
        { label: 'Retiring later', value: counts.deprecated, color: C.body },
        { label: 'Fine', value: counts.ok, color: C.green },
      ]
    : [];

  const btn = (primary: boolean): React.CSSProperties => ({
    ...font,
    height: 32,
    padding: '0 14px',
    borderRadius: 9,
    fontSize: 12.5,
    fontWeight: 700,
    cursor: running ? 'default' : 'pointer',
    opacity: running ? 0.7 : 1,
    border: primary ? 'none' : `1px solid ${C.line}`,
    background: primary ? grad : '#fff',
    color: primary ? '#fff' : C.body,
    boxShadow: primary ? '0 4px 12px rgba(194,24,91,.22)' : 'none',
    whiteSpace: 'nowrap',
  });

  return (
    <div className="aim" style={{ ...font, display: 'grid', gap: 12, color: C.ink }}>
      <style>{`
        .aim .aim-row:hover { background: rgba(194,24,91,.025); }
        .aim .aim-row td { border-top: 1px solid ${C.line}; vertical-align: top; }
        .aim .aim-ghost:hover:not(:disabled) { border-color: ${C.pink}; color: ${C.pink}; }
      `}</style>

      <div
        style={{
          background: '#fff',
          border: `1px solid ${C.line}`,
          borderRadius: 14,
          padding: '14px 16px',
          boxShadow: '0 1px 2px rgba(26,10,18,.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div
            aria-hidden
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: grad,
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 900,
              fontSize: 13,
              boxShadow: '0 4px 12px rgba(194,24,91,.25)',
            }}
          >
            AI
          </div>
          <div style={{ flex: '1 1 260px', minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 800, letterSpacing: -0.2 }}>AI models — retirement check</div>
            <div style={{ fontSize: 12, color: C.muted, marginTop: 1 }}>
              Every model our services call, against OpenAI&rsquo;s and Google&rsquo;s shutdown notices. Runs on the 1st
              of each month and emails the admins.
              {report && <> Last checked {fmtWhen(report.run_at)}.</>}
            </div>
          </div>
          <button
            type="button"
            className="aim-ghost"
            style={btn(false)}
            disabled={!!running}
            onClick={() => run(true)}
            title="Run the check and email the report to the admins"
          >
            {running === 'email' ? 'Sending…' : 'Run & email'}
          </button>
          <button type="button" style={btn(true)} disabled={!!running} onClick={() => run(false)}>
            {running === 'check' ? 'Checking…' : 'Run check now'}
          </button>
        </div>

        {counts && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
              marginTop: 14,
            }}
          >
            {stats.map((s, i) => (
              <div key={s.label} style={{ padding: '2px 14px', borderLeft: i ? `1px solid ${C.line}` : 'none' }}>
                <div style={{ fontSize: 22, fontWeight: 800, color: s.value ? s.color : C.muted, letterSpacing: -0.5 }}>
                  {s.value}
                </div>
                <div style={{ fontSize: 11.5, color: C.muted }}>{s.label}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div style={{ background: C.redSoft, color: C.red, borderRadius: 10, padding: '10px 14px', fontSize: 12.5 }}>
          {error}
        </div>
      )}
      {notice && !error && (
        <div
          style={{ background: C.greenSoft, color: C.green, borderRadius: 10, padding: '10px 14px', fontSize: 12.5 }}
        >
          {notice}
        </div>
      )}
      {report && report.source_errors.length > 0 && (
        <div
          style={{ background: C.amberSoft, color: C.amber, borderRadius: 10, padding: '10px 14px', fontSize: 12.5 }}
        >
          <b>Some sources couldn&rsquo;t be read, so this report may be incomplete.</b>
          {report.source_errors.map((e) => (
            <div key={e} style={{ marginTop: 3 }}>
              {e}
            </div>
          ))}
        </div>
      )}

      <div
        style={{
          background: '#fff',
          border: `1px solid ${C.line}`,
          borderRadius: 14,
          overflow: 'hidden',
          boxShadow: '0 1px 2px rgba(26,10,18,.04)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 12px' }}>
          {[
            { key: false, label: `Needs attention${report ? ` · ${report.needs_action}` : ''}` },
            { key: true, label: `All models${report ? ` · ${report.items.length}` : ''}` },
          ].map((f) => {
            const active = showAll === f.key;
            return (
              <button
                key={String(f.key)}
                type="button"
                onClick={() => setShowAll(f.key)}
                style={{
                  ...font,
                  fontSize: 12,
                  fontWeight: 700,
                  padding: '5px 11px',
                  borderRadius: 999,
                  cursor: 'pointer',
                  border: `1px solid ${active ? C.pink : C.line}`,
                  background: active ? C.pinkSoft : '#fff',
                  color: active ? C.pink : C.body,
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div style={{ padding: 32, textAlign: 'center', color: C.muted, fontSize: 13 }}>Loading…</div>
        ) : !report ? (
          <div style={{ padding: 32, textAlign: 'center', color: C.muted, fontSize: 13 }}>
            No check has run yet. Press <b>Run check now</b> to run the first one.
          </div>
        ) : items.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: C.green, fontSize: 13, fontWeight: 600 }}>
            Nothing needs attention. No model we use is switched off or shuts down in the next {report.warn_days} days.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 760 }}>
              <thead>
                <tr
                  style={{
                    textAlign: 'left',
                    fontSize: 11,
                    color: C.muted,
                    textTransform: 'uppercase',
                    letterSpacing: 0.4,
                  }}
                >
                  <th style={{ padding: '8px 12px', fontWeight: 700 }}>Model</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700 }}>Status</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700 }}>Shutdown</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700 }}>Replace with</th>
                  <th style={{ padding: '8px 12px', fontWeight: 700 }}>Used in</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <Row key={i.model} item={i} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

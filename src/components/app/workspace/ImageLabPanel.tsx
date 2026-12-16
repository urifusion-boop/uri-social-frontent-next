'use client';

/**
 * Admin: send the same image request to GPT (what Uri uses now) and Seedream 5.5, and compare the
 * pictures, cost and time side by side. Judging a test adds to a running tally. With "Hide which is
 * which" on, the two pictures are shown as A and B in random order until a verdict is given.
 * Nothing here changes which model customers get.
 */

import {
  AdminService,
  ImageLabEngine,
  ImageLabResult,
  ImageLabRun,
  ImageLabStatus,
  ImageLabTwin,
  ImageEngineInfo,
  ImageLabVerdict,
} from '@/src/api/AdminService';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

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

const NAME: Record<ImageLabEngine, string> = { gpt: 'GPT', seedream: 'Seedream 5.5' };
const SIZE_LABEL: Record<string, string> = {
  '1024x1024': 'Square',
  '1024x1536': 'Portrait',
  '1536x1024': 'Landscape',
};
// Rough list prices, only for the estimate shown before running.
const EST = { gpt: 0.047, gptPerPicture: 0.004, seedream: 0.021, seedreamPerPicture: 0.0084 };

const errText = (e: unknown, fallback: string): string => {
  const x = e as { data?: { detail?: unknown }; response?: { data?: { detail?: unknown } } };
  const d = x?.data?.detail ?? x?.response?.data?.detail;
  return typeof d === 'string' ? d : fallback;
};
const cents = (v?: number | null) => (v == null ? '—' : `${(v * 100).toFixed(1)}¢`);
const fmtWhen = (iso: string) =>
  new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

const card: React.CSSProperties = {
  background: '#fff',
  border: `1px solid ${C.line}`,
  borderRadius: 14,
  padding: 18,
};
const btn = (primary: boolean, disabled = false): React.CSSProperties => ({
  ...font,
  border: primary ? 'none' : `1px solid ${C.line}`,
  background: primary ? grad : '#fff',
  color: primary ? '#fff' : C.ink,
  borderRadius: 10,
  padding: '9px 16px',
  fontSize: 13.5,
  fontWeight: 700,
  cursor: disabled ? 'not-allowed' : 'pointer',
  opacity: disabled ? 0.55 : 1,
});

/** Stable per-test order for blind mode, so a picture doesn't jump sides on refresh. */
const blindOrder = (id: string): ImageLabEngine[] =>
  parseInt(id.slice(-2), 16) % 2 === 0 ? ['gpt', 'seedream'] : ['seedream', 'gpt'];

function Picture({ label, r, size }: { label: string; r?: ImageLabResult; size: string }) {
  const [w, h] = size.split('x').map(Number);
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontSize: 13 }}>
        <strong style={{ color: C.ink }}>{label}</strong>
        {r && !r.error && (
          <span style={{ color: C.muted }}>
            {cents(r.cost)} · {r.seconds ?? '—'} s
          </span>
        )}
      </div>
      <div
        style={{
          aspectRatio: `${w} / ${h}`,
          background: '#f6f3f5',
          borderRadius: 10,
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {r?.url ? (
          <a href={r.url} target="_blank" rel="noreferrer" style={{ width: '100%', height: '100%' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r.url} alt={label} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
          </a>
        ) : (
          <span style={{ color: r?.error ? C.red : C.muted, fontSize: 13, padding: 16, textAlign: 'center' }}>
            {r?.error ? `Failed: ${r.error}` : 'Not run'}
          </span>
        )}
      </div>
    </div>
  );
}

function RunCard({
  run,
  blind,
  onJudge,
}: {
  run: ImageLabRun;
  blind: boolean;
  onJudge: (id: string, v: ImageLabVerdict | null) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const both = !!(run.results.gpt?.url && run.results.seedream?.url);
  const hidden = blind && both && !run.verdict;
  const order: ImageLabEngine[] = hidden ? blindOrder(run.id) : run.engines;
  const letter = (i: number) => (i === 0 ? 'A' : 'B');
  const judge = async (v: ImageLabVerdict | null) => {
    setBusy(true);
    try {
      await onJudge(run.id, v);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div style={{ ...card, marginTop: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 12.5, color: C.muted }}>
        <span>
          {fmtWhen(run.at)} · {SIZE_LABEL[run.size] ?? run.size} · {run.references.length} picture
          {run.references.length === 1 ? '' : 's'} sent in ·{' '}
          {run.source === 'app' ? (
            <strong style={{ color: C.pink }}>
              From the app ({run.endpoint === 'edit' ? 'with pictures' : 'new picture'},{' '}
              {run.stage === 'finished' ? 'finished, with logo' : 'before logo'})
            </strong>
          ) : (
            run.by
          )}
        </span>
        {run.verdict && (
          <span style={{ color: C.green, fontWeight: 700 }}>
            {run.verdict === 'same' ? 'Judged: about the same' : `Judged: ${NAME[run.verdict]} better`}
          </span>
        )}
      </div>
      <div style={{ fontSize: 13.5, color: C.body, margin: '8px 0 12px', whiteSpace: 'pre-wrap' }}>
        {run.prompt.length > 400 ? `${run.prompt.slice(0, 400)}…` : run.prompt}
      </div>
      {run.references.length > 0 && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          {run.references.map((u) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={u}
              src={u}
              alt="Sent in"
              style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 8, border: `1px solid ${C.line}` }}
            />
          ))}
        </div>
      )}
      <div style={{ display: 'flex', gap: 16 }}>
        {order.map((e, i) => (
          <Picture key={e} label={hidden ? `Picture ${letter(i)}` : NAME[e]} r={run.results[e]} size={run.size} />
        ))}
      </div>
      {both && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: C.body, marginRight: 4 }}>Which is better?</span>
          {order.map((e, i) => (
            <button
              key={e}
              type="button"
              disabled={busy}
              onClick={() => judge(e)}
              style={{
                ...btn(run.verdict === e, busy),
                padding: '6px 12px',
                fontSize: 12.5,
              }}
            >
              {hidden ? `Picture ${letter(i)}` : NAME[e]}
            </button>
          ))}
          <button
            type="button"
            disabled={busy}
            onClick={() => judge('same')}
            style={{ ...btn(run.verdict === 'same', busy), padding: '6px 12px', fontSize: 12.5 }}
          >
            About the same
          </button>
          {run.verdict && (
            <button
              type="button"
              disabled={busy}
              onClick={() => judge(null)}
              style={{ ...font, border: 'none', background: 'none', color: C.muted, fontSize: 12.5, cursor: 'pointer' }}
            >
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function TwinCard({
  twin,
  ready,
  onChange,
  onRefresh,
}: {
  twin?: ImageLabTwin;
  ready: boolean;
  onChange: (minutes: number) => Promise<void>;
  onRefresh: () => Promise<void>;
}) {
  const [minutes, setMinutes] = useState(30);
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  const on = !!twin?.on;
  return (
    <div style={{ ...card, marginBottom: 14, borderColor: on ? C.green : undefined }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ maxWidth: 660 }}>
          <div style={{ fontSize: 14, fontWeight: 800 }}>Test with the Brand Playbook</div>
          <div style={{ fontSize: 13, color: C.body, marginTop: 4, lineHeight: 1.5 }}>
            1. Turn this on. 2. Make a picture in the app as usual (Create a post, regenerate, or edit with a photo). 3.
            Come back here: the same picture from GPT and from Seedream appears below within a minute, both built from
            the brand&apos;s Playbook and finished the same way, logo included.
          </div>
          <div style={{ fontSize: 13, marginTop: 8 }}>
            {on ? (
              <span style={{ color: C.green, fontWeight: 700 }}>
                On until {twin?.until ? fmtWhen(twin.until) : '—'} (up to {twin?.max} pictures)
              </span>
            ) : (
              <span style={{ color: C.muted }}>Off</span>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {on ? (
            <button style={btn(false, busy)} disabled={busy} onClick={() => act(() => onChange(0))}>
              Turn off
            </button>
          ) : (
            <>
              <select
                value={minutes}
                onChange={(e) => setMinutes(Number(e.target.value))}
                style={{ padding: '8px 10px', borderRadius: 10, border: `1px solid ${C.line}`, fontSize: 13 }}
                aria-label="How long"
              >
                {[15, 30, 60, 120].map((m) => (
                  <option key={m} value={m}>
                    {m < 60 ? `${m} minutes` : `${m / 60} hour${m > 60 ? 's' : ''}`}
                  </option>
                ))}
              </select>
              <button
                style={btn(true, busy || !ready)}
                disabled={busy || !ready}
                onClick={() => act(() => onChange(minutes))}
              >
                Turn on
              </button>
            </>
          )}
          <button style={btn(false, busy)} disabled={busy} onClick={() => act(onRefresh)}>
            Refresh list
          </button>
        </div>
      </div>
    </div>
  );
}

// Plain words for why GPT made a picture instead of Seedream.
const GPT_REASON: Record<string, string> = {
  error: 'Seedream errored',
  timeout: 'Seedream took over 45 s',
  refused: "Seedream's safety filter refused it",
  out_of_credit: 'OpenRouter out of credit',
  failing: 'Seedream paused after 3 failures',
  mask: 'Paint-only-here edit',
  transparent: 'Transparent background',
  several_pictures: 'Several pictures at once',
  too_many_references: 'Over 10 reference photos',
  no_prompt: 'No instructions',
};

function engineToday(t: ImageEngineInfo['today']): string {
  const parts = [`${t.seedream} by Seedream`];
  const extra: string[] = [];
  if (t.seedream_cost) extra.push(`$${t.seedream_cost.toFixed(2)}`);
  if (t.seedream_median_seconds != null) extra.push(`about ${Math.round(t.seedream_median_seconds)} s each`);
  if (extra.length) parts[0] += ` (${extra.join(', ')})`;
  const reasons = Object.entries(t.gpt_reasons).map(([k, n]) => `${GPT_REASON[k] ?? k}: ${n}`);
  parts.push(`${t.gpt} by GPT${reasons.length ? ` (${reasons.join(', ')})` : ''}`);
  return parts.join(' · ');
}

function EngineCard() {
  const [info, setInfo] = useState<ImageEngineInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setInfo(await AdminService.getImageEngine());
      setError('');
    } catch (e) {
      setError(errText(e, "Couldn't load which model makes the pictures."));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const flip = async (main: 'seedream' | 'gpt') => {
    setBusy(true);
    try {
      await AdminService.setImageEngine(main);
      await load();
    } catch (e) {
      setError(errText(e, "Couldn't switch the image model."));
    } finally {
      setBusy(false);
    }
  };
  const main = info?.engine.main ?? 'gpt';
  const t = info?.today;
  return (
    <div style={{ ...card, marginBottom: 14, borderColor: main === 'seedream' ? C.green : undefined }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ maxWidth: 660 }}>
          <div style={{ fontSize: 14, fontWeight: 800 }}>Main image model for the app</div>
          <div style={{ fontSize: 13, color: C.body, marginTop: 4, lineHeight: 1.5 }}>
            With Seedream on, every picture the app makes (posts, edits, ads) tries Seedream first. GPT makes it instead
            when Seedream fails, is slow or refuses. Videos always use GPT.
          </div>
          <div style={{ fontSize: 13, marginTop: 8 }}>
            {main === 'seedream' ? (
              <span style={{ color: C.green, fontWeight: 700 }}>
                Seedream is main, GPT is the backup
                {info?.engine.paused
                  ? ` · Seedream paused for now: ${GPT_REASON[info.engine.paused] ?? info.engine.paused}`
                  : ''}
              </span>
            ) : (
              <span style={{ color: C.muted }}>GPT only</span>
            )}
            {info?.engine.set_by ? (
              <span style={{ color: C.muted }}>
                {' '}
                · set by {info.engine.set_by}
                {info.engine.set_at ? ` ${fmtWhen(info.engine.set_at)}` : ''}
              </span>
            ) : null}
          </div>
          {t && t.pictures > 0 ? (
            <div style={{ fontSize: 13, color: C.body, marginTop: 8, lineHeight: 1.6 }}>Today: {engineToday(t)}</div>
          ) : null}
          {error ? <div style={{ color: C.red, fontSize: 13, marginTop: 8 }}>{error}</div> : null}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {main === 'seedream' ? (
            <button style={btn(false, busy)} disabled={busy} onClick={() => flip('gpt')}>
              Back to GPT only
            </button>
          ) : (
            <button
              style={btn(true, busy || !info?.seedream_ready)}
              disabled={busy || !info?.seedream_ready}
              onClick={() => flip('seedream')}
            >
              Make Seedream main
            </button>
          )}
          <button style={btn(false, busy)} disabled={busy} onClick={load}>
            Refresh
          </button>
        </div>
      </div>
    </div>
  );
}

export default function ImageLabPanel() {
  const [status, setStatus] = useState<ImageLabStatus | null>(null);
  const [runs, setRuns] = useState<ImageLabRun[]>([]);
  const [loadError, setLoadError] = useState('');
  const [prompt, setPrompt] = useState('');
  const [size, setSize] = useState('1024x1536');
  const [engines, setEngines] = useState<ImageLabEngine[]>(['gpt', 'seedream']);
  const [files, setFiles] = useState<File[]>([]);
  const [blind, setBlind] = useState(true);
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const d = await AdminService.getImageLab();
      setStatus(d.status);
      setRuns(d.runs);
      setLoadError('');
    } catch (e) {
      setLoadError(errText(e, "Couldn't load the image tests."));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => previews.forEach((u) => URL.revokeObjectURL(u)), [previews]);

  const maxRefs = status?.max_references ?? 4;
  const left = status ? Math.max(0, status.daily_limit - status.used_today) : 0;
  const seedreamOff = !!status && !status.seedream_ready;
  const chosen = engines.filter((e) => !(e === 'seedream' && seedreamOff));
  const estimate =
    (chosen.includes('gpt') ? EST.gpt + EST.gptPerPicture * files.length : 0) +
    (chosen.includes('seedream') ? EST.seedream + EST.seedreamPerPicture * files.length : 0);
  const canRun = !running && !!prompt.trim() && chosen.length > 0 && left > 0;

  const toggle = (e: ImageLabEngine) =>
    setEngines((cur) => (cur.includes(e) ? cur.filter((x) => x !== e) : [...cur, e]));

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const ok = Array.from(list).filter((f) => ['image/png', 'image/jpeg', 'image/webp'].includes(f.type));
    setFiles((cur) => [...cur, ...ok].slice(0, maxRefs));
    if (fileInput.current) fileInput.current.value = '';
  };

  const runTest = async () => {
    setRunning(true);
    setRunError('');
    try {
      const d = await AdminService.runImageLab({ prompt: prompt.trim(), size, engines: chosen, images: files });
      setStatus(d.status);
      setRuns((cur) => [d.run, ...cur.filter((r) => r.id !== d.run.id)]);
    } catch (e) {
      setRunError(errText(e, 'The test failed. Please try again.'));
    } finally {
      setRunning(false);
    }
  };

  const onJudge = async (id: string, v: ImageLabVerdict | null) => {
    try {
      const d = await AdminService.judgeImageLab(id, v);
      setRuns((cur) => cur.map((r) => (r.id === id ? d.run : r)));
      setStatus((s) => (s ? { ...s, tally: d.tally } : s));
    } catch (e) {
      setRunError(errText(e, "Couldn't save your choice."));
    }
  };

  const setTwin = async (minutes: number) => {
    try {
      const d = await AdminService.setImageTwin(minutes);
      setStatus((st) => (st ? { ...st, twin: d.twin } : st));
      setRunError('');
    } catch (e) {
      setRunError(errText(e, "Couldn't change the Brand Playbook test."));
    }
  };
  const twinOn = !!status?.twin?.on;
  useEffect(() => {
    if (!twinOn) return;
    const timer = setInterval(load, 20000);
    return () => clearInterval(timer);
  }, [twinOn, load]);

  const t = status?.tally;
  const saving = t && t.gpt_cost > 0 ? Math.round((1 - t.seedream_cost / t.gpt_cost) * 100) : null;

  return (
    <div style={{ ...font, color: C.ink }}>
      <div style={{ ...card, marginBottom: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, letterSpacing: -0.2 }}>Image test — GPT vs Seedream</div>
            <div style={{ fontSize: 13, color: C.body, marginTop: 4, maxWidth: 640 }}>
              Both models get exactly the same request at the same time. GPT runs use OpenAI credit, so tests are
              limited per day.
            </div>
          </div>
          {status && (
            <div style={{ fontSize: 12.5, color: C.body, textAlign: 'right', lineHeight: 1.6 }}>
              <div>
                Tests today: <strong>{status.used_today}</strong> of {status.daily_limit}
              </div>
              <div>
                Seedream:{' '}
                <strong style={{ color: status.seedream_ready ? C.green : C.amber }}>
                  {status.seedream_ready ? 'ready' : 'not set up on this server'}
                </strong>
              </div>
            </div>
          )}
        </div>
        {t && t.both_runs > 0 && (
          <div
            style={{
              display: 'flex',
              gap: 18,
              flexWrap: 'wrap',
              marginTop: 14,
              padding: '10px 12px',
              borderRadius: 10,
              background: C.pinkSoft,
              fontSize: 13,
            }}
          >
            <span>
              Judged <strong>{t.judged}</strong> of {t.both_runs}
            </span>
            <span>
              GPT better <strong>{t.gpt}</strong>
            </span>
            <span>
              Seedream better <strong>{t.seedream}</strong>
            </span>
            <span>
              About the same <strong>{t.same}</strong>
            </span>
            <span>
              Cost: GPT <strong>${t.gpt_cost.toFixed(2)}</strong> · Seedream{' '}
              <strong>${t.seedream_cost.toFixed(2)}</strong>
              {saving != null && ` (${saving}% less)`}
            </span>
          </div>
        )}
        {loadError && <div style={{ color: C.red, fontSize: 13, marginTop: 10 }}>{loadError}</div>}
      </div>

      <EngineCard />

      <TwinCard twin={status?.twin} ready={!!status?.seedream_ready} onChange={setTwin} onRefresh={load} />

      <div style={card}>
        <label style={{ fontSize: 13, fontWeight: 700 }} htmlFor="image-lab-prompt">
          What should the picture show?
        </label>
        <textarea
          id="image-lab-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          rows={5}
          maxLength={8000}
          placeholder="For example: A bright Instagram post for a Lagos bakery. Headline “Fresh bread daily”, a smiling baker holding a loaf, price ₦2,500."
          style={{
            ...font,
            width: '100%',
            marginTop: 6,
            padding: 12,
            borderRadius: 10,
            border: `1px solid ${C.line}`,
            fontSize: 14,
            resize: 'vertical',
            boxSizing: 'border-box',
          }}
        />

        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginTop: 14, alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>
              Pictures to send in <span style={{ color: C.muted, fontWeight: 500 }}>(optional, up to {maxRefs})</span>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {previews.map((u, i) => (
                <div key={u} style={{ position: 'relative' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={u}
                    alt={`Picture ${i + 1}`}
                    style={{
                      width: 64,
                      height: 64,
                      objectFit: 'cover',
                      borderRadius: 8,
                      border: `1px solid ${C.line}`,
                    }}
                  />
                  <button
                    type="button"
                    aria-label={`Remove picture ${i + 1}`}
                    onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}
                    style={{
                      position: 'absolute',
                      top: -6,
                      right: -6,
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      border: 'none',
                      background: C.ink,
                      color: '#fff',
                      fontSize: 12,
                      cursor: 'pointer',
                      lineHeight: '20px',
                      padding: 0,
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}
              {files.length < maxRefs && (
                <button type="button" onClick={() => fileInput.current?.click()} style={btn(false)}>
                  + Add picture
                </button>
              )}
              <input
                ref={fileInput}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                multiple
                hidden
                onChange={(e) => addFiles(e.target.files)}
              />
            </div>
            <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>
              With pictures, GPT uses {status?.gpt_models.with_pictures ?? 'its edit model'}; without,{' '}
              {status?.gpt_models.new_picture ?? 'its generate model'}.
            </div>
          </div>

          <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Shape</div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(status?.sizes ?? Object.keys(SIZE_LABEL)).map((s) => (
                <button key={s} type="button" onClick={() => setSize(s)} style={btn(size === s)}>
                  {SIZE_LABEL[s] ?? s}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Models</div>
            <div style={{ display: 'flex', gap: 14, fontSize: 13.5 }}>
              {(['gpt', 'seedream'] as const).map((e) => (
                <label
                  key={e}
                  style={{
                    display: 'flex',
                    gap: 6,
                    alignItems: 'center',
                    cursor: 'pointer',
                    opacity: e === 'seedream' && seedreamOff ? 0.5 : 1,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={engines.includes(e) && !(e === 'seedream' && seedreamOff)}
                    disabled={e === 'seedream' && seedreamOff}
                    onChange={() => toggle(e)}
                  />
                  {NAME[e]}
                </label>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginTop: 18, flexWrap: 'wrap' }}>
          <button type="button" disabled={!canRun} onClick={runTest} style={btn(true, !canRun)}>
            {running ? 'Making the pictures… (up to a minute)' : 'Run test'}
          </button>
          <span style={{ fontSize: 12.5, color: C.muted }}>About {cents(estimate)} for this test</span>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13, marginLeft: 'auto' }}>
            <input type="checkbox" checked={blind} onChange={(e) => setBlind(e.target.checked)} />
            Hide which is which until I judge
          </label>
        </div>
        {left === 0 && status && (
          <div style={{ color: C.amber, fontSize: 13, marginTop: 10 }}>Today&apos;s tests are used up.</div>
        )}
        {runError && <div style={{ color: C.red, fontSize: 13, marginTop: 10 }}>{runError}</div>}
      </div>

      {runs.map((r) => (
        <RunCard key={r.id} run={r} blind={blind} onJudge={onJudge} />
      ))}
      {status && runs.length === 0 && (
        <div style={{ color: C.muted, fontSize: 13, textAlign: 'center', marginTop: 20 }}>No tests yet.</div>
      )}
    </div>
  );
}

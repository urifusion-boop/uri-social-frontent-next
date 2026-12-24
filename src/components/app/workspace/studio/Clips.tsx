'use client';

import { useState } from 'react';
import { BORDER, DARK, GREY, LIGHT, PLATFORMS, PRIMARY } from '@/src/components/app/workspace/VideoStoryboardGenerator';
import LogoToggle from '@/src/components/app/workspace/LogoToggle';
import type { BrandLogo } from '@/src/components/app/workspace/useBrandLogo';
import { SocialMediaAgentService } from '@/src/api/SocialMediaAgentService';
import { studioProblem, VideoStudioService, type StudioClip, type StudioProblem } from '@/src/api/VideoStudioService';
import { card, input, PriceButton, Problem, QuietButton } from './ui';

/** The clips chosen for one video, in order, with the button that joins and saves them. */
export function YourVideo({
  shots,
  logo,
  onMove,
  onRemove,
  onSaved,
}: {
  shots: StudioClip[];
  logo: BrandLogo | null;
  onMove: (jobId: string, by: -1 | 1) => void;
  onRemove: (jobId: string) => void;
  onSaved: () => void;
}) {
  const [platform, setPlatform] = useState(PLATFORMS[0].value);
  // Until the customer touches the switch, it follows what they chose when making the clips.
  const [logoChoice, setLogoChoice] = useState<boolean | null>(null);
  const useLogo = logoChoice ?? shots.some((s) => s.use_logo);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<StudioProblem | null>(null);

  if (!shots.length) return null;
  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const { video_url } = await VideoStudioService.finish(
        shots.map((s) => s.job_id),
        useLogo && !!logo
      );
      const draft = await SocialMediaAgentService.saveVideoDraft({
        merged_video_url: video_url,
        caption: '',
        platforms: [platform],
      });
      if (!draft.status) throw new Error('not saved');
      onSaved();
    } catch (e) {
      setProblem(studioProblem(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Your video" style={{ ...card, marginBottom: 16, borderColor: PRIMARY }}>
      <h3 style={{ fontSize: 15, color: DARK, margin: '0 0 10px' }}>
        Your video · {shots.length} shot{shots.length === 1 ? '' : 's'}
      </h3>
      <ol style={{ listStyle: 'none', margin: '0 0 12px', padding: 0, display: 'grid', gap: 6 }}>
        {shots.map((s, i) => (
          <li key={s.job_id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: DARK }}>
            <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {i + 1}. {s.title}
            </span>
            <QuietButton label={`Move shot ${i + 1} up`} disabled={i === 0} onClick={() => onMove(s.job_id, -1)}>
              ↑
            </QuietButton>
            <QuietButton
              label={`Move shot ${i + 1} down`}
              disabled={i === shots.length - 1}
              onClick={() => onMove(s.job_id, 1)}
            >
              ↓
            </QuietButton>
            <QuietButton label={`Remove shot ${i + 1}`} onClick={() => onRemove(s.job_id)}>
              ×
            </QuietButton>
          </li>
        ))}
      </ol>
      <select
        aria-label="Where it will be posted"
        value={platform}
        onChange={(e) => setPlatform(e.target.value)}
        style={{ ...input, marginBottom: 12 }}
      >
        {PLATFORMS.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </select>
      <LogoToggle logo={logo} on={useLogo} onChange={setLogoChoice} />
      <Problem problem={problem} />
      <PriceButton onClick={save} disabled={busy}>
        {busy ? 'Putting it together…' : shots.length > 1 ? 'Join and save to Drafts' : 'Save to Drafts'}
      </PriceButton>
    </section>
  );
}

export function RecentClips({
  clips,
  state,
  shotIds,
  maxShots,
  onRetry,
  onAdd,
  onUse,
}: {
  clips: StudioClip[];
  state: 'loading' | 'ready' | 'failed';
  shotIds: string[];
  maxShots: number;
  onRetry: () => void;
  onAdd: (clip: StudioClip) => void;
  onUse: (clip: StudioClip, mode: 'edit' | 'extend') => void;
}) {
  return (
    <section aria-label="Recent videos" style={card}>
      <h3 style={{ fontSize: 15, color: DARK, margin: '0 0 12px' }}>Recent videos</h3>
      {state === 'loading' && <p style={{ fontSize: 13, color: GREY, margin: 0 }}>Loading…</p>}
      {state === 'failed' && (
        <p style={{ fontSize: 13, color: GREY, margin: 0 }}>
          Your videos could not be loaded. <QuietButton onClick={onRetry}>Try again</QuietButton>
        </p>
      )}
      {state === 'ready' && !clips.length && (
        <p style={{ fontSize: 13, color: GREY, margin: 0 }}>Your videos will appear here.</p>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 14 }}>
        {clips.map((c) => {
          const added = shotIds.includes(c.job_id);
          return (
            <article key={c.job_id} aria-label={c.title} style={{ minWidth: 0 }}>
              <div
                style={{
                  aspectRatio: '9 / 14',
                  borderRadius: 12,
                  overflow: 'hidden',
                  background: c.video_url ? '#000' : LIGHT,
                  border: `1px solid ${BORDER}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {c.video_url ? (
                  <video
                    src={c.video_url}
                    controls
                    playsInline
                    preload="metadata"
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <p
                    role="status"
                    style={{
                      fontSize: 12.5,
                      color: c.status === 'failed' ? '#B91C1C' : GREY,
                      padding: 12,
                      textAlign: 'center',
                      margin: 0,
                    }}
                  >
                    {c.status === 'failed'
                      ? c.error
                      : c.slow
                        ? 'Taking longer than usual. It will appear here when it is ready.'
                        : 'Making your video… You can leave this page.'}
                  </p>
                )}
              </div>
              <p
                title={c.title}
                style={{
                  fontSize: 12.5,
                  fontWeight: 600,
                  color: DARK,
                  margin: '7px 0',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {c.title}
              </p>
              {c.status === 'ready' && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <QuietButton disabled={added || shotIds.length >= maxShots} onClick={() => onAdd(c)}>
                    {added ? 'Added' : '+ Add shot'}
                  </QuietButton>
                  <QuietButton onClick={() => onUse(c, 'edit')}>Edit</QuietButton>
                  <QuietButton onClick={() => onUse(c, 'extend')}>Extend</QuietButton>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

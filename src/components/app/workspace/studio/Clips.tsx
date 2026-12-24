'use client';

import { useState } from 'react';
import { PLATFORMS } from '@/src/components/app/workspace/VideoStoryboardGenerator';
import LogoToggle from '@/src/components/app/workspace/LogoToggle';
import type { BrandLogo } from '@/src/components/app/workspace/useBrandLogo';
import { SocialMediaAgentService } from '@/src/api/SocialMediaAgentService';
import { studioProblem, VideoStudioService, type StudioClip, type StudioProblem } from '@/src/api/VideoStudioService';
import { ToastTypeEnum } from '@/src/models/enum-models/ToastTypeEnum';
import { downloadUrlFor } from '@/src/utils/cloudinaryDownload.util';
import { ToastService } from '@/src/utils/toast.util';
import css from './studio.module.css';
import { Choices, cx, PriceButton, Problem, QuietButton } from './ui';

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
    <section aria-label="Your video" className={cx(css.panel, css.stack)}>
      <h3>
        Your video
        <span className={css.count}>
          {shots.length} shot{shots.length === 1 ? '' : 's'}
        </span>
      </h3>
      <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
        {shots.map((s, i) => (
          <li key={s.job_id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
            <span className={css.ellipsis} style={{ flex: 1, minWidth: 0 }}>
              {i + 1}. {s.title}
            </span>
            <QuietButton aria-label={`Move shot ${i + 1} up`} disabled={i === 0} onClick={() => onMove(s.job_id, -1)}>
              ↑
            </QuietButton>
            <QuietButton
              aria-label={`Move shot ${i + 1} down`}
              disabled={i === shots.length - 1}
              onClick={() => onMove(s.job_id, 1)}
            >
              ↓
            </QuietButton>
            <QuietButton aria-label={`Remove shot ${i + 1}`} onClick={() => onRemove(s.job_id)}>
              ×
            </QuietButton>
          </li>
        ))}
      </ol>
      <label className={css.label}>
        Where it will be posted
        <select
          className={css.field}
          style={{ marginTop: 5 }}
          value={platform}
          onChange={(e) => setPlatform(e.target.value)}
        >
          {PLATFORMS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <LogoToggle logo={logo} on={useLogo} onChange={setLogoChoice} />
      <Problem problem={problem} />
      <PriceButton onClick={save} disabled={busy}>
        {busy ? 'Putting it together…' : shots.length > 1 ? 'Join and save to Drafts' : 'Save to Drafts'}
      </PriceButton>
    </section>
  );
}

export function RecentClips({
  title,
  clips,
  state,
  shotIds,
  maxShots,
  onRetry,
  onAdd,
  onUse,
}: {
  title: string;
  clips: StudioClip[];
  state: 'loading' | 'ready' | 'failed';
  shotIds: string[];
  maxShots: number;
  onRetry: () => void;
  onAdd: (clip: StudioClip) => void;
  onUse: (clip: StudioClip, mode: 'edit' | 'extend') => void;
}) {
  const [view, setView] = useState<'grid' | 'list'>('grid');

  const download = async (clip: StudioClip) => {
    try {
      const link = document.createElement('a');
      link.href = await downloadUrlFor(clip.video_url!, clip.title);
      link.click();
    } catch {
      ToastService.showToast('The download could not be started. Please try again.', ToastTypeEnum.Error);
    }
  };

  return (
    <section aria-label={title} className={cx(css.panel, css.stack)}>
      <div className={css.row} style={{ justifyContent: 'space-between' }}>
        <h3>
          {title}
          {clips.length > 0 && <span className={css.count}>{clips.length}</span>}
        </h3>
        <Choices
          label="Layout"
          value={view}
          onChange={setView}
          options={[
            { value: 'grid', label: 'Grid' },
            { value: 'list', label: 'List' },
          ]}
        />
      </div>
      {state === 'loading' && <p className={css.muted}>Loading…</p>}
      {state === 'failed' && (
        <p className={css.muted}>
          Your videos could not be loaded.{' '}
          <button type="button" className={css.link} onClick={onRetry}>
            Try again
          </button>
        </p>
      )}
      {state === 'ready' && !clips.length && (
        <p className={css.muted} style={{ padding: '70px 0', textAlign: 'center' }}>
          Your videos will appear here.
        </p>
      )}
      <div className={css[view]}>
        {clips.map((c) => {
          const added = shotIds.includes(c.job_id);
          return (
            <article key={c.job_id} aria-label={c.title} className={css.clip}>
              <div className={css.frame}>
                {c.video_url ? (
                  <video src={c.video_url} controls controlsList="nodownload" playsInline preload="metadata" />
                ) : (
                  <p
                    role="status"
                    className={css.muted}
                    style={c.status === 'failed' ? { color: 'var(--bad)' } : undefined}
                  >
                    {c.status === 'failed'
                      ? c.error
                      : c.slow
                        ? 'Taking longer than usual. It will appear here when it is ready.'
                        : 'Making your video… You can leave this page.'}
                  </p>
                )}
              </div>
              <div style={{ minWidth: 0 }}>
                <p
                  title={c.title}
                  className={css.ellipsis}
                  style={{ fontSize: 13.5, fontWeight: 600, margin: '8px 0' }}
                >
                  {c.title}
                </p>
                {c.status === 'ready' && (
                  <div className={css.row} style={{ gap: 6 }}>
                    <QuietButton disabled={added || shotIds.length >= maxShots} onClick={() => onAdd(c)}>
                      {added ? 'Added' : '+ Add shot'}
                    </QuietButton>
                    <QuietButton onClick={() => onUse(c, 'edit')}>Edit</QuietButton>
                    <QuietButton onClick={() => onUse(c, 'extend')}>Extend</QuietButton>
                    <QuietButton onClick={() => download(c)}>Download</QuietButton>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

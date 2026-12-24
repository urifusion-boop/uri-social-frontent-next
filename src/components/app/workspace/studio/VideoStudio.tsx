'use client';

import { Clapperboard, FolderOpen, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useBrandLogo } from '@/src/components/app/workspace/useBrandLogo';
import {
  VideoStudioService,
  type AssetKind,
  type StudioClip,
  type StudioMode,
  type StudioOptions,
} from '@/src/api/VideoStudioService';
import { ToastTypeEnum } from '@/src/models/enum-models/ToastTypeEnum';
import { ToastService } from '@/src/utils/toast.util';
import { getActiveBrandIdForUser, userSessionStorage } from '@/src/utils/userStorage.util';
import Advert from './Advert';
import { RecentClips, YourVideo } from './Clips';
import QuickClip, { type SourceVideo } from './QuickClip';
import { useSavedAssets } from './SavedAssets';
import css from './studio.module.css';
import { Choices, cx, QuietButton } from './ui';
import { useClips } from './useStudio';

// Shots belong to one brand; switching brand must not carry another's clips over.
const shotsKey = () => `studio:shots:${getActiveBrandIdForUser() ?? ''}`;

function savedShots(): string[] {
  try {
    const saved: unknown = JSON.parse(userSessionStorage.getItem(shotsKey()) ?? '[]');
    return Array.isArray(saved) ? saved.filter((s): s is string => typeof s === 'string') : [];
  } catch {
    return [];
  }
}

/** The Studio tab: quick clips and adverts, and the clips made so far. */
export default function VideoStudio({ onGoToDrafts }: { onGoToDrafts: () => void }) {
  const [options, setOptions] = useState<StudioOptions | null>(null);
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<'clip' | 'advert'>('clip');
  const [advertView, setAdvertView] = useState<'new' | 'history'>('new');
  // A new number gives a fresh advert form, once the last advert has been sent off.
  const [advertForm, setAdvertForm] = useState(0);
  const [picker, setPicker] = useState<AssetKind | null>(null);
  const [mode, setMode] = useState<StudioMode>('text');
  const [source, setSource] = useState<SourceVideo | null>(null);
  const [shotIds, setShotIds] = useState<string[]>(savedShots);
  const top = useRef<HTMLDivElement>(null);
  const saved = useSavedAssets();
  const logo = useBrandLogo();
  const { clips, state, refresh, add } = useClips();

  const load = () => {
    setFailed(false);
    VideoStudioService.options()
      .then(setOptions)
      .catch(() => setFailed(true));
  };
  useEffect(load, []);
  useEffect(() => userSessionStorage.setItem(shotsKey(), JSON.stringify(shotIds)), [shotIds]);

  const shots = shotIds
    .map((id) => clips.find((c) => c.job_id === id))
    .filter((c): c is StudioClip => c?.status === 'ready');
  const move = (id: string, by: -1 | 1) => {
    const ids = shots.map((s) => s.job_id);
    const from = ids.indexOf(id);
    [ids[from], ids[from + by]] = [ids[from + by], ids[from]];
    setShotIds(ids);
  };

  const made = (clip: StudioClip) => {
    add(clip);
    if (clip.kind === 'advert') {
      setAdvertForm((n) => n + 1);
      setAdvertView('history');
    }
    ToastService.showToast('Your video is being made. You can leave this page.', ToastTypeEnum.Success);
  };

  if (!options) {
    return (
      <div className={cx(css.studio, css.dark)}>
        <p className={css.muted}>
          {failed ? 'The Studio could not be loaded. ' : 'Loading the Studio…'}
          {failed && (
            <button type="button" className={css.link} onClick={load}>
              Try again
            </button>
          )}
        </p>
      </div>
    );
  }

  const addShot = (id: string) => setShotIds([...shots.map((s) => s.job_id), id]);
  const newest = clips.find((c) => c.status === 'ready');
  const canKeep = newest && !shotIds.includes(newest.job_id) && shots.length < options.max_joined_clips;
  const recent = {
    state,
    shotIds: shots.map((s) => s.job_id),
    maxShots: options.max_joined_clips,
    onRetry: refresh,
    onAdd: (c: StudioClip) => addShot(c.job_id),
    onUse: (c: StudioClip, next: 'edit' | 'extend') => {
      setTab('clip');
      setMode(next);
      setSource({ kind: 'video', url: c.video_url!, seconds: c.seconds ?? undefined });
      top.current?.scrollIntoView({ behavior: 'smooth' });
    },
  };
  const yourVideo = (
    <YourVideo
      shots={shots}
      logo={logo}
      onMove={move}
      onRemove={(id) => setShotIds((ids) => ids.filter((i) => i !== id))}
      onSaved={() => {
        setShotIds([]);
        ToastService.showToast('Saved to Drafts. You can add a caption and post it from there.', ToastTypeEnum.Success);
        onGoToDrafts();
      }}
    />
  );

  return (
    <div ref={top} data-testid="video-studio" className={cx(css.studio, tab === 'clip' ? css.dark : css.light)}>
      <header className={css.head}>
        <h2>Studio</h2>
        <div className={css.row}>
          <QuietButton
            onClick={() => {
              setTab('clip');
              if (mode !== 'text' && mode !== 'reference') setMode('reference');
              setPicker('character');
            }}
          >
            <Users size={16} aria-hidden /> My characters
          </QuietButton>
          <QuietButton onClick={onGoToDrafts}>
            <FolderOpen size={16} aria-hidden /> My library
          </QuietButton>
        </div>
      </header>
      <Choices
        big
        label="Studio"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'clip', label: 'Quick clip' },
          { value: 'advert', label: 'Advert' },
        ]}
      />

      {/* Both forms stay mounted, so switching between them loses nothing. */}
      <div hidden={tab !== 'clip'}>
        <div className={css.bar}>
          <span>Shot {Math.min(shots.length + 1, options.max_joined_clips)}</span>
          <QuietButton disabled={!shots.length} onClick={() => setShotIds([])}>
            New video
          </QuietButton>
        </div>
        <div className={css.columns}>
          <QuickClip
            options={options}
            saved={saved}
            mode={mode}
            onMode={setMode}
            source={source}
            onSource={setSource}
            picker={picker}
            onPicker={setPicker}
            onNextShot={canKeep ? () => addShot(newest.job_id) : null}
            onMade={made}
          />
          <div className={css.stack}>
            {tab === 'clip' && yourVideo}
            <RecentClips title="Recent videos" clips={clips} {...recent} />
          </div>
        </div>
      </div>

      <div hidden={tab !== 'advert'}>
        <div className={css.row} style={{ justifyContent: 'flex-end', marginBottom: 14 }}>
          <QuietButton aria-pressed={advertView === 'new'} onClick={() => setAdvertView('new')}>
            <Clapperboard size={16} aria-hidden /> New advert
          </QuietButton>
          <QuietButton aria-pressed={advertView === 'history'} onClick={() => setAdvertView('history')}>
            <FolderOpen size={16} aria-hidden /> Advert history
          </QuietButton>
        </div>
        <div hidden={advertView !== 'new'}>
          <Advert key={advertForm} options={options} saved={saved} logo={logo} onMade={made} />
        </div>
        <div hidden={advertView !== 'history'} className={css.stack}>
          {tab === 'advert' && yourVideo}
          <RecentClips title="Your adverts" clips={clips.filter((c) => c.kind === 'advert')} {...recent} />
        </div>
      </div>
    </div>
  );
}

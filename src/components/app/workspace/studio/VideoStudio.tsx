'use client';

import { useEffect, useRef, useState } from 'react';
import { GREY } from '@/src/components/app/workspace/VideoStoryboardGenerator';
import { useBrandLogo } from '@/src/components/app/workspace/useBrandLogo';
import { VideoStudioService, type StudioClip, type StudioMode, type StudioOptions } from '@/src/api/VideoStudioService';
import { ToastTypeEnum } from '@/src/models/enum-models/ToastTypeEnum';
import { ToastService } from '@/src/utils/toast.util';
import { getActiveBrandIdForUser, userSessionStorage } from '@/src/utils/userStorage.util';
import Advert from './Advert';
import { RecentClips, YourVideo } from './Clips';
import QuickClip, { type SourceVideo } from './QuickClip';
import { useSavedAssets } from './SavedAssets';
import { Choices, QuietButton } from './ui';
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
    ToastService.showToast('Your video is being made. It will appear under Recent videos.', ToastTypeEnum.Success);
  };

  if (!options) {
    return failed ? (
      <p style={{ color: GREY, fontSize: 14 }}>
        The Studio could not be loaded. <QuietButton onClick={load}>Try again</QuietButton>
      </p>
    ) : (
      <p style={{ color: GREY, fontSize: 14 }}>Loading the Studio…</p>
    );
  }

  return (
    <div ref={top} data-testid="video-studio" style={{ scrollMarginTop: 80 }}>
      <div style={{ marginBottom: 14 }}>
        <Choices
          label="Studio"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'clip', label: 'Quick clip' },
            { value: 'advert', label: 'Advert' },
          ]}
        />
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
          gap: 18,
          alignItems: 'start',
        }}
      >
        {/* Both forms stay mounted, so switching between them loses nothing. */}
        <div style={{ minWidth: 0 }}>
          <div hidden={tab !== 'clip'}>
            <QuickClip
              options={options}
              saved={saved}
              mode={mode}
              onMode={setMode}
              source={source}
              onSource={setSource}
              onMade={made}
            />
          </div>
          <div hidden={tab !== 'advert'}>
            <Advert options={options} saved={saved} logo={logo} onMade={made} />
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <YourVideo
            shots={shots}
            logo={logo}
            onMove={move}
            onRemove={(id) => setShotIds((ids) => ids.filter((i) => i !== id))}
            onSaved={() => {
              setShotIds([]);
              ToastService.showToast(
                'Saved to Drafts. You can add a caption and post it from there.',
                ToastTypeEnum.Success
              );
              onGoToDrafts();
            }}
          />
          <RecentClips
            clips={clips}
            state={state}
            shotIds={shots.map((s) => s.job_id)}
            maxShots={options.max_joined_clips}
            onRetry={refresh}
            onAdd={(c) => setShotIds([...shots.map((s) => s.job_id), c.job_id])}
            onUse={(c, next) => {
              setTab('clip');
              setMode(next);
              setSource({ kind: 'video', url: c.video_url!, seconds: c.seconds ?? undefined });
              top.current?.scrollIntoView({ behavior: 'smooth' });
            }}
          />
        </div>
      </div>
    </div>
  );
}

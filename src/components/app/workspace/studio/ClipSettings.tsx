'use client';

import type { StudioOptions, StudioQuality, StudioShape, StudioSound } from '@/src/api/VideoStudioService';
import css from './studio.module.css';

export const SHAPE_LABELS: Record<StudioShape, string> = {
  '9:16': 'Portrait 9:16',
  '1:1': 'Square 1:1',
  '16:9': 'Wide 16:9',
  '4:3': 'Classic 4:3',
  '3:4': 'Tall 3:4',
  match: 'Match my photo',
};
export const SOUND_LABELS: Record<StudioSound, string> = { on: 'On', no_music: 'No music', off: 'Silent' };
const LENGTHS = [5, 8, 10, 15];

function Pick<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <label>
      {label}
      <select
        className={css.field}
        value={value}
        onChange={(e) => onChange(options.find((o) => String(o.value) === e.target.value)!.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Length, shape, quality and sound. A setting without its change handler does not apply here and is left out. */
export default function ClipSettings({
  options,
  maxSeconds,
  photo,
  seconds,
  onSeconds,
  shape,
  onShape,
  quality,
  onQuality,
  sound,
  onSound,
}: {
  options: StudioOptions;
  maxSeconds: number;
  photo?: boolean;
  seconds: number;
  onSeconds: (s: number) => void;
  shape?: StudioShape;
  onShape?: (s: StudioShape) => void;
  quality?: StudioQuality;
  onQuality?: (q: StudioQuality) => void;
  sound?: StudioSound;
  onSound?: (s: StudioSound) => void;
}) {
  // A length set for the customer (an advert script that needed longer) is a choice too.
  const lengths = [...new Set([...LENGTHS.filter((s) => s <= maxSeconds), seconds])].sort((a, b) => a - b);
  const shapes: StudioShape[] = photo ? ['match', ...options.shapes] : options.shapes;
  return (
    <div className={css.settings}>
      <Pick
        label="Length"
        value={seconds}
        onChange={onSeconds}
        options={lengths.map((s) => ({ value: s, label: `${s} seconds` }))}
      />
      {shape && onShape && (
        <Pick
          label="Shape"
          value={shape}
          onChange={onShape}
          options={shapes.map((s) => ({ value: s, label: SHAPE_LABELS[s] }))}
        />
      )}
      {quality && onQuality && (
        <Pick
          label="Quality"
          value={quality}
          onChange={onQuality}
          options={options.qualities.map((q) => ({ value: q, label: q === '720p' ? '720p HD' : '480p Draft' }))}
        />
      )}
      {sound && onSound && (
        <Pick
          label="Sound"
          value={sound}
          onChange={onSound}
          options={(Object.keys(SOUND_LABELS) as StudioSound[]).map((s) => ({ value: s, label: SOUND_LABELS[s] }))}
        />
      )}
    </div>
  );
}

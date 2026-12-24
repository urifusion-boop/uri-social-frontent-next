'use client';

import type { StudioOptions, StudioQuality, StudioShape } from '@/src/api/VideoStudioService';
import { Choices, Field } from './ui';

const SHAPE_LABELS: Record<StudioShape, string> = {
  '9:16': '9:16 Reels, TikTok',
  '1:1': '1:1 Square',
  '16:9': '16:9 Wide',
  '4:3': '4:3',
  '3:4': '3:4',
  match: 'Match my photo',
};
const LENGTHS = [5, 8, 10, 15];

export function LengthField({ value, onChange, max }: { value: number; onChange: (s: number) => void; max: number }) {
  // A length set for the customer (an advert script that needed longer) is shown as a choice too.
  const lengths = [...new Set([...LENGTHS.filter((s) => s <= max), value])].sort((a, b) => a - b);
  return (
    <Field label="Length">
      <Choices
        label="Length"
        value={value}
        onChange={onChange}
        options={lengths.map((s) => ({ value: s, label: `${s}s` }))}
      />
    </Field>
  );
}

export function ShapeField({
  value,
  onChange,
  options,
  photo,
}: {
  value: StudioShape;
  onChange: (s: StudioShape) => void;
  options: StudioOptions;
  photo?: boolean;
}) {
  const shapes: StudioShape[] = photo ? ['match', ...options.shapes] : options.shapes;
  return (
    <Field label="Shape">
      <Choices
        label="Shape"
        value={value}
        onChange={onChange}
        options={shapes.map((s) => ({ value: s, label: SHAPE_LABELS[s] }))}
      />
    </Field>
  );
}

export function QualityField({
  value,
  onChange,
  options,
}: {
  value: StudioQuality;
  onChange: (q: StudioQuality) => void;
  options: StudioOptions;
}) {
  return (
    <Field label="Quality">
      <Choices
        label="Quality"
        value={value}
        onChange={onChange}
        options={options.qualities.map((q) => ({ value: q, label: q === '720p' ? '720p HD' : '480p Draft' }))}
      />
    </Field>
  );
}

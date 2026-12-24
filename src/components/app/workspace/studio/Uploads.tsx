'use client';

import { ImagePlus, Video } from 'lucide-react';
import { useId, useState } from 'react';
import { studioProblem, VideoStudioService, type StudioProblem, type StudioUpload } from '@/src/api/VideoStudioService';
import css from './studio.module.css';
import { cx } from './ui';

/** Upload one or more photos, or a video. The parent keeps the list. */
export default function Uploads({
  kind,
  label,
  hint,
  files,
  max,
  onChange,
  onProblem,
}: {
  kind: 'image' | 'video';
  label: string;
  hint: string;
  files: StudioUpload[];
  max: number;
  onChange: (files: StudioUpload[]) => void;
  onProblem: (problem: StudioProblem | null) => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);

  const add = async (picked: File[]) => {
    onProblem(null);
    setBusy(true);
    const done: StudioUpload[] = [];
    try {
      for (const file of picked.slice(0, max - files.length)) {
        const upload = await VideoStudioService.upload(file);
        if (upload.kind !== kind) {
          onProblem({ message: `Please choose a ${kind === 'image' ? 'photo' : 'video'} here.`, needsCredits: false });
          break;
        }
        done.push(upload);
      }
    } catch (e) {
      onProblem(studioProblem(e));
    }
    if (done.length) onChange([...files, ...done]);
    setBusy(false);
  };

  const Icon = kind === 'image' ? ImagePlus : Video;
  const empty = !files.length;
  return (
    <div className={empty ? undefined : css.row}>
      {files.map((f) => (
        <div key={f.url} className={cx(css.thumb, kind === 'video' && css.thumbVideo)}>
          {kind === 'image' ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={f.url} alt="Your upload" />
          ) : (
            <video src={f.url} controls playsInline />
          )}
          <button
            type="button"
            aria-label="Remove"
            className={css.remove}
            onClick={() => onChange(files.filter((x) => x.url !== f.url))}
          >
            ×
          </button>
        </div>
      ))}
      {files.length < max && (
        <label htmlFor={id} className={cx(css.zone, !empty && css.zoneSmall)}>
          <Icon size={empty ? 26 : 18} aria-hidden />
          {busy ? 'Uploading…' : empty ? label : 'Add more'}
          {empty && <small>{hint}</small>}
          <input
            id={id}
            type="file"
            className={css.file}
            disabled={busy}
            multiple={max > 1}
            accept={kind === 'image' ? 'image/png,image/jpeg,image/webp' : 'video/mp4,video/quicktime'}
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (picked.length) void add(picked);
            }}
          />
        </label>
      )}
    </div>
  );
}

export function RightsCheck({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className={css.check}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>I have the right to use what I uploaded, and permission to change it with AI.</span>
    </label>
  );
}

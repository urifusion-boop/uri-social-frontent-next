'use client';

import { useId, useState } from 'react';
import { BORDER, DARK, GREY, LIGHT } from '@/src/components/app/workspace/VideoStoryboardGenerator';
import { studioProblem, VideoStudioService, type StudioProblem, type StudioUpload } from '@/src/api/VideoStudioService';

/** Upload one or more photos, or a video. The parent keeps the list. */
export default function Uploads({
  kind,
  label,
  files,
  max,
  onChange,
  onProblem,
}: {
  kind: 'image' | 'video';
  label: string;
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

  return (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
      {files.map((f) => (
        <div
          key={f.url}
          style={{ position: 'relative', width: kind === 'video' ? 150 : 88, height: kind === 'video' ? 200 : 88 }}
        >
          {kind === 'image' ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={f.url}
              alt="Your upload"
              style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 10 }}
            />
          ) : (
            <video
              src={f.url}
              controls
              playsInline
              style={{ width: '100%', height: '100%', borderRadius: 10, background: '#000' }}
            />
          )}
          <button
            type="button"
            aria-label="Remove"
            onClick={() => onChange(files.filter((x) => x.url !== f.url))}
            style={{
              position: 'absolute',
              top: 4,
              right: 4,
              width: 26,
              height: 26,
              borderRadius: 99,
              border: 'none',
              background: 'rgba(0,0,0,.65)',
              color: '#fff',
              cursor: 'pointer',
              fontSize: 14,
            }}
          >
            ×
          </button>
        </div>
      ))}
      {files.length < max && (
        <label
          htmlFor={id}
          style={{
            minWidth: 150,
            minHeight: 88,
            padding: '0 14px',
            borderRadius: 10,
            border: `2px dashed ${BORDER}`,
            background: LIGHT,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: busy ? 'default' : 'pointer',
            fontSize: 13,
            fontWeight: 600,
            color: busy ? GREY : DARK,
          }}
        >
          {busy ? 'Uploading…' : `+ ${label}`}
          <input
            id={id}
            type="file"
            disabled={busy}
            multiple={max > 1}
            accept={kind === 'image' ? 'image/png,image/jpeg,image/webp' : 'video/mp4,video/quicktime'}
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (picked.length) void add(picked);
            }}
            style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
          />
        </label>
      )}
    </div>
  );
}

export function RightsCheck({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label
      style={{
        display: 'flex',
        gap: 8,
        alignItems: 'flex-start',
        fontSize: 12.5,
        color: DARK,
        margin: '0 0 14px',
        lineHeight: 1.5,
      }}
    >
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ marginTop: 3 }} />I
      have the right to use what I uploaded, and permission to change it with AI.
    </label>
  );
}

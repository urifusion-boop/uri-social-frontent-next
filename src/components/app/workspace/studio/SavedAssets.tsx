'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BORDER, DARK, GREY, LIGHT, PRIMARY } from '@/src/components/app/workspace/VideoStoryboardGenerator';
import {
  studioProblem,
  VideoStudioService,
  type AssetKind,
  type StudioAsset,
  type StudioProblem,
  type StudioUpload,
} from '@/src/api/VideoStudioService';
import { Choices, input, PriceButton, Problem, QuietButton, TINT } from './ui';
import Uploads, { RightsCheck } from './Uploads';

const POLL_MS = 6000;
const COPY = {
  character: {
    one: 'character',
    many: 'Characters',
    example: 'e.g. Amina, university student in her 20s, short twists, yellow top',
  },
  location: {
    one: 'location',
    many: 'Locations',
    example: 'e.g. A bright provisions shop in Yaba, full shelves, morning light',
  },
} as const;

/** The brand's saved characters and locations, shared by every form on the page. */
export function useSavedAssets() {
  const [assets, setAssets] = useState<StudioAsset[]>([]);
  const [failed, setFailed] = useState(false);
  const refresh = useCallback(async () => {
    try {
      setAssets(await VideoStudioService.assets());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);
  const drawing = assets.some((a) => a.status === 'drawing');
  useEffect(() => {
    if (!drawing) return;
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [drawing, refresh]);
  return { assets, failed, refresh };
}

export type SavedAssetsState = ReturnType<typeof useSavedAssets>;

/** Pick saved characters or locations for a clip, or add a new one. */
export default function SavedAssets({
  kind,
  max,
  saved,
  picked,
  onChange,
  drawCredits,
}: {
  kind: AssetKind;
  max: number;
  saved: SavedAssetsState;
  picked: string[];
  onChange: (ids: string[]) => void;
  drawCredits: number;
}) {
  const copy = COPY[kind];
  const mine = saved.assets.filter((a) => a.kind === kind);
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState<StudioProblem | null>(null);

  const toggle = (id: string) =>
    onChange(picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id].slice(-max));

  const remove = async (asset: StudioAsset) => {
    if (!window.confirm(`Delete ${asset.name}? Videos you already made keep it.`)) return;
    try {
      await VideoStudioService.deleteAsset(asset.id);
      onChange(picked.filter((p) => p !== asset.id));
      await saved.refresh();
    } catch (e) {
      setProblem(studioProblem(e));
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {mine.map((a) => {
          const on = picked.includes(a.id);
          return (
            <div key={a.id} style={{ width: 88, position: 'relative' }}>
              <button
                type="button"
                aria-pressed={on}
                aria-label={`Use ${a.name}`}
                disabled={a.status !== 'ready'}
                onClick={() => toggle(a.id)}
                style={{
                  width: 88,
                  height: 88,
                  padding: 0,
                  borderRadius: 10,
                  overflow: 'hidden',
                  background: LIGHT,
                  border: `2.5px solid ${on ? PRIMARY : BORDER}`,
                  cursor: a.status === 'ready' ? 'pointer' : 'default',
                  fontSize: 11.5,
                  color: GREY,
                  fontFamily: 'inherit',
                }}
              >
                {a.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={a.image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : a.status === 'drawing' ? (
                  'Drawing…'
                ) : (
                  'Could not be drawn'
                )}
              </button>
              <button
                type="button"
                aria-label={`Delete ${a.name}`}
                onClick={() => remove(a)}
                style={{
                  position: 'absolute',
                  top: 5,
                  right: 5,
                  width: 24,
                  height: 24,
                  borderRadius: 99,
                  border: 'none',
                  background: 'rgba(0,0,0,.6)',
                  color: '#fff',
                  cursor: 'pointer',
                }}
              >
                ×
              </button>
              <p
                title={a.name}
                style={{
                  fontSize: 12,
                  color: on ? PRIMARY : DARK,
                  fontWeight: on ? 700 : 500,
                  margin: '4px 0 0',
                  textAlign: 'center',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {a.name}
              </p>
            </div>
          );
        })}
        {!adding && <QuietButton onClick={() => setAdding(true)}>+ New {copy.one}</QuietButton>}
      </div>
      {saved.failed && !mine.length && (
        <p style={{ fontSize: 12.5, color: GREY, margin: '8px 0 0' }}>
          Your saved {copy.many.toLowerCase()} could not be loaded.{' '}
          <button
            type="button"
            onClick={saved.refresh}
            style={{ border: 0, background: 'none', color: PRIMARY, fontWeight: 700, cursor: 'pointer' }}
          >
            Try again
          </button>
        </p>
      )}
      <Problem problem={problem} />
      {adding && (
        <AddAsset
          kind={kind}
          drawCredits={drawCredits}
          onClose={() => setAdding(false)}
          onAdded={async (asset) => {
            setAdding(false);
            await saved.refresh();
            if (asset.status === 'ready') toggle(asset.id);
          }}
        />
      )}
    </div>
  );
}

function AddAsset({
  kind,
  drawCredits,
  onAdded,
  onClose,
}: {
  kind: AssetKind;
  drawCredits: number;
  onAdded: (asset: StudioAsset) => Promise<void>;
  onClose: () => void;
}) {
  const copy = COPY[kind];
  const [how, setHow] = useState<'upload' | 'describe'>('upload');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [photos, setPhotos] = useState<StudioUpload[]>([]);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<StudioProblem | null>(null);
  const key = useRef(crypto.randomUUID());

  const ready = !!name.trim() && (how === 'upload' ? photos.length > 0 && rights : description.trim().length >= 3);
  const save = async () => {
    setBusy(true);
    setProblem(null);
    try {
      await onAdded(
        await VideoStudioService.addAsset(
          {
            kind,
            name: name.trim(),
            description: description.trim(),
            image_url: how === 'upload' ? photos[0].url : '',
          },
          key.current
        )
      );
    } catch (e) {
      setProblem(studioProblem(e));
      setBusy(false);
    }
  };

  return (
    <div style={{ marginTop: 12, padding: 14, borderRadius: 12, background: TINT }}>
      <div style={{ display: 'grid', gap: 10 }}>
        <Choices
          label={`How to add a ${copy.one}`}
          value={how}
          onChange={setHow}
          options={[
            { value: 'upload', label: 'Upload a photo' },
            { value: 'describe', label: 'Describe it' },
          ]}
        />
        <input
          aria-label={`${copy.one} name`}
          placeholder="Name"
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
          style={input}
        />
        {how === 'upload' ? (
          <>
            <Uploads
              kind="image"
              label="Add photo"
              files={photos}
              max={1}
              onChange={setPhotos}
              onProblem={setProblem}
            />
            {photos.length > 0 && <RightsCheck checked={rights} onChange={setRights} />}
          </>
        ) : (
          <textarea
            aria-label={`Describe the ${copy.one}`}
            placeholder={copy.example}
            maxLength={600}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            style={{ ...input, resize: 'vertical' }}
          />
        )}
        <Problem problem={problem} />
        <PriceButton
          disabled={!ready || busy}
          onClick={save}
          quote={how === 'describe' && drawCredits ? { billing: 'on', credits_required: drawCredits } : null}
        >
          {busy ? 'Saving…' : how === 'describe' ? `Create ${copy.one}` : `Save ${copy.one}`}
        </PriceButton>
        <QuietButton onClick={onClose}>Cancel</QuietButton>
      </div>
    </div>
  );
}

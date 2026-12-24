'use client';

import { Plus } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  studioProblem,
  VideoStudioService,
  type AssetKind,
  type StudioAsset,
  type StudioProblem,
  type StudioUpload,
} from '@/src/api/VideoStudioService';
import css from './studio.module.css';
import { Choices, PriceButton, Problem, QuietButton } from './ui';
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
  const [search, setSearch] = useState('');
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

  const shown = mine.filter((a) => a.name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <div className={css.stack} style={{ gap: 12 }}>
      {mine.length > 6 && (
        <input
          className={css.field}
          aria-label={`Search ${copy.many.toLowerCase()}`}
          placeholder={`Search ${copy.many.toLowerCase()}`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      )}
      <div className={css.row} style={{ alignItems: 'flex-start' }}>
        {shown.map((a) => (
          <div key={a.id} className={css.asset}>
            <button
              type="button"
              className={css.pick}
              aria-pressed={picked.includes(a.id)}
              aria-label={`Use ${a.name}`}
              disabled={a.status !== 'ready'}
              onClick={() => toggle(a.id)}
            >
              {a.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={a.image_url} alt="" />
              ) : a.status === 'drawing' ? (
                'Drawing…'
              ) : (
                'Could not be drawn'
              )}
            </button>
            <button type="button" aria-label={`Delete ${a.name}`} className={css.remove} onClick={() => remove(a)}>
              ×
            </button>
            <p
              title={a.name}
              className={css.ellipsis}
              style={{ fontSize: 12.5, margin: '4px 0 0', textAlign: 'center' }}
            >
              {a.name}
            </p>
          </div>
        ))}
      </div>
      {!adding && (
        <QuietButton onClick={() => setAdding(true)}>
          <Plus size={15} aria-hidden /> New {copy.one}
        </QuietButton>
      )}
      {saved.failed && !mine.length && (
        <p className={css.muted}>
          Your saved {copy.many.toLowerCase()} could not be loaded.{' '}
          <button type="button" className={css.link} onClick={saved.refresh}>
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
    <div className={css.composer}>
      <div className={css.stack} style={{ gap: 10 }}>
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
          className={css.field}
        />
        {how === 'upload' ? (
          <>
            <Uploads
              kind="image"
              label="Add photo"
              hint="JPG, PNG or WEBP"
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
            className={css.field}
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

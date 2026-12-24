'use client';

import { useState } from 'react';
import { GREY } from '@/src/components/app/workspace/VideoStoryboardGenerator';
import type {
  StudioClip,
  StudioMode,
  StudioOptions,
  StudioQuality,
  StudioShape,
  StudioSound,
  StudioUpload,
} from '@/src/api/VideoStudioService';
import { LengthField, QualityField, ShapeField } from './ClipSettings';
import SavedAssets, { type SavedAssetsState } from './SavedAssets';
import { Choices, Field, input, PriceButton, Problem, card } from './ui';
import Uploads, { RightsCheck } from './Uploads';
import { countWords, useMakeClip, useQuote, wordsThatFit } from './useStudio';
import VoiceNote from './VoiceNote';

const MODES: { value: StudioMode; label: string; help: string; placeholder: string }[] = [
  {
    value: 'text',
    label: 'Text',
    help: 'Describe it and we make it.',
    placeholder: 'e.g. A baker in Lagos pulls fresh bread from the oven, steam rising, warm morning light.',
  },
  {
    value: 'image',
    label: 'Image',
    help: 'Bring one photo to life.',
    placeholder: 'What should move? e.g. Slow push in while steam rises from the cup.',
  },
  {
    value: 'reference',
    label: 'Reference',
    help: 'Keep your product, person or place looking the same.',
    placeholder: 'e.g. Amina holds the bottle up to the camera and smiles.',
  },
  {
    value: 'edit',
    label: 'Edit',
    help: 'Change something in a video you have.',
    placeholder: 'e.g. Change the background to a beach at sunset.',
  },
  {
    value: 'extend',
    label: 'Extend',
    help: 'Carry a video on from where it ends.',
    placeholder: 'What happens next? e.g. She turns and walks out of the shop.',
  },
];

export interface SourceVideo extends StudioUpload {
  kind: 'video';
}

export default function QuickClip({
  options,
  saved,
  mode,
  onMode,
  source,
  onSource,
  onMade,
}: {
  options: StudioOptions;
  saved: SavedAssetsState;
  mode: StudioMode;
  onMode: (mode: StudioMode) => void;
  source: SourceVideo | null;
  onSource: (source: SourceVideo | null) => void;
  onMade: (clip: StudioClip) => void;
}) {
  const [prompt, setPrompt] = useState('');
  const [photo, setPhoto] = useState<StudioUpload[]>([]);
  const [references, setReferences] = useState<StudioUpload[]>([]);
  const [characters, setCharacters] = useState<string[]>([]);
  const [locations, setLocations] = useState<string[]>([]);
  const [seconds, setSeconds] = useState(5);
  const [shape, setShape] = useState<StudioShape>('9:16');
  const [quality, setQuality] = useState<StudioQuality>('720p');
  const [sound, setSound] = useState<StudioSound>('on');
  const [narration, setNarration] = useState('');
  const [rights, setRights] = useState(false);
  const { make, busy, problem, setProblem } = useMakeClip(onMade);

  const about = MODES.find((m) => m.value === mode)!;
  const fromVideo = mode === 'edit' || mode === 'extend';
  const usesAssets = mode === 'text' || mode === 'reference';
  const length = mode === 'extend' ? Math.min(seconds, options.max_extend_seconds) : seconds;
  const editSeconds = Math.min(options.max_edit_seconds, Math.max(1, Math.ceil(source?.seconds ?? 5)));
  const quote = useQuote(mode, mode === 'edit' ? editSeconds : length);
  const assetIds = usesAssets ? [...characters, ...locations] : [];
  const shapeSent = mode === 'image' || shape !== 'match' ? shape : '9:16';

  const room = wordsThatFit(length, options.words_per_second);
  const words = countWords(narration);
  const speaks = !fromVideo && sound !== 'off' && words > 0;
  const uploaded =
    (mode === 'image' && photo.length > 0) ||
    (mode === 'reference' && references.length > 0) ||
    (fromVideo && !!source);

  // The first thing still missing, said on the button.
  const missing =
    mode === 'image' && !photo.length
      ? 'Add a photo first'
      : fromVideo && !source
        ? 'Add a video first'
        : mode === 'edit' && (source?.seconds ?? 0) > options.max_edit_seconds + 0.5
          ? `Videos up to ${options.max_edit_seconds}s can be edited`
          : mode === 'reference' && !references.length && !assetIds.length
            ? 'Add a photo, character or location'
            : mode !== 'image' && !prompt.trim()
              ? 'Describe it first'
              : speaks && words > room
                ? `Shorten the narration to about ${room} words`
                : uploaded && !rights
                  ? 'Confirm you can use your upload'
                  : null;

  const submit = () =>
    make(
      fromVideo
        ? { mode, prompt: prompt.trim(), seconds: length, video_url: source!.url }
        : {
            mode,
            prompt: prompt.trim(),
            seconds: length,
            shape: shapeSent,
            quality,
            sound,
            image_url: mode === 'image' ? photo[0].url : '',
            references: mode === 'reference' ? references.map((r) => ({ url: r.url, role: 'reference' as const })) : [],
            asset_ids: assetIds,
            spoken_line: speaks ? narration.trim() : '',
          }
    );

  return (
    <div style={card}>
      <Choices label="What to make from" value={mode} onChange={onMode} options={MODES} />
      <p style={{ fontSize: 12.5, color: GREY, margin: '8px 0 14px' }}>{about.help}</p>

      <textarea
        aria-label="Your idea"
        placeholder={about.placeholder}
        rows={4}
        maxLength={3000}
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        style={{ ...input, resize: 'vertical', fontSize: 15 }}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '8px 0 16px' }}>
        <VoiceNote onProblem={setProblem} onText={(t) => setPrompt((p) => (p.trim() ? `${p.trim()} ${t}` : t))} />
      </div>

      {mode === 'image' && (
        <Field label="Your photo">
          <Uploads kind="image" label="Add photo" files={photo} max={1} onChange={setPhoto} onProblem={setProblem} />
        </Field>
      )}
      {mode === 'reference' && (
        <Field label="Reference photos" hint="your product, a style, a person">
          <Uploads
            kind="image"
            label="Add photos"
            files={references}
            max={6}
            onChange={setReferences}
            onProblem={setProblem}
          />
        </Field>
      )}
      {fromVideo && (
        <Field label="Your video" hint={mode === 'edit' ? `up to ${options.max_edit_seconds} seconds` : undefined}>
          <Uploads
            kind="video"
            label="Add video"
            files={source ? [source] : []}
            max={1}
            onChange={(files) => onSource((files[0] as SourceVideo) ?? null)}
            onProblem={setProblem}
          />
        </Field>
      )}
      {usesAssets && (
        <>
          <Field label="Characters" hint="optional, up to 3">
            <SavedAssets
              kind="character"
              max={3}
              saved={saved}
              picked={characters}
              onChange={setCharacters}
              drawCredits={options.draw_credits}
            />
          </Field>
          <Field label="Location" hint="optional">
            <SavedAssets
              kind="location"
              max={1}
              saved={saved}
              picked={locations}
              onChange={setLocations}
              drawCredits={options.draw_credits}
            />
          </Field>
        </>
      )}

      {mode === 'extend' && <LengthField value={length} onChange={setSeconds} max={options.max_extend_seconds} />}
      {!fromVideo && (
        <>
          <LengthField value={seconds} onChange={setSeconds} max={options.max_seconds} />
          <ShapeField value={shapeSent} onChange={setShape} options={options} photo={mode === 'image'} />
          <QualityField value={quality} onChange={setQuality} options={options} />
          <Field label="Sound">
            <Choices
              label="Sound"
              value={sound}
              onChange={setSound}
              options={[
                { value: 'on', label: 'On' },
                { value: 'no_music', label: 'No music' },
                { value: 'off', label: 'Silent' },
              ]}
            />
          </Field>
          {sound !== 'off' && (
            <Field label="Narrator" hint={`optional, ${words}/${room} words`}>
              <textarea
                aria-label="Narrator's words"
                placeholder="The exact words a narrator says over the clip"
                rows={2}
                maxLength={600}
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                style={{ ...input, resize: 'vertical' }}
              />
            </Field>
          )}
        </>
      )}

      {uploaded && <RightsCheck checked={rights} onChange={setRights} />}
      <Problem problem={problem} />
      <PriceButton quote={quote} disabled={busy || !!missing} onClick={submit}>
        {busy
          ? 'Starting…'
          : (missing ?? (mode === 'edit' ? 'Edit video' : mode === 'extend' ? 'Extend video' : 'Generate video'))}
      </PriceButton>
    </div>
  );
}

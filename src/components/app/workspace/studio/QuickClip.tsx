'use client';

import { AtSign, MapPin, MessageSquareText, Volume2 } from 'lucide-react';
import { useState } from 'react';
import type {
  AssetKind,
  StudioClip,
  StudioMode,
  StudioOptions,
  StudioQuality,
  StudioShape,
  StudioSound,
  StudioUpload,
} from '@/src/api/VideoStudioService';
import ClipSettings, { SOUND_LABELS } from './ClipSettings';
import SavedAssets, { type SavedAssetsState } from './SavedAssets';
import css from './studio.module.css';
import { Choices, cx, PriceButton, Problem, QuietButton } from './ui';
import Uploads, { RightsCheck } from './Uploads';
import { countWords, useMakeClip, useQuote, wordsThatFit } from './useStudio';
import VoiceNote from './VoiceNote';

const MODES: { value: StudioMode; label: string; placeholder: string }[] = [
  {
    value: 'image',
    label: 'Image to video',
    placeholder: 'What should move? e.g. Slow push in while steam rises from the cup.',
  },
  {
    value: 'text',
    label: 'Text to video',
    placeholder:
      'Describe the video. e.g. A baker in Lagos pulls fresh bread from the oven, steam rising, warm morning light.',
  },
  {
    value: 'reference',
    label: 'Reference to video',
    placeholder: 'Describe the video. e.g. Amina holds the bottle up to the camera and smiles.',
  },
  {
    value: 'edit',
    label: 'Edit video',
    placeholder: 'What should change? e.g. Make the background a beach at sunset.',
  },
  {
    value: 'extend',
    label: 'Extend video',
    placeholder: 'What happens next? e.g. She turns and walks out of the shop.',
  },
];
const SOUNDS: StudioSound[] = ['on', 'no_music', 'off'];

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
  picker,
  onPicker,
  onNextShot,
  onMade,
}: {
  options: StudioOptions;
  saved: SavedAssetsState;
  mode: StudioMode;
  onMode: (mode: StudioMode) => void;
  source: SourceVideo | null;
  onSource: (source: SourceVideo | null) => void;
  picker: AssetKind | null;
  onPicker: (picker: AssetKind | null) => void;
  /** Keeps the newest finished clip as a shot; null when there is none to keep. */
  onNextShot: (() => void) | null;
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
  const [narrating, setNarrating] = useState(false);
  const [narration, setNarration] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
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
  const speaks = !fromVideo && narrating && sound !== 'off' && words > 0;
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
            ? 'Add a reference first'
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

  const count = (n: number) => (n ? ` · ${n}` : '');
  const summary =
    mode === 'extend'
      ? `+${length}s`
      : `${length}s · ${shapeSent === 'match' ? 'Photo shape' : shapeSent} · ${quality}`;

  return (
    <section aria-label="Create a clip" className={cx(css.panel, css.stack)}>
      <Choices look="modes" label="What to make from" value={mode} onChange={onMode} options={MODES} />

      <div className={css.composer}>
        <textarea
          className={css.field}
          aria-label="Your idea"
          placeholder={about.placeholder}
          rows={5}
          maxLength={3000}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <div className={css.chips}>
          <VoiceNote onProblem={setProblem} onText={(t) => setPrompt((p) => (p.trim() ? `${p.trim()} ${t}` : t))} />
          {usesAssets && (
            <>
              <QuietButton
                aria-expanded={picker === 'character'}
                onClick={() => onPicker(picker === 'character' ? null : 'character')}
              >
                <AtSign size={15} aria-hidden /> Characters{count(characters.length)}
              </QuietButton>
              <QuietButton
                aria-expanded={picker === 'location'}
                onClick={() => onPicker(picker === 'location' ? null : 'location')}
              >
                <MapPin size={15} aria-hidden /> Locations{count(locations.length)}
              </QuietButton>
            </>
          )}
          {!fromVideo && (
            <QuietButton
              aria-label={`Sound: ${SOUND_LABELS[sound]}`}
              onClick={() => setSound(SOUNDS[(SOUNDS.indexOf(sound) + 1) % SOUNDS.length])}
            >
              <Volume2 size={15} aria-hidden /> {SOUND_LABELS[sound]}
            </QuietButton>
          )}
          {!fromVideo && sound !== 'off' && (
            <QuietButton aria-expanded={narrating} onClick={() => setNarrating(!narrating)}>
              <MessageSquareText size={15} aria-hidden /> Narrator
            </QuietButton>
          )}
        </div>
        {!fromVideo && narrating && sound !== 'off' && (
          <div style={{ marginTop: 10 }}>
            <textarea
              className={css.field}
              aria-label="Narrator's words"
              placeholder="The exact words a narrator says over the clip"
              rows={2}
              maxLength={600}
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
            />
            <p className={css.muted}>
              {words}/{room} words
            </p>
          </div>
        )}
      </div>

      {/* Both pickers stay in place while hidden, so a half-typed new character is not lost. */}
      <div hidden={!usesAssets || picker !== 'character'}>
        <SavedAssets
          kind="character"
          max={3}
          saved={saved}
          picked={characters}
          onChange={setCharacters}
          drawCredits={options.draw_credits}
        />
      </div>
      <div hidden={!usesAssets || picker !== 'location'}>
        <SavedAssets
          kind="location"
          max={1}
          saved={saved}
          picked={locations}
          onChange={setLocations}
          drawCredits={options.draw_credits}
        />
      </div>

      {mode === 'image' && (
        <Uploads
          kind="image"
          label="Add a photo"
          hint="JPG, PNG or WEBP, up to 10 MB"
          files={photo}
          max={1}
          onChange={setPhoto}
          onProblem={setProblem}
        />
      )}
      {mode === 'reference' && (
        <Uploads
          kind="image"
          label="Add references"
          hint="Up to 6 photos: a product, a person, a style"
          files={references}
          max={6}
          onChange={setReferences}
          onProblem={setProblem}
        />
      )}
      {fromVideo && (
        <Uploads
          kind="video"
          label="Add a video"
          hint={mode === 'edit' ? `MP4 or MOV, up to ${options.max_edit_seconds} seconds` : 'MP4 or MOV, up to 100 MB'}
          files={source ? [source] : []}
          max={1}
          onChange={(files) => onSource((files[0] as SourceVideo) ?? null)}
          onProblem={setProblem}
        />
      )}
      {uploaded && <RightsCheck checked={rights} onChange={setRights} />}

      {settingsOpen && mode !== 'edit' && (
        <ClipSettings
          options={options}
          maxSeconds={mode === 'extend' ? options.max_extend_seconds : options.max_seconds}
          photo={mode === 'image'}
          seconds={length}
          onSeconds={setSeconds}
          {...(fromVideo
            ? {}
            : { shape: shapeSent, onShape: setShape, quality, onQuality: setQuality, sound, onSound: setSound })}
        />
      )}
      <Problem problem={problem} />

      <div className={css.dock}>
        <PriceButton quote={quote} disabled={busy || !!missing} onClick={submit}>
          {busy
            ? 'Starting…'
            : (missing ?? (mode === 'edit' ? 'Edit video' : mode === 'extend' ? 'Extend video' : 'Generate video'))}
        </PriceButton>
      </div>
      <div className={css.stack} style={{ gap: 8, marginTop: -8 }}>
        <QuietButton
          className={css.wide}
          disabled={!onNextShot}
          onClick={() => {
            onNextShot?.();
            setPrompt('');
          }}
        >
          Next shot
        </QuietButton>
        {mode !== 'edit' && (
          <QuietButton className={css.wide} aria-expanded={settingsOpen} onClick={() => setSettingsOpen(!settingsOpen)}>
            {summary} <span className={css.link}>{settingsOpen ? 'Done' : 'Change'}</span>
          </QuietButton>
        )}
      </div>
    </section>
  );
}

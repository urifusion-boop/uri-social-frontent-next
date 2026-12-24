'use client';

import { useState } from 'react';
import { BORDER, DARK, GREY, PRIMARY } from '@/src/components/app/workspace/VideoStoryboardGenerator';
import LogoToggle from '@/src/components/app/workspace/LogoToggle';
import type { BrandLogo } from '@/src/components/app/workspace/useBrandLogo';
import {
  studioProblem,
  VideoStudioService,
  type AdSubject,
  type AdvertPlan,
  type StudioClip,
  type StudioOptions,
  type StudioQuality,
  type StudioShape,
  type StudioUpload,
} from '@/src/api/VideoStudioService';
import { LengthField, QualityField, ShapeField } from './ClipSettings';
import SavedAssets, { type SavedAssetsState } from './SavedAssets';
import { card, Choices, Field, input, PriceButton, Problem, QuietButton, TINT } from './ui';
import Uploads, { RightsCheck } from './Uploads';
import { countWords, useMakeClip, useQuote, wordsThatFit } from './useStudio';
import VoiceNote from './VoiceNote';

const SUBJECTS: { value: AdSubject; label: string }[] = [
  { value: 'product', label: 'Product' },
  { value: 'service', label: 'Service' },
  { value: 'idea', label: 'Idea' },
];

export default function Advert({
  options,
  saved,
  logo,
  onMade,
}: {
  options: StudioOptions;
  saved: SavedAssetsState;
  logo: BrandLogo | null;
  onMade: (clip: StudioClip) => void;
}) {
  const [subject, setSubject] = useState<AdSubject>('product');
  const [brief, setBrief] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [style, setStyle] = useState('showcase');
  const [photos, setPhotos] = useState<StudioUpload[]>([]);
  const [presenter, setPresenter] = useState<string[]>([]);
  const [location, setLocation] = useState<string[]>([]);
  const [seconds, setSeconds] = useState(10);
  const [shape, setShape] = useState<StudioShape>('9:16');
  const [quality, setQuality] = useState<StudioQuality>('720p');
  const [useLogo, setUseLogo] = useState(true);
  const [rights, setRights] = useState(false);
  const [plan, setPlan] = useState<AdvertPlan | null>(null);
  const [planning, setPlanning] = useState(false);
  const { make, busy, problem, setProblem } = useMakeClip(onMade);
  const quote = useQuote(photos.length || presenter.length || location.length ? 'reference' : 'text', seconds);
  const assetIds = [...presenter, ...location];

  const write = async () => {
    setPlanning(true);
    setProblem(null);
    try {
      const next = await VideoStudioService.planAdvert({
        brief: brief.trim(),
        subject,
        style,
        seconds,
        business_name: businessName.trim(),
        has_product_photo: photos.length > 0,
        asset_ids: assetIds,
      });
      setPlan(next);
      setSeconds(next.seconds);
    } catch (e) {
      setProblem(studioProblem(e));
    } finally {
      setPlanning(false);
    }
  };

  if (plan) {
    const room = wordsThatFit(seconds, options.words_per_second);
    const words = countWords(plan.spoken_line);
    const missing = !plan.scene.trim()
      ? 'Describe what we see'
      : words > room
        ? `Shorten the words to about ${room}`
        : null;
    return (
      <div style={card}>
        <h3 style={{ fontSize: 16, color: DARK, margin: '0 0 4px' }}>Review your advert</h3>
        <p style={{ fontSize: 12.5, color: GREY, margin: '0 0 16px' }}>
          Change anything you like. Nothing is charged until you make it.
        </p>
        <Field label="What we see">
          <textarea
            aria-label="What we see"
            rows={5}
            maxLength={3000}
            value={plan.scene}
            onChange={(e) => setPlan({ ...plan, scene: e.target.value })}
            style={{ ...input, resize: 'vertical' }}
          />
        </Field>
        <Field label="Exact words spoken" hint={`${words}/${room} words`}>
          <textarea
            aria-label="Exact words spoken"
            rows={3}
            maxLength={600}
            value={plan.spoken_line}
            onChange={(e) => setPlan({ ...plan, spoken_line: e.target.value })}
            style={{ ...input, resize: 'vertical' }}
          />
        </Field>
        <Field label="Who says it">
          <Choices
            label="Who says it"
            value={plan.on_camera ? 'presenter' : 'narrator'}
            onChange={(v) => setPlan({ ...plan, on_camera: v === 'presenter' })}
            options={[
              { value: 'presenter', label: 'Presenter on camera' },
              { value: 'narrator', label: 'Narrator' },
            ]}
          />
        </Field>
        <LengthField value={seconds} onChange={setSeconds} max={options.max_seconds} />
        <Problem problem={problem} />
        <PriceButton
          quote={quote}
          disabled={busy || planning || !!missing}
          onClick={async () => {
            const made = await make({
              mode: photos.length || assetIds.length ? 'reference' : 'text',
              kind: 'advert',
              title: plan.title,
              prompt: plan.scene.trim(),
              seconds,
              shape,
              quality,
              sound: 'on',
              references: photos.map((p) => ({ url: p.url, role: 'product' as const })),
              asset_ids: assetIds,
              spoken_line: plan.spoken_line.trim(),
              on_camera: plan.on_camera,
              use_logo: useLogo && !!logo,
            });
            if (made) setPlan(null);
          }}
        >
          {busy ? 'Starting…' : (missing ?? 'Make this advert')}
        </PriceButton>
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <QuietButton onClick={() => setPlan(null)} disabled={busy}>
            Back
          </QuietButton>
          <QuietButton onClick={write} disabled={busy || planning}>
            {planning ? 'Writing…' : 'Write another'}
          </QuietButton>
        </div>
      </div>
    );
  }

  const missing =
    brief.trim().length < 3
      ? 'Tell us about it first'
      : photos.length && !rights
        ? 'Confirm you can use your photo'
        : null;
  return (
    <div style={card}>
      <Field label="What are you promoting?">
        <Choices label="What are you promoting" value={subject} onChange={setSubject} options={SUBJECTS} />
      </Field>
      <textarea
        aria-label="Tell us about it"
        placeholder="e.g. Sell our zobo drink for ₦1,500. Use a cheerful Lagos presenter. Ask viewers to send a DM."
        rows={4}
        maxLength={2000}
        value={brief}
        onChange={(e) => setBrief(e.target.value)}
        style={{ ...input, resize: 'vertical', fontSize: 15 }}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end', margin: '8px 0 16px' }}>
        <VoiceNote onProblem={setProblem} onText={(t) => setBrief((b) => (b.trim() ? `${b.trim()} ${t}` : t))} />
      </div>
      <Field label="Style">
        <div
          role="group"
          aria-label="Style"
          style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 8 }}
        >
          {options.ad_styles.map((s) => {
            const on = s.key === style;
            return (
              <button
                key={s.key}
                type="button"
                aria-pressed={on}
                onClick={() => setStyle(s.key)}
                style={{
                  textAlign: 'left',
                  padding: 12,
                  borderRadius: 10,
                  border: `1.5px solid ${on ? PRIMARY : BORDER}`,
                  background: on ? TINT : '#fff',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: on ? PRIMARY : DARK }}>
                  {s.name}
                </span>
                <span style={{ display: 'block', fontSize: 12, color: GREY, marginTop: 3 }}>{s.hint}</span>
              </button>
            );
          })}
        </div>
      </Field>
      <Field label="Product photos" hint="optional, up to 3">
        <Uploads kind="image" label="Add photos" files={photos} max={3} onChange={setPhotos} onProblem={setProblem} />
      </Field>
      <Field label="Presenter" hint="optional, or we choose one for you">
        <SavedAssets
          kind="character"
          max={1}
          saved={saved}
          picked={presenter}
          onChange={setPresenter}
          drawCredits={options.draw_credits}
        />
      </Field>
      <Field label="Location" hint="optional">
        <SavedAssets
          kind="location"
          max={1}
          saved={saved}
          picked={location}
          onChange={setLocation}
          drawCredits={options.draw_credits}
        />
      </Field>
      <Field label="Business name" hint="optional">
        <input
          aria-label="Business name"
          maxLength={80}
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          style={input}
        />
      </Field>
      <LengthField value={seconds} onChange={setSeconds} max={options.max_seconds} />
      <ShapeField value={shape} onChange={setShape} options={options} />
      <QualityField value={quality} onChange={setQuality} options={options} />
      <LogoToggle logo={logo} on={useLogo} onChange={setUseLogo} />
      {photos.length > 0 && <RightsCheck checked={rights} onChange={setRights} />}
      <Problem problem={problem} />
      <PriceButton disabled={planning || !!missing} onClick={write}>
        {planning ? 'Writing your advert…' : (missing ?? 'Review advert')}
      </PriceButton>
    </div>
  );
}

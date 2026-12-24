'use client';

import { ArrowLeft, ArrowRight, Check, Package } from 'lucide-react';
import { useState, type ReactNode } from 'react';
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
import ClipSettings from './ClipSettings';
import SavedAssets, { type SavedAssetsState } from './SavedAssets';
import css from './studio.module.css';
import { Choices, cx, PriceButton, Problem, QuietButton } from './ui';
import Uploads, { RightsCheck } from './Uploads';
import { countWords, useMakeClip, useQuote, wordsThatFit } from './useStudio';
import VoiceNote from './VoiceNote';

const SUBJECTS: { value: AdSubject; label: string }[] = [
  { value: 'product', label: 'Product' },
  { value: 'service', label: 'Service' },
  { value: 'idea', label: 'Idea' },
];
// Styles with a picture in public/studio-styles. Any other style gets the plain branded card.
const PICTURES = new Set(['showcase', 'demonstration', 'problem_solution', 'testimonial', 'vlog']);

function Step({
  number,
  name,
  title,
  intro,
  back,
  onBack,
  children,
}: {
  number: number;
  name: string;
  title: string;
  intro: string;
  back: string;
  onBack: () => void;
  children: ReactNode;
}) {
  return (
    <div className={css.stack}>
      <div>
        <QuietButton onClick={onBack}>
          <ArrowLeft size={16} aria-hidden /> {back}
        </QuietButton>
      </div>
      <section aria-label={title} className={cx(css.step, css.stack)}>
        <div>
          <p className={css.eyebrow}>
            Step {number} of 4 · {name}
          </p>
          <h3 className={css.title}>{title}</h3>
          <p className={css.muted} style={{ marginTop: 6 }}>
            {intro}
          </p>
        </div>
        {children}
      </section>
    </div>
  );
}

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
  const [step, setStep] = useState<'style' | 'product' | 'presenter' | 'script'>('style');
  const [subject, setSubject] = useState<AdSubject>('product');
  const [brief, setBrief] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [style, setStyle] = useState<string | null>(null);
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
  const assetIds = [...presenter, ...location];
  const mode = photos.length || assetIds.length ? 'reference' : 'text';
  const quote = useQuote(mode, seconds);

  const go = (next: typeof step) => {
    setProblem(null);
    setStep(next);
  };

  const write = async () => {
    setPlanning(true);
    setProblem(null);
    try {
      const next = await VideoStudioService.planAdvert({
        brief: brief.trim(),
        subject,
        style: style ?? options.ad_styles[0].key,
        seconds,
        business_name: businessName.trim(),
        has_product_photo: photos.length > 0,
        asset_ids: assetIds,
      });
      setPlan(next);
      setSeconds(next.seconds);
      setStep('script');
    } catch (e) {
      setProblem(studioProblem(e));
    } finally {
      setPlanning(false);
    }
  };

  if (step === 'style') {
    return (
      <div className={css.stack}>
        <div>
          <h3 className={css.title}>Create a video advert</h3>
          <p className={css.muted} style={{ marginTop: 6 }}>
            Choose a style for your product or service.
          </p>
        </div>
        <div role="group" aria-label="Style" className={css.styles}>
          {options.ad_styles.map((s) => {
            const on = s.key === style;
            return (
              <button
                key={s.key}
                type="button"
                aria-pressed={on}
                aria-label={`Choose ${s.name}`}
                className={css.style}
                onClick={() => {
                  setStyle(s.key);
                  go('product');
                }}
              >
                {PICTURES.has(s.key) ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/studio-styles/${s.key}.webp`} alt="" loading="lazy" />
                ) : (
                  <Package className={css.styleIcon} size={72} strokeWidth={1.2} aria-hidden />
                )}
                {on && (
                  <span className={css.selected}>
                    <Check size={14} aria-hidden /> Selected
                  </span>
                )}
                <span className={css.shade}>
                  <strong>{s.name}</strong>
                  {s.hint}
                  <span className={css.choose}>
                    Choose style <ArrowRight size={14} aria-hidden />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (step === 'product') {
    const missing =
      brief.trim().length < 3
        ? 'Tell us about it first'
        : photos.length && !rights
          ? 'Confirm you can use your photo'
          : null;
    return (
      <Step
        number={2}
        name="Product or service"
        title="What are you promoting?"
        intro="Tell us about it and add any photos."
        back="Back to styles"
        onBack={() => go('style')}
      >
        <Choices label="What are you promoting" value={subject} onChange={setSubject} options={SUBJECTS} />
        <div className={cx(css.sheet, css.stack)}>
          <div>
            <textarea
              className={css.field}
              aria-label="Tell us about it"
              placeholder="e.g. Sell our zobo drink for ₦1,500. Use a cheerful Lagos presenter. Ask viewers to send a DM."
              rows={4}
              maxLength={2000}
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
            />
            <div className={css.chips}>
              <VoiceNote onProblem={setProblem} onText={(t) => setBrief((b) => (b.trim() ? `${b.trim()} ${t}` : t))} />
            </div>
          </div>
          <Uploads
            kind="image"
            label="Add product photos"
            hint="Optional, up to 3"
            files={photos}
            max={3}
            onChange={setPhotos}
            onProblem={setProblem}
          />
          {photos.length > 0 && <RightsCheck checked={rights} onChange={setRights} />}
          <label className={css.label}>
            Business name (optional)
            <input
              className={css.field}
              style={{ marginTop: 5 }}
              maxLength={80}
              placeholder="Your brand name"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
            />
          </label>
        </div>
        <Problem problem={problem} />
        <div>
          <PriceButton className={css.next} disabled={!!missing} onClick={() => go('presenter')}>
            {missing ?? 'Continue to presenter'}
          </PriceButton>
        </div>
      </Step>
    );
  }

  if (step === 'presenter' || !plan) {
    return (
      <Step
        number={3}
        name="Presenter and place"
        title="Who presents it, and where?"
        intro="Both are optional. Leave them empty and we choose for you."
        back="Back to product"
        onBack={() => go('product')}
      >
        <div className={css.sheet}>
          <h4 style={{ margin: '0 0 10px' }}>Presenter</h4>
          <SavedAssets
            kind="character"
            max={1}
            saved={saved}
            picked={presenter}
            onChange={setPresenter}
            drawCredits={options.draw_credits}
          />
        </div>
        <div className={css.sheet}>
          <h4 style={{ margin: '0 0 10px' }}>Location</h4>
          <SavedAssets
            kind="location"
            max={1}
            saved={saved}
            picked={location}
            onChange={setLocation}
            drawCredits={options.draw_credits}
          />
        </div>
        <Problem problem={problem} />
        <div>
          <PriceButton className={css.next} disabled={planning} onClick={write}>
            {planning ? 'Writing your advert…' : 'Write my script'}
          </PriceButton>
          <p className={css.muted} style={{ marginTop: 10 }}>
            Writing the script is free. You see the price before you make the video.
          </p>
        </div>
      </Step>
    );
  }

  const room = wordsThatFit(seconds, options.words_per_second);
  const words = countWords(plan.spoken_line);
  const missing = !plan.scene.trim()
    ? 'Describe what we see'
    : words > room
      ? `Shorten the words to about ${room}`
      : null;
  return (
    <Step
      number={4}
      name="Words and video"
      title="Review your advert"
      intro="Change anything you like. Nothing is charged until you make it."
      back="Back to presenter"
      onBack={() => go('presenter')}
    >
      <div className={cx(css.sheet, css.stack)}>
        <label className={css.label}>
          What we see
          <textarea
            className={css.field}
            style={{ marginTop: 5 }}
            rows={5}
            maxLength={3000}
            value={plan.scene}
            onChange={(e) => setPlan({ ...plan, scene: e.target.value })}
          />
        </label>
        <div>
          <label className={css.label}>
            Exact words spoken
            <textarea
              className={css.field}
              style={{ marginTop: 5 }}
              rows={3}
              maxLength={600}
              value={plan.spoken_line}
              onChange={(e) => setPlan({ ...plan, spoken_line: e.target.value })}
            />
          </label>
          <p className={css.muted}>
            {words}/{room} words
          </p>
        </div>
        <Choices
          label="Who says it"
          value={plan.on_camera ? 'presenter' : 'narrator'}
          onChange={(v) => setPlan({ ...plan, on_camera: v === 'presenter' })}
          options={[
            { value: 'presenter', label: 'Presenter on camera' },
            { value: 'narrator', label: 'Narrator' },
          ]}
        />
        <ClipSettings
          options={options}
          maxSeconds={options.max_seconds}
          seconds={seconds}
          onSeconds={setSeconds}
          shape={shape}
          onShape={setShape}
          quality={quality}
          onQuality={setQuality}
        />
        <LogoToggle logo={logo} on={useLogo} onChange={setUseLogo} />
      </div>
      <Problem problem={problem} />
      <PriceButton
        quote={quote}
        disabled={busy || planning || !!missing}
        onClick={async () => {
          await make({
            mode,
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
        }}
      >
        {busy ? 'Starting…' : (missing ?? 'Make this advert')}
      </PriceButton>
      <div>
        <QuietButton onClick={write} disabled={busy || planning}>
          {planning ? 'Writing…' : 'Write another script'}
        </QuietButton>
      </div>
    </Step>
  );
}

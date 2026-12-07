/**
 * The Creative step's TikTok pickers. TikTok has no single-image ad: it runs a video, or 2+ photos
 * as a carousel. So "Use a past draft" ticks several photos (or one saved video), and "Use a post
 * you've already published" takes a post's own video or photos. Both hand back an ordinary 'upload'
 * choice, which Finalize already knows how to send.
 */
'use client';
import { useEffect, useState } from 'react';
import { CampaignService, DraftSummary, PublishedPostCreative } from '@/src/api/CampaignService';
import { ContentDraft, SocialMediaAgentService, VideoDraft } from '@/src/api/SocialMediaAgentService';
import { tiktokAdCreative } from '@/src/components/app/social-media/ContentLibrary/ContentLibraryPage';
import type { WizardCreativeChoice } from './WizardCreativeStep';

const PINK = '#C2185B';
const MUTED = '#7a7270';
const TIKTOK_MAX_PHOTOS = 35;
const CLEARED: WizardCreativeChoice = { creative_source: 'generate' };

/** The photos of the current choice, in slide order ([] for a video or anything else). */
export function chosenPhotos(value: WizardCreativeChoice | null): string[] {
  if (value?.creative_source !== 'upload' || value.is_video) return [];
  return [value.reference_image_url, ...(value.carouselExtraUrls ?? [])];
}

/** `value` with `url` added as the next slide. Whatever was already chosen stays. */
export function addPhoto(
  value: WizardCreativeChoice | null,
  url: string,
  from: 'draft' | 'liked'
): WizardCreativeChoice {
  const photos = chosenPhotos(value);
  if (value?.creative_source === 'upload' && photos.length) {
    if (photos.includes(url) || photos.length >= TIKTOK_MAX_PHOTOS) return value;
    return { ...value, carouselExtraUrls: [...photos.slice(1), url] };
  }
  return { creative_source: 'upload', reference_image_url: url, is_video: false, previewUrl: url, picked_from: from };
}

function withoutPhoto(value: WizardCreativeChoice | null, url: string): WizardCreativeChoice {
  const left = chosenPhotos(value).filter((u) => u !== url);
  if (value?.creative_source !== 'upload' || !left.length) return CLEARED;
  return { ...value, reference_image_url: left[0], previewUrl: left[0], carouselExtraUrls: left.slice(1) };
}

const tile = (selected: boolean): React.CSSProperties => ({
  position: 'relative',
  padding: 0,
  border: selected ? `2px solid ${PINK}` : '1px solid #ece8e6',
  borderRadius: 8,
  overflow: 'hidden',
  cursor: 'pointer',
  aspectRatio: '1',
  background: '#f6f5f3',
});
const media: React.CSSProperties = { width: '100%', height: '100%', objectFit: 'cover', display: 'block' };
const grid: React.CSSProperties = { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 };
const note: React.CSSProperties = { fontSize: 12, color: MUTED, margin: 0 };

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span
      style={{
        position: 'absolute',
        left: 4,
        bottom: 4,
        background: 'rgba(26,10,18,.75)',
        color: '#fff',
        fontSize: 10,
        fontWeight: 700,
        borderRadius: 6,
        padding: '1px 5px',
      }}
    >
      {children}
    </span>
  );
}

export function TikTokDraftPicker({
  value,
  onChange,
}: {
  value: WizardCreativeChoice | null;
  onChange: (next: WizardCreativeChoice) => void;
}) {
  const [photos, setPhotos] = useState<DraftSummary[] | null>(null);
  const [videos, setVideos] = useState<VideoDraft[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([CampaignService.listDrafts(24), SocialMediaAgentService.listVideoDrafts()]).then(([p, v]) => {
      if (!alive) return;
      setPhotos(p.status === 'fulfilled' ? p.value.drafts : []);
      setVideos(v.status === 'fulfilled' ? (v.value.responseData ?? []).filter((d) => d.video_url) : []);
      setFailed(p.status === 'rejected' && v.status === 'rejected');
    });
    return () => {
      alive = false;
    };
  }, []);

  if (photos === null) return <p style={note}>Loading drafts…</p>;
  if (failed) return <p style={note}>Couldn&rsquo;t load your drafts. Try again.</p>;
  if (!photos.length && !videos.length) return <p style={note}>No drafts yet — try another option.</p>;

  const chosen = chosenPhotos(value);
  const chosenVideo = value?.creative_source === 'upload' && value.is_video ? value.reference_image_url : '';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {photos.length > 0 && (
        <>
          <p style={note}>Photos — tick 2 or more, in the order they should show.</p>
          {chosen.length === 1 && (
            <p style={{ ...note, color: '#a15c00', fontWeight: 600 }}>
              Add at least one more photo — TikTok runs photos as a carousel of 2 or more.
            </p>
          )}
          <div style={grid}>
            {photos.map((d) => {
              const slide = chosen.indexOf(d.image_url);
              return (
                <button
                  key={d.draft_id}
                  type="button"
                  aria-pressed={slide >= 0}
                  aria-label={`${slide >= 0 ? 'Remove' : 'Add'} photo draft from ${d.created_at}`}
                  onClick={() =>
                    onChange(slide >= 0 ? withoutPhoto(value, d.image_url) : addPhoto(value, d.image_url, 'draft'))
                  }
                  style={tile(slide >= 0)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={d.image_url} alt="" style={media} />
                  {slide >= 0 && <Badge>{slide + 1}</Badge>}
                </button>
              );
            })}
          </div>
        </>
      )}
      {videos.length > 0 && (
        <>
          <p style={note}>Videos — pick one.</p>
          <div style={grid}>
            {videos.map((d) => {
              const selected = chosenVideo === d.video_url;
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`Use video draft${d.content ? `: ${d.content.slice(0, 60)}` : ''}`}
                  onClick={() =>
                    onChange(
                      selected
                        ? CLEARED
                        : {
                            creative_source: 'upload',
                            reference_image_url: d.video_url,
                            is_video: true,
                            previewUrl: d.video_url,
                            picked_from: 'draft',
                          }
                    )
                  }
                  style={tile(selected)}
                >
                  <video src={d.video_url} muted playsInline preload="metadata" style={media} />
                  <Badge>{selected ? '✓ Video' : 'Video'}</Badge>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export function TikTokPublishedPicker({
  value,
  onChange,
}: {
  value: WizardCreativeChoice | null;
  onChange: (next: WizardCreativeChoice) => void;
}) {
  const [posts, setPosts] = useState<PublishedPostCreative[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([SocialMediaAgentService.getContentCalendar(), SocialMediaAgentService.listVideoDrafts()])
      .then(([calendar, videos]) => {
        if (!alive) return;
        // The same merge the Content Library does: saved videos aren't in the calendar.
        const byId = new Map<string, ContentDraft>();
        for (const d of calendar.responseData?.drafts ?? []) {
          const id = d.id ?? d.draft_id;
          if (id) byId.set(id, d);
        }
        for (const v of videos.responseData ?? []) {
          if (byId.has(v.id)) continue;
          byId.set(v.id, {
            id: v.id,
            draft_id: v.id,
            platform: ((v.platforms ?? [])[0] ?? '').replace(/_reels$/, ''),
            content: v.content,
            video_url: v.video_url,
            status: v.status as ContentDraft['status'],
            created_at: v.created_at,
          } as ContentDraft);
        }
        setPosts(
          Array.from(byId.values())
            .map(tiktokAdCreative)
            .filter((p): p is PublishedPostCreative => p !== null)
        );
      })
      .catch(() => {
        if (!alive) return;
        setPosts([]);
        setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  if (posts === null) return <p style={note}>Loading your posts…</p>;
  if (failed) return <p style={note}>Couldn&rsquo;t load your posts. Try again.</p>;
  if (!posts.length)
    return <p style={note}>No published TikTok posts with a video or 2+ photos yet — try another option.</p>;

  const current = value?.creative_source === 'upload' ? value.reference_image_url : '';

  return (
    <div style={grid}>
      {posts.map((p) => {
        const first = p.video_url ?? p.photo_urls?.[0] ?? '';
        const selected = current === first;
        return (
          <button
            key={p.draft_id}
            type="button"
            aria-pressed={selected}
            aria-label={p.caption ? `Use post: ${p.caption.slice(0, 60)}` : 'Use this post'}
            title={p.caption}
            onClick={() =>
              onChange({
                creative_source: 'upload',
                reference_image_url: first,
                is_video: Boolean(p.video_url),
                previewUrl: first,
                ...(p.video_url ? {} : { carouselExtraUrls: (p.photo_urls ?? []).slice(1) }),
                picked_from: 'published',
              })
            }
            style={tile(selected)}
          >
            {p.video_url ? (
              <video src={first} muted playsInline preload="metadata" style={media} />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={first} alt="" style={media} />
            )}
            <Badge>{p.video_url ? 'Video' : `${p.photo_urls?.length} photos`}</Badge>
          </button>
        );
      })}
    </div>
  );
}

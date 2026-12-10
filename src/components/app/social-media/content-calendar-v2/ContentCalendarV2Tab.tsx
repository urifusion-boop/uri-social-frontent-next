'use client';

/**
 * Content Calendar — 30-day content intelligence engine (the "Calendar V2"
 * rewrite, now the tab shown as plain "Calendar"; the former engine's tab is
 * hidden in WorkspaceDashboard.tsx's `tabs` array but its route/component
 * are untouched). Built against the "Living Content Calendar & Creative
 * Intelligence Engine" PRD, scoped to its §48 MVP list. Still a distinct
 * backend (/content-calendar-v2/*, own Mongo collection) from the former
 * engine's /content-calendar/* — not wired to its state, collection, or
 * component tree in any way — see the implementation plan this was built
 * against for the full isolation rationale.
 */

import {
  AdCopyV2,
  CalendarV2Item,
  CalendarV2VersionEntry,
  ContentCalendarV2Plan,
  SocialMediaAgentService,
} from '@/src/api/SocialMediaAgentService';
import { BrandProfileService } from '@/src/api/BrandProfileService';
import { ToastTypeEnum } from '@/src/models/enum-models/ToastTypeEnum';
import { ToastService } from '@/src/utils/toast.util';
import { EventBus, EVENTS } from '@/src/services/EventBus';
import { useEffect, useState } from 'react';
import SlideCountPicker from '../../atoms/SlideCountPicker';

// ── Constants (deliberately a standalone copy, not shared with v1 — same
// isolation principle as the backend's _cal_v2_scope) ──────────────────────

const PINK = '#CD1B78';
const BORDER = '#E5E7EB';
const GRAY = '#6B7280';

const TYPE_STYLE: Record<string, { bg: string; color: string; label: string }> = {
  educational: { bg: 'rgba(10,102,194,.1)', color: '#0a66c2', label: 'Educational' },
  relatable: { bg: 'rgba(22,163,74,.1)', color: '#15803d', label: 'Relatable' },
  promotional: { bg: 'rgba(194,24,91,.1)', color: '#C2185B', label: 'Promotional' },
  behind_the_scenes: { bg: 'rgba(234,88,12,.1)', color: '#c2410c', label: 'Behind the Scenes' },
  engagement: { bg: 'rgba(109,40,217,.1)', color: '#6d28d9', label: 'Engagement' },
};

const PLATFORMS = [
  { key: 'facebook', label: 'Facebook' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'tiktok', label: 'TikTok' },
];

// Formats the engine can assign that mean "this is a video idea, not a
// ready-to-generate post" — there's no auto-draft path for these (no video
// render pipeline is wired to the calendar). The item still carries a full
// video_idea script; the user builds/edits the actual video in the Video tab.
const VIDEO_FORMATS = new Set(['video', 'product_video', 'ai_video']);
const isVideoFormat = (format: string) => VIDEO_FORMATS.has(format);

function formatPeriodLabel(start: string, end: string): string {
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  return `${s.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${e.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

function isToday(dateStr: string): boolean {
  return new Date().toISOString().slice(0, 10) === dateStr;
}

// ── Small badges ────────────────────────────────────────────────────────────

const TypeBadge = ({ type }: { type: string }) => {
  const s = TYPE_STYLE[type] ?? { bg: '#f5f4f0', color: '#888', label: type };
  return (
    <span
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 20,
        fontSize: 10.5,
        fontWeight: 700,
        background: s.bg,
        color: s.color,
      }}
    >
      {s.label}
    </span>
  );
};

const AdBadge = ({ score }: { score: number }) => (
  <span
    title={`Ad opportunity score: ${score}/100`}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 3,
      padding: '2px 7px',
      borderRadius: 20,
      fontSize: 10.5,
      fontWeight: 700,
      background: 'rgba(5,150,105,.1)',
      color: '#059669',
    }}
  >
    💰 Ad candidate
  </span>
);

// PRD territory label — a short human-readable form of the "A_PROBLEM" style
// key, e.g. "Problem". Falls back to the raw key if it doesn't match the
// expected "X_LABEL" shape.
function territoryLabel(territory: string): string {
  const withoutPrefix = territory.replace(/^[A-Z]_/, '');
  return withoutPrefix
    .split('_')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
}

const VideoBadge = () => (
  <span
    title="Video idea — no draft is auto-generated; build this in the Video tab"
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 3,
      padding: '2px 7px',
      borderRadius: 20,
      fontSize: 10.5,
      fontWeight: 700,
      background: 'rgba(109,40,217,.1)',
      color: '#6d28d9',
    }}
  >
    🎬 Video idea
  </span>
);

// This idea started from a real Listening opportunity card — real customer
// signal measured in this business's own market, not autonomous ideation
// (Listening PRD §18, §15's "why am I seeing this" explainability principle).
const ListeningBadge = () => (
  <span
    title="Grounded in a real Listening opportunity from this business's own market"
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 3,
      padding: '2px 7px',
      borderRadius: 20,
      fontSize: 10.5,
      fontWeight: 700,
      background: 'rgba(16,185,129,.1)',
      color: '#047857',
    }}
  >
    📡 From Listening
  </span>
);

const TerritoryBadge = ({ territory }: { territory: string }) => {
  if (!territory) return null;
  return (
    <span
      title="Content territory (PRD Layer 1)"
      style={{
        display: 'inline-block',
        padding: '2px 8px',
        borderRadius: 20,
        fontSize: 10.5,
        fontWeight: 700,
        background: 'rgba(107,114,128,.12)',
        color: '#374151',
      }}
    >
      {territoryLabel(territory)}
    </span>
  );
};

// A named recurring series (PRD §21) — the backend already groups items
// under a shared series_id/series_name, but until now nothing in the UI
// rendered it, so a real feature (10 of 30 items in one verified live plan
// belonged to a series) was entirely invisible to the person using this.
const SeriesBadge = ({ name }: { name: string }) => (
  <span
    title="Part of a recurring branded series"
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 3,
      padding: '2px 8px',
      borderRadius: 20,
      fontSize: 10.5,
      fontWeight: 700,
      background: 'rgba(124,58,237,.1)',
      color: '#7C3AED',
    }}
  >
    🔁 {name}
  </span>
);

// ── Item card (30-day grid cell) ────────────────────────────────────────────

const ItemCard = ({ item, onClick }: { item: CalendarV2Item; onClick: () => void }) => {
  const today = isToday(item.date);
  const dateObj = new Date(item.date + 'T00:00:00');
  return (
    <div
      onClick={onClick}
      style={{
        border: `1.5px solid ${today ? PINK : 'transparent'}`,
        borderRadius: 12,
        padding: 12,
        cursor: 'pointer',
        background: '#fff',
        boxShadow: today ? '0 2px 10px rgba(205,27,120,.15)' : '0 1px 3px rgba(20,16,14,.06)',
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        minHeight: 112,
        position: 'relative',
        transition: 'box-shadow .15s, transform .15s',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: today ? PINK : GRAY }}>
          {dateObj.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
          {today && ' · TODAY'}
        </span>
        {item.format === 'carousel' && (
          <span style={{ fontSize: 11 }} title={`Carousel (${item.carousel?.slides.length ?? '?'} slides)`}>
            {'🖼️'.repeat(item.carousel?.slides.length || 3)}
          </span>
        )}
        {isVideoFormat(item.format) && (
          <span title="Video idea — build this in the Video tab" style={{ fontSize: 11 }}>
            🎬
          </span>
        )}
      </div>
      <div style={{ fontSize: 12.5, fontWeight: 600, color: '#111827', lineHeight: 1.3 }}>{item.title}</div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 'auto' }}>
        <TypeBadge type={item.content_type} />
        <TerritoryBadge territory={item.territory} />
        {item.source === 'listening' && <ListeningBadge />}
        {item.series_name && <SeriesBadge name={item.series_name} />}
        {item.ad_opportunity?.is_ad_candidate && <AdBadge score={item.ad_opportunity.score} />}
        {!item.diversity_check.passed && (
          <span
            title="Similar to another idea in this plan — still fine to use as-is, or open it for a fresh take"
            style={{
              fontSize: 10,
              fontWeight: 600,
              color: '#4338CA',
              background: '#EEF2FF',
              border: '1px solid #E0E7FF',
              borderRadius: 999,
              padding: '1px 6px',
            }}
          >
            ↻ Similar
          </span>
        )}
        {item.status === 'approved' && <span style={{ fontSize: 10.5, color: '#059669' }}>✓ approved</span>}
      </div>
    </div>
  );
};

// ── Ad opportunity panel ────────────────────────────────────────────────────

const AdOpportunityPanel = ({
  score,
  angle,
  reason,
  adCopy,
}: {
  score: number;
  angle: string | null;
  reason: string;
  adCopy: AdCopyV2 | null;
}) => {
  if (!adCopy) return null;
  return (
    <div style={{ background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 10, padding: 14, marginTop: 14 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: '#059669', marginBottom: 4 }}>
        💰 Ad opportunity — scored {score}/100{angle && ` · ${territoryLabel(angle)} angle`}
      </div>
      {reason && <div style={{ fontSize: 11, color: '#15803d', marginBottom: 8 }}>{reason}</div>}
      <div style={{ fontSize: 12.5, color: '#111827', marginBottom: 4 }}>
        <strong>Headline:</strong> {adCopy.headline}
      </div>
      <div style={{ fontSize: 12.5, color: '#374151', marginBottom: 4 }}>{adCopy.primary_text}</div>
      <div style={{ fontSize: 11.5, color: GRAY, marginBottom: 4 }}>
        <em>Short: {adCopy.short_copy}</em>
      </div>
      <div style={{ fontSize: 12, color: PINK, fontWeight: 600, marginBottom: 4 }}>CTA: {adCopy.cta}</div>
      {adCopy.image_prompt && (
        <div style={{ fontSize: 11, color: GRAY, fontStyle: 'italic' }}>Ad visual: {adCopy.image_prompt}</div>
      )}
    </div>
  );
};

// ── Version history ─────────────────────────────────────────────────────────

const VersionHistoryList = ({ versions }: { versions: CalendarV2VersionEntry[] }) => {
  if (!versions.length) return <div style={{ fontSize: 12, color: GRAY }}>No previous versions yet.</div>;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {versions
        .slice()
        .reverse()
        .map((v, i) => (
          <div key={i} style={{ border: `1px solid ${BORDER}`, borderRadius: 8, padding: 10 }}>
            <div style={{ fontSize: 10.5, color: GRAY, marginBottom: 4 }}>
              {new Date(v.edited_at).toLocaleString()} {v.reason && `— ${v.reason}`}
            </div>
            <div style={{ fontSize: 12, fontWeight: 600, color: '#111827' }}>{String(v.snapshot?.title ?? '')}</div>
          </div>
        ))}
    </div>
  );
};

// ── Item detail modal ───────────────────────────────────────────────────────

const ItemDetailModal = ({
  item,
  planId,
  plan,
  selectedPlatforms,
  onClose,
  onPlanUpdated,
  onGenerated,
  onRegeneratePlan,
  regeneratingPlan,
}: {
  item: CalendarV2Item;
  planId: string;
  plan: ContentCalendarV2Plan;
  /** The platform pills currently checked above the grid — distinct from
   * plan.platforms, which is whatever the plan was last generated/
   * regenerated for. The two can drift (toggle a pill without hitting
   * "Regenerate"), and Create Draft always drafts for plan.platforms. */
  selectedPlatforms: string[];
  onClose: () => void;
  onPlanUpdated: (p: ContentCalendarV2Plan) => void;
  onGenerated: () => void;
  /** Kicks off the same background 30-day-plan regeneration the main tab's
   * own "↻ Regenerate 30-day plan" button runs — given to this modal so a
   * platform mismatch can be fixed right where it's flagged, instead of
   * just being told to go find that button elsewhere on the page. */
  onRegeneratePlan: () => void;
  regeneratingPlan: boolean;
}) => {
  const [regenerating, setRegenerating] = useState(false);
  const [approving, setApproving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [includeImages, setIncludeImages] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  // What "↻ New idea" actually touches — default 'full' matches the old,
  // only-ever-existed behavior exactly; the others are PRD-specified
  // regeneration levels (hook only / copy only / creative only / convert
  // format) that previously had no way to trigger at all.
  const [regenScope, setRegenScope] = useState<'full' | 'hook' | 'copy' | 'creative' | 'format'>('full');
  const [regenNewFormat, setRegenNewFormat] = useState<string>(item.format === 'carousel' ? 'image' : 'carousel');

  // Same cost math create_draft_from_item_v2 actually charges — a V2-only
  // rule, deliberately diverging from v1 (which charges 1 credit per
  // PLATFORM draft for a carousel): here it's 1 credit per SLIDE, flat
  // across every platform selected.
  // Carousels default to the plan's slide count, but the user can pick their
  // own before drafting — the backend charges for what's picked. Clamped to
  // 2-3: the business rule is "carousels never exceed 3 slides" (the plan's
  // own cap too), and the backend now enforces this at creation regardless
  // of what's sent, so offering up to 10 here just invited a 402-style
  // mismatch between what looked selectable and what would actually ship.
  const plannedSlides = Math.max(item.carousel?.slides.length || 3, 1);
  const [numSlides, setNumSlides] = useState(Math.min(3, Math.max(2, plannedSlides)));
  const draftCreditCost = item.format === 'carousel' ? numSlides : 1;

  // Same comparison the PLATFORMS banner above the grid already uses — kept
  // in sync deliberately, since this is the same drift it's warning about.
  // Create Draft always drafts for plan.platforms (the plan was written for
  // those), so if the checked pills have moved on without a regenerate, the
  // draft silently comes out for the wrong platform with no indication at
  // the moment of creating. Block it here instead, matching what the
  // banner already tells the user to do.
  const platformsMismatch =
    JSON.stringify([...selectedPlatforms].sort()) !== JSON.stringify([...plan.platforms].sort());

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const res = await SocialMediaAgentService.regenerateCalendarItemV2(
        planId,
        item.day_index,
        'manual regenerate',
        regenScope,
        regenScope === 'format' ? regenNewFormat : undefined
      );
      if (res.status && res.responseData) {
        onPlanUpdated(res.responseData);
        onClose();
        ToastService.showToast('Item regenerated — prior version saved', ToastTypeEnum.Success);
      } else {
        ToastService.showToast(res.responseMessage || 'Regeneration failed', ToastTypeEnum.Error);
      }
    } catch {
      ToastService.showToast('Regeneration failed', ToastTypeEnum.Error);
    } finally {
      setRegenerating(false);
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    try {
      const res = await SocialMediaAgentService.approveCalendarItemV2(planId, item.day_index);
      if (res.status && res.responseData) {
        onPlanUpdated(res.responseData);
        ToastService.showToast('Approved', ToastTypeEnum.Success);
      }
    } catch {
      ToastService.showToast('Approve failed', ToastTypeEnum.Error);
    } finally {
      setApproving(false);
    }
  };

  const handleCreateDraft = async () => {
    if (platformsMismatch) {
      ToastService.showToast(
        `This plan was written for ${plan.platforms.join(', ')}, not ${selectedPlatforms.join(', ') || 'your current selection'}. Regenerate the 30-day plan first.`,
        ToastTypeEnum.Error
      );
      return;
    }
    setCreating(true);
    try {
      const res = await SocialMediaAgentService.createDraftFromCalendarItemV2(
        planId,
        item.day_index,
        plan.platforms,
        includeImages,
        item.format === 'carousel' ? numSlides : undefined
      );
      if (res.status) {
        ToastService.showToast('Draft created — switching to Drafts', ToastTypeEnum.Success);
        // The header credit badge (WorkspaceCreditBadge) reads from AuthProvider's
        // userDetails, which only updates on this event — without it the balance
        // stays stale until something else happens to trigger a refresh (e.g. a
        // full page reload). Same pattern every other credit-consuming flow in
        // the app already uses (ContentGeneratorForm, DraftCard, VideoProductionForm).
        EventBus.emit(EVENTS.CREDIT_CONSUMED, {
          amount: draftCreditCost,
          operation: 'calendar_v2_create_draft',
        });
        onClose();
        onGenerated();
      } else {
        ToastService.showToast(res.responseMessage || 'Failed to create draft', ToastTypeEnum.Error);
      }
    } catch {
      ToastService.showToast('Failed to create draft', ToastTypeEnum.Error);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,.45)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: '#fff',
          borderRadius: 16,
          maxWidth: 620,
          width: '100%',
          maxHeight: '88vh',
          overflowY: 'auto',
          padding: 26,
          boxShadow: '0 20px 60px rgba(0,0,0,.25)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
          <div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              <TypeBadge type={item.content_type} />
              <TerritoryBadge territory={item.territory} />
              {item.source === 'listening' && <ListeningBadge />}
              {item.series_name && <SeriesBadge name={item.series_name} />}
              {isVideoFormat(item.format) && <VideoBadge />}
            </div>
            <h3 style={{ fontSize: 18, fontWeight: 800, color: '#111827', margin: '10px 0 2px' }}>{item.title}</h3>
            <div style={{ fontSize: 12, color: GRAY }}>
              {new Date(item.date + 'T00:00:00').toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{
              background: '#F3F4F6',
              border: 'none',
              borderRadius: '50%',
              width: 30,
              height: 30,
              flexShrink: 0,
              fontSize: 17,
              lineHeight: 1,
              cursor: 'pointer',
              color: '#6B7280',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ×
          </button>
        </div>

        {!item.diversity_check.passed && (
          <div
            style={{
              fontSize: 11.5,
              color: '#3730A3',
              background: '#EEF2FF',
              border: '1px solid #E0E7FF',
              borderRadius: 8,
              padding: '8px 10px',
              marginBottom: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <span>
              ↻ This idea is similar to another one in your plan — it's still fine to use as-is.
              {item.last_regenerated_reason === 'diversity_auto'
                ? ' Already got one automatic refresh and is still similar after that.'
                : ' Want a different angle?'}
            </span>
            <button
              onClick={handleRegenerate}
              disabled={regenerating}
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: '#4338CA',
                background: '#fff',
                border: '1px solid #C7D2FE',
                borderRadius: 6,
                padding: '4px 10px',
                cursor: regenerating ? 'default' : 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              {regenerating ? 'Refreshing…' : '✨ Refresh this idea'}
            </button>
          </div>
        )}
        {item.last_regenerated_reason === 'diversity_auto' && item.diversity_check.passed && (
          <div style={{ fontSize: 11, color: '#059669', marginBottom: 10 }}>
            ↻ Automatically regenerated after a creative-diversity review
          </div>
        )}
        {item.creative_quality_review_note && (
          <div
            style={{
              fontSize: 11,
              color: '#374151',
              background: '#F9FAFB',
              border: `1px solid ${BORDER}`,
              borderRadius: 8,
              padding: '6px 10px',
              marginBottom: 10,
            }}
          >
            📝 Creative quality review: {item.creative_quality_review_note}
          </div>
        )}

        {(item.creative_concept_name || item.subject || item.creative_angle || item.creative_device?.label) && (
          <div
            style={{
              background: '#FDF4F9',
              border: `1px solid ${BORDER}`,
              borderRadius: 10,
              padding: 12,
              marginBottom: 12,
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: GRAY, marginBottom: 6 }}>CREATIVE CONCEPT</div>
            {item.creative_concept_name && (
              <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginBottom: 4 }}>
                {item.creative_concept_name}
              </div>
            )}
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11.5, color: '#374151' }}>
              {item.subject && (
                <span>
                  <strong>Subject:</strong> {item.subject}
                </span>
              )}
              {item.creative_angle && (
                <span>
                  <strong>Angle:</strong> {territoryLabel(item.creative_angle)}
                </span>
              )}
              {item.creative_device?.label && (
                <span>
                  <strong>Device:</strong> {territoryLabel(item.creative_device.label)} ({item.creative_device.category}
                  )
                </span>
              )}
            </div>
          </div>
        )}

        <div
          style={{
            background: '#FAFAFA',
            border: `1px solid ${BORDER}`,
            borderRadius: 10,
            padding: 12,
            marginBottom: 12,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: GRAY, marginBottom: 4 }}>WHY THIS POST?</div>
          <div style={{ fontSize: 12.5, color: '#374151' }}>{item.reasoning}</div>
        </div>

        <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: GRAY, marginBottom: 4 }}>HOOK</div>
          <div style={{ fontSize: 13, color: '#111827' }}>{item.hook}</div>
        </div>

        {item.key_points.length > 0 && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: GRAY, marginBottom: 4 }}>KEY POINTS</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, color: '#374151' }}>
              {item.key_points.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </div>
        )}

        {item.exact_copy?.caption && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: GRAY, marginBottom: 4 }}>PUBLISH-READY CAPTION</div>
            {item.exact_copy.headline && (
              <div style={{ fontSize: 13, fontWeight: 600, color: '#111827', marginBottom: 4 }}>
                {item.exact_copy.headline}
              </div>
            )}
            <div
              style={{
                fontSize: 12.5,
                color: '#111827',
                whiteSpace: 'pre-wrap',
                background: '#F9FAFB',
                border: `1px solid ${BORDER}`,
                borderRadius: 8,
                padding: 10,
              }}
            >
              {item.exact_copy.caption}
            </div>
            {!!item.exact_copy.hashtags?.length && (
              <div style={{ fontSize: 11.5, color: PINK, marginTop: 4 }}>
                {item.exact_copy.hashtags.map((h) => `#${h.replace(/^#+/, '')}`).join(' ')}
              </div>
            )}
          </div>
        )}

        {item.carousel && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: GRAY, marginBottom: 6 }}>
              CAROUSEL — {item.carousel.slides.length} SLIDE{item.carousel.slides.length === 1 ? '' : 'S'}
            </div>
            <div style={{ display: 'flex', gap: 8, overflowX: 'auto' }}>
              {item.carousel.slides.map((s) => (
                <div
                  key={s.slide_index}
                  style={{
                    minWidth: 140,
                    border: `1px solid ${BORDER}`,
                    borderRadius: 8,
                    padding: 10,
                    background: '#F9FAFB',
                  }}
                >
                  <div style={{ fontSize: 10, fontWeight: 700, color: PINK, marginBottom: 4 }}>
                    Slide {s.slide_index + 1}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 600, color: '#111827', marginBottom: 4 }}>{s.headline}</div>
                  <div style={{ fontSize: 11, color: '#374151', marginBottom: 4 }}>{s.body}</div>
                  {s.visual_note && (
                    <div style={{ fontSize: 10, color: GRAY, fontStyle: 'italic' }}>{s.visual_note}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {isVideoFormat(item.format) && item.video_idea && (
          <div
            style={{
              background: '#F5F3FF',
              border: '1px solid #DDD6FE',
              borderRadius: 10,
              padding: 12,
              marginBottom: 12,
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, color: '#6d28d9', marginBottom: 6 }}>
              🎬 VIDEO PLAN — {territoryLabel(item.video_idea.format)}
            </div>
            <div style={{ fontSize: 12.5, color: '#111827', marginBottom: 6 }}>
              <strong>Hook:</strong> {item.video_idea.hook}
            </div>
            {item.video_idea.talking_points.length > 0 && (
              <div style={{ marginBottom: 6 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#6d28d9', marginBottom: 2 }}>TALKING POINTS</div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#374151' }}>
                  {item.video_idea.talking_points.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
            )}
            {item.video_idea.scenes.length > 0 && (
              <div style={{ marginBottom: 6 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#6d28d9', marginBottom: 2 }}>SCENES</div>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#374151' }}>
                  {item.video_idea.scenes.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            )}
            <div style={{ fontSize: 12.5, color: PINK, fontWeight: 600, marginBottom: 8 }}>
              CTA: {item.video_idea.cta}
            </div>
            <div style={{ fontSize: 11, color: '#5b21b6', fontStyle: 'italic' }}>
              This is a plan, not a generated draft — build and edit the actual video in the Video tab.
            </div>
          </div>
        )}

        {!isVideoFormat(item.format) && item.ai_image_prompt && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: GRAY, marginBottom: 4 }}>AI IMAGE PROMPT</div>
            <div style={{ fontSize: 12, color: '#374151', fontStyle: 'italic' }}>{item.ai_image_prompt}</div>
          </div>
        )}

        {(item.creative_direction?.central_visual_idea ||
          item.design_style ||
          item.layout_direction ||
          item.visual_metaphor) && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: GRAY, marginBottom: 4 }}>VISUAL DIRECTION</div>
            <div style={{ fontSize: 12, color: '#374151', display: 'flex', flexDirection: 'column', gap: 3 }}>
              {item.creative_direction?.central_visual_idea && <div>{item.creative_direction.central_visual_idea}</div>}
              {item.design_style && (
                <div>
                  <strong>Style:</strong> {item.design_style}
                </div>
              )}
              {item.layout_direction && (
                <div>
                  <strong>Layout:</strong> {item.layout_direction}
                </div>
              )}
              {item.visual_metaphor && (
                <div>
                  <strong>Metaphor:</strong> {item.visual_metaphor}
                </div>
              )}
              {item.creative_direction?.mood && (
                <div>
                  <strong>Mood:</strong> {item.creative_direction.mood}
                </div>
              )}
            </div>
          </div>
        )}

        {(item.required_assets?.length > 0 || item.designer_execution_notes) && (
          <div style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: GRAY, marginBottom: 4 }}>PRODUCTION NOTES</div>
            {item.required_assets?.length > 0 && (
              <ul style={{ margin: '0 0 4px', paddingLeft: 18, fontSize: 11.5, color: '#374151' }}>
                {item.required_assets.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            )}
            {item.designer_execution_notes && (
              <div style={{ fontSize: 11.5, color: '#374151' }}>{item.designer_execution_notes}</div>
            )}
          </div>
        )}

        {item.data_provenance && Object.values(item.data_provenance).includes('unknown') && (
          <div style={{ fontSize: 10.5, color: '#B45309', marginBottom: 10 }}>
            ⚠️ Verify before publishing —{' '}
            {Object.entries(item.data_provenance)
              .filter(([, v]) => v === 'unknown')
              .map(([k]) => k.replace(/_/g, ' '))
              .join(', ')}{' '}
            not sourced from the brand profile.
          </div>
        )}

        {item.ad_opportunity?.is_ad_candidate && (
          <AdOpportunityPanel
            score={item.ad_opportunity.score}
            angle={item.ad_opportunity.angle}
            reason={item.ad_opportunity.reason}
            adCopy={item.ad_opportunity.ad_copy}
          />
        )}

        <div style={{ marginTop: 14 }}>
          <button
            onClick={() => setShowVersions((v) => !v)}
            style={{
              background: 'none',
              border: 'none',
              color: PINK,
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
              padding: 0,
            }}
          >
            {showVersions ? '▾' : '▸'} Version history ({item.version_history.length})
          </button>
          {showVersions && (
            <div style={{ marginTop: 8 }}>
              <VersionHistoryList versions={item.version_history} />
            </div>
          )}
        </div>

        {!isVideoFormat(item.format) && platformsMismatch && (
          <div
            style={{
              marginTop: 16,
              padding: 12,
              borderRadius: 8,
              background: '#FFFBEB',
              border: '1px solid #FDE68A',
              fontSize: 12,
              color: '#92400E',
            }}
          >
            ⚠️ This plan was written for <strong>{plan.platforms.join(', ')}</strong>, but you now have{' '}
            <strong>{selectedPlatforms.join(', ') || 'nothing'}</strong> selected above. Creating a draft here would
            still target {plan.platforms.join(', ')} — regenerate the 30-day plan to get ideas written for your current
            platforms.
            <div style={{ marginTop: 10 }}>
              <button
                onClick={() => {
                  onRegeneratePlan();
                  onClose();
                  ToastService.showToast(
                    'Regenerating your 30-day plan for the new platforms — this takes a few minutes, reopen this day once it’s ready.',
                    ToastTypeEnum.Success
                  );
                }}
                disabled={regeneratingPlan}
                style={{
                  background: '#92400E',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 7,
                  padding: '7px 14px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: regeneratingPlan ? 'not-allowed' : 'pointer',
                  opacity: regeneratingPlan ? 0.6 : 1,
                }}
              >
                {regeneratingPlan
                  ? 'Regenerating…'
                  : `↻ Regenerate 30-day plan for ${selectedPlatforms.join(', ') || 'current platforms'}`}
              </button>
            </div>
          </div>
        )}

        {!isVideoFormat(item.format) && (
          <>
            {/* Mirrors create_draft_from_item_v2's own cost math exactly: 1 credit flat
                for a normal post, 1 credit per SLIDE for a carousel — flat across every
                platform selected (V2-only rule; the former calendar charges per platform
                instead). Shown up front so the user isn't surprised by the deduction or
                the eventual 402. */}
            {item.format === 'carousel' && (
              <div style={{ marginTop: 16 }}>
                <SlideCountPicker value={numSlides} onChange={setNumSlides} options={[2, 3]} />
                {numSlides !== plannedSlides && (
                  <div style={{ fontSize: 11.5, color: GRAY, marginTop: 6 }}>
                    The plan suggested {plannedSlides} slides — Jane will write {numSlides} instead.
                  </div>
                )}
              </div>
            )}
            <div style={{ fontSize: 11.5, color: GRAY, marginTop: 16 }}>
              💳 Creating this draft will use{' '}
              <strong style={{ color: '#374151' }}>
                {draftCreditCost} credit{draftCreditCost === 1 ? '' : 's'}
              </strong>
              {item.format === 'carousel' &&
                ` (${draftCreditCost} slide${draftCreditCost === 1 ? '' : 's'}, across ${plan.platforms.length} platform${plan.platforms.length === 1 ? '' : 's'})`}
            </div>
            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                marginTop: 10,
                padding: '10px 12px',
                border: `1.5px solid ${includeImages ? PINK : BORDER}`,
                borderRadius: 10,
                background: includeImages ? '#FDF2F8' : '#fff',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={includeImages}
                onChange={(e) => setIncludeImages(e.target.checked)}
                style={{
                  width: 17,
                  height: 17,
                  margin: '1px 0 0',
                  accentColor: PINK,
                  flexShrink: 0,
                  cursor: 'pointer',
                }}
              />
              <span>
                <span style={{ display: 'block', fontSize: 13.5, fontWeight: 700, color: '#111827' }}>
                  Include AI-generated image
                </span>
                <span style={{ display: 'block', fontSize: 12, lineHeight: 1.45, color: '#4B5563', marginTop: 2 }}>
                  {includeImages
                    ? item.format === 'carousel'
                      ? 'Your draft will come with an image on every slide. No extra credit.'
                      : 'Your draft will come with an image. No extra credit.'
                    : 'Your draft will be text only. Tick this box if you want an image too. No extra credit.'}
                </span>
              </span>
            </label>
          </>
        )}

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          {!isVideoFormat(item.format) && (
            <button
              onClick={handleCreateDraft}
              disabled={creating || platformsMismatch}
              title={platformsMismatch ? 'Regenerate the 30-day plan to apply your platform change first' : undefined}
              style={{
                background: `linear-gradient(135deg, ${PINK} 0%, #A01560 100%)`,
                color: '#fff',
                border: 'none',
                borderRadius: 9,
                padding: '10px 18px',
                fontSize: 13,
                fontWeight: 700,
                cursor: creating || platformsMismatch ? 'not-allowed' : 'pointer',
                opacity: creating || platformsMismatch ? 0.5 : 1,
                boxShadow: creating || platformsMismatch ? 'none' : '0 4px 12px rgba(205,27,120,.25)',
              }}
            >
              {creating ? 'Creating…' : platformsMismatch ? 'Regenerate plan first' : 'Create Draft'}
            </button>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <select
              value={regenScope}
              onChange={(e) => setRegenScope(e.target.value as typeof regenScope)}
              disabled={regenerating}
              title="What should regenerating actually change?"
              style={{
                border: `1.5px solid ${BORDER}`,
                borderRadius: 8,
                padding: '10px 8px',
                fontSize: 12.5,
                color: '#374151',
                background: '#fff',
                cursor: 'pointer',
              }}
            >
              <option value="full">Everything</option>
              <option value="hook">Hook only</option>
              <option value="copy">Copy only (keep visuals)</option>
              <option value="creative">Visuals only (keep copy)</option>
              <option value="format">Convert format…</option>
            </select>
            {regenScope === 'format' && (
              <select
                value={regenNewFormat}
                onChange={(e) => setRegenNewFormat(e.target.value)}
                disabled={regenerating}
                style={{
                  border: `1.5px solid ${BORDER}`,
                  borderRadius: 8,
                  padding: '10px 8px',
                  fontSize: 12.5,
                  color: '#374151',
                  background: '#fff',
                  cursor: 'pointer',
                }}
              >
                {['image', 'carousel', 'video', 'product_video', 'ai_video']
                  .filter((f) => f !== item.format)
                  .map((f) => (
                    <option key={f} value={f}>
                      → {f.replace('_', ' ')}
                    </option>
                  ))}
              </select>
            )}
            <button
              onClick={handleRegenerate}
              disabled={regenerating}
              style={{
                background: '#fff',
                color: '#374151',
                border: `1.5px solid ${BORDER}`,
                borderRadius: 8,
                padding: '10px 16px',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
                opacity: regenerating ? 0.6 : 1,
              }}
            >
              {regenerating ? 'Regenerating…' : '↻ New idea'}
            </button>
          </div>
          <button
            onClick={handleApprove}
            disabled={approving || item.status === 'approved'}
            style={{
              background: '#fff',
              color: item.status === 'approved' ? '#059669' : '#374151',
              border: `1.5px solid ${item.status === 'approved' ? '#059669' : BORDER}`,
              borderRadius: 8,
              padding: '10px 16px',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              opacity: approving ? 0.6 : 1,
            }}
          >
            {item.status === 'approved' ? '✓ Approved' : approving ? 'Approving…' : 'Approve'}
          </button>
        </div>
      </div>
    </div>
  );
};

// ── Main tab ─────────────────────────────────────────────────────────────────

interface Props {
  onGenerated: () => void;
}

export default function ContentCalendarV2Tab({ onGenerated }: Props) {
  const [plan, setPlan] = useState<ContentCalendarV2Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [platforms, setPlatforms] = useState<string[]>(['facebook', 'instagram']);
  const [selectedItem, setSelectedItem] = useState<CalendarV2Item | null>(null);
  // When the generate/regenerate REQUEST itself fails (not a pipeline failure
  // reported later via status='failed', but the initial call throwing or
  // coming back with status: false), the old plan was never replaced, so the
  // page kept looking exactly like nothing had happened — a toast alone is
  // easy to miss. This renders a real, dismiss-to-clear banner right by the
  // button that was just clicked.
  const [generateError, setGenerateError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      // The next plan is for the platforms in the brand's Playbook; the last
      // plan's platforms (or Facebook + Instagram) only when it has none.
      let playbookPlatforms: string[] = [];
      try {
        const pb = await BrandProfileService.get();
        playbookPlatforms = (pb.responseData?.target_platforms ?? [])
          .map((p) => p.toLowerCase())
          .filter((p) => PLATFORMS.some((x) => x.key === p));
      } catch {
        // no Playbook yet
      }
      try {
        const res = await SocialMediaAgentService.getCalendarPlanV2();
        if (res.status && res.responseData) {
          setPlan(res.responseData);
          // Live-reported (Gloria, staging): this used to always prefer the
          // brand's Playbook target_platforms here, even once a real plan
          // already existed — so every remount (e.g. navigating away mid
          // "Regenerate 30-day plan" and coming back) silently reset the
          // pills back to the Playbook's set, regardless of what was just
          // selected and regenerated for. That made an already-correct plan
          // look like it had "lost" the selection and needed regenerating
          // again (the "— changed from X; regenerate to apply" banner below
          // is driven by this same `platforms` state). An existing plan's
          // own platforms are the ground truth for what it actually covers;
          // the Playbook default only makes sense before any plan exists.
          setPlatforms(res.responseData.platforms.length ? res.responseData.platforms : playbookPlatforms);
        } else if (playbookPlatforms.length) {
          setPlatforms(playbookPlatforms);
        }
      } catch {
        // 404 — no active plan yet, show the empty state
        if (playbookPlatforms.length) setPlatforms(playbookPlatforms);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  // The pipeline runs 4-6 min as a background job; while the newest plan is
  // still 'generating', poll GET /plan until it flips to 'active' or 'failed'.
  useEffect(() => {
    if (plan?.status !== 'generating') {
      setGenerating(false);
      return;
    }
    setGenerating(true);
    let cancelled = false;
    const tick = async () => {
      try {
        const res = await SocialMediaAgentService.getCalendarPlanV2();
        if (cancelled) return;
        if (res.status && res.responseData) {
          setPlan(res.responseData);
          if (res.responseData.status === 'active') {
            // onGenerated is WorkspaceDashboard's handleGenerated, which
            // switches to the Drafts tab — correct when a draft was just
            // created (handleCreateDraft calls it directly), wrong here:
            // finishing a 30-day PLAN generation/regeneration doesn't put
            // anything in Drafts. Confirmed live: this was silently
            // jumping users to Drafts minutes after clicking "Regenerate
            // 30-day plan," with nothing there to show for it. A toast is
            // enough — the plan itself re-renders in place via setPlan above.
            ToastService.showToast('Plan ready', ToastTypeEnum.Success);
          } else if (res.responseData.status === 'failed') {
            ToastService.showToast(res.responseData.error || 'Generation failed — try again', ToastTypeEnum.Error);
          }
        }
      } catch {
        // transient — keep polling
      }
    };
    const id = setInterval(tick, 15000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [plan?.status]);

  const togglePlatform = (key: string) =>
    setPlatforms((prev) => (prev.includes(key) ? prev.filter((p) => p !== key) : [...prev, key]));

  const handleGenerate = async (force: boolean) => {
    if (platforms.length === 0) {
      ToastService.showToast('Select at least one platform', ToastTypeEnum.Error);
      return;
    }
    setGenerating(true);
    setGenerateError(null);
    try {
      const res = await SocialMediaAgentService.generateCalendarPlanV2(platforms, force);
      if (res.status && res.responseData) {
        setPlan(res.responseData);
        // A 'generating' placeholder comes back near-instantly; the polling
        // effect (keyed on plan.status) takes over from here. An 'active'
        // plan means one already existed and force was false.
        if (res.responseData.status === 'generating') {
          ToastService.showToast('Building your 30-day plan — this takes a few minutes', ToastTypeEnum.Success);
        } else {
          setGenerating(false);
        }
      } else {
        const msg = res.responseMessage || 'Generation failed';
        ToastService.showToast(msg, ToastTypeEnum.Error);
        setGenerateError(msg);
        setGenerating(false);
      }
    } catch (err) {
      // The old plan is still sitting in state at this point, unchanged — if
      // this error goes unnoticed, the page looks identical to before the
      // click, which is exactly what read as "it loads but returns to the
      // initial one."
      const detail = (err as { data?: { detail?: string } })?.data?.detail;
      const msg = detail || 'Could not start generation — try again';
      ToastService.showToast(msg, ToastTypeEnum.Error);
      setGenerateError(msg);
      setGenerating(false);
    }
  };

  if (loading) {
    return <div style={{ padding: 40, textAlign: 'center', color: GRAY, fontSize: 13 }}>Loading…</div>;
  }

  return (
    <div>
      {!plan || plan.status === 'generating' || plan.status === 'failed' ? (
        <div
          style={{
            background: '#fff',
            borderRadius: 16,
            padding: '40px 32px',
            textAlign: 'center',
            boxShadow: '0 1px 3px rgba(20,16,14,.06)',
            maxWidth: 520,
            margin: '24px auto 0',
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: '50%',
              background: plan?.status === 'failed' ? '#FEF2F2' : '#FDF2F8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
              fontSize: 26,
            }}
          >
            {plan?.status === 'generating' ? '⏳' : plan?.status === 'failed' ? '⚠️' : '🗓️'}
          </div>
          <div style={{ fontSize: 17, fontWeight: 800, color: '#111827', marginBottom: 6 }}>
            {plan?.status === 'generating'
              ? 'Building your 30-day plan…'
              : plan?.status === 'failed'
                ? 'Generation didn’t finish'
                : 'No 30-day plan yet'}
          </div>
          <div style={{ fontSize: 13, color: GRAY, marginBottom: 20, lineHeight: 1.5 }}>
            {plan?.status === 'generating' ? (
              'The engine is drafting a candidate pool, scoring it, then writing copy for the 30 selected ideas. This runs in the background and takes about 4-6 minutes — you can leave this tab and come back.'
            ) : plan?.status === 'failed' ? (
              <>
                {plan.error || 'Something went wrong during generation.'} Adjust your platforms if needed and try again.
              </>
            ) : (
              'Generate a 30-day content plan tailored to your brand — including ad-ready posts and exact copy.'
            )}
          </div>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: GRAY, marginBottom: 8, letterSpacing: 0.5 }}>
            PLATFORMS
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginBottom: 22, flexWrap: 'wrap' }}>
            {PLATFORMS.map((p) => (
              <button
                key={p.key}
                onClick={() => !generating && togglePlatform(p.key)}
                disabled={generating}
                style={{
                  padding: '8px 14px',
                  borderRadius: 20,
                  border: `1.5px solid ${platforms.includes(p.key) ? PINK : BORDER}`,
                  background: platforms.includes(p.key) ? '#FDF2F8' : '#fff',
                  color: platforms.includes(p.key) ? PINK : '#374151',
                  fontSize: 12.5,
                  fontWeight: 600,
                  cursor: generating ? 'default' : 'pointer',
                  opacity: generating ? 0.6 : 1,
                  transition: 'all .15s',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            onClick={() => handleGenerate(false)}
            disabled={generating}
            style={{
              background: `linear-gradient(135deg, ${PINK} 0%, #A01560 100%)`,
              color: '#fff',
              border: 'none',
              borderRadius: 10,
              padding: '13px 28px',
              fontSize: 14,
              fontWeight: 700,
              cursor: 'pointer',
              opacity: generating ? 0.6 : 1,
              boxShadow: `0 4px 12px rgba(205,27,120,.3)`,
            }}
          >
            {generating
              ? 'Generating 30-day plan… (~4-6 min — candidates, scoring, then copy)'
              : plan?.status === 'failed'
                ? 'Try again'
                : 'Generate 30-Day Plan'}
          </button>
        </div>
      ) : (
        <>
          <div
            style={{
              background: '#fff',
              borderRadius: 16,
              padding: 18,
              marginBottom: 16,
              boxShadow: '0 1px 3px rgba(20,16,14,.06)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: 14,
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div>
                <div style={{ fontSize: 16, fontWeight: 800, color: '#111827' }}>
                  {formatPeriodLabel(plan.period_start, plan.period_end)}
                </div>
                <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#059669',
                      background: 'rgba(5,150,105,.1)',
                      borderRadius: 20,
                      padding: '2px 9px',
                    }}
                  >
                    💰 {plan.items.filter((i) => i.ad_opportunity?.is_ad_candidate).length} ad candidates
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: '#4338CA',
                      background: '#EEF2FF',
                      borderRadius: 20,
                      padding: '2px 9px',
                    }}
                  >
                    ↻ {plan.items.filter((i) => !i.diversity_check.passed).length} similar to another idea
                  </span>
                </div>
              </div>
              <button
                onClick={() => handleGenerate(true)}
                disabled={generating}
                style={{
                  background: '#fff',
                  border: `1.5px solid ${BORDER}`,
                  borderRadius: 9,
                  padding: '9px 16px',
                  fontSize: 12.5,
                  fontWeight: 700,
                  color: '#374151',
                  cursor: 'pointer',
                  opacity: generating ? 0.6 : 1,
                  whiteSpace: 'nowrap',
                }}
              >
                {generating ? 'Regenerating…' : '↻ Regenerate 30-day plan'}
              </button>
            </div>

            <div>
              <div style={{ fontSize: 10.5, fontWeight: 700, color: GRAY, letterSpacing: 0.5, marginBottom: 8 }}>
                PLATFORMS
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {PLATFORMS.map((p) => {
                  const on = platforms.includes(p.key);
                  return (
                    <button
                      key={p.key}
                      onClick={() => togglePlatform(p.key)}
                      style={{
                        padding: '5px 12px',
                        borderRadius: 20,
                        border: `1.5px solid ${on ? PINK : BORDER}`,
                        background: on ? '#FDF2F8' : '#fff',
                        color: on ? PINK : '#9CA3AF',
                        fontSize: 11.5,
                        fontWeight: 600,
                        cursor: 'pointer',
                        transition: 'all .15s',
                      }}
                    >
                      {on ? '✓ ' : ''}
                      {p.label}
                    </button>
                  );
                })}
                {JSON.stringify([...platforms].sort()) !== JSON.stringify([...plan.platforms].sort()) && (
                  <span style={{ fontSize: 11, color: '#B45309', fontWeight: 600 }}>
                    — changed from {plan.platforms.join(', ')}; regenerate to apply
                  </span>
                )}
              </div>
            </div>

            {generateError && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 9,
                  background: '#FEF2F2',
                  border: '1px solid #FECACA',
                }}
              >
                <span style={{ fontSize: 12.5, color: '#991B1B', fontWeight: 600 }}>⚠️ {generateError}</span>
                <button
                  onClick={() => setGenerateError(null)}
                  style={{
                    border: 'none',
                    background: 'none',
                    color: '#991B1B',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 10,
            }}
          >
            {plan.items.map((item) => (
              <ItemCard key={item.item_id} item={item} onClick={() => setSelectedItem(item)} />
            ))}
          </div>
        </>
      )}

      {selectedItem && plan && (
        <ItemDetailModal
          key={selectedItem.day_index}
          item={selectedItem}
          planId={plan.plan_id}
          plan={plan}
          selectedPlatforms={platforms}
          onClose={() => setSelectedItem(null)}
          onPlanUpdated={(p) => {
            setPlan(p);
            const refreshed = p.items.find((i) => i.day_index === selectedItem.day_index);
            if (refreshed) setSelectedItem(refreshed);
          }}
          onGenerated={onGenerated}
          onRegeneratePlan={() => handleGenerate(true)}
          regeneratingPlan={generating}
        />
      )}
    </div>
  );
}

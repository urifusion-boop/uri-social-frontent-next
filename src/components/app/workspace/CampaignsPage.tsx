'use client';
import { plainError } from '@/src/utils/plainError';

import { CalendarPlus, Check, Copy, Loader2, MapPin, Music2, Pause, Pencil, Play, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdFormat,
  CampaignService,
  CampaignRow,
  CtaChoice,
  DestinationOption,
  DraftSummary,
  LaunchFromMessageResult,
  PlanAskResult,
  PlanVariant,
  PlanVariantSet,
  WalletInfo,
  BillingSummary,
  CampaignSummary,
  ThreadSummary,
  AssetAttestation,
  CreativePathsInfo,
  CreativeProvenanceInput,
} from '@/src/api/CampaignService';
import { AdFormatSuggestionCard, UsedStyleTag } from '@/src/components/app/workspace/AdFormatGallery';
import { useIsMobile } from '@/src/hooks/useIsMobile';
import HomePanel from '@/src/components/app/workspace/HomePanel';
import PlanReviewPanel from '@/src/components/app/workspace/PlanReviewPanel';
import { AdTestBuilder } from '@/src/components/app/workspace/AdTestBuilder';
import { PlanChecksPanel, PlanChecksState } from '@/src/components/app/workspace/PlanChecksPanel';
import {
  AiVideoChoices,
  VideoBriefInline,
  VideoWhoPrompt,
  useCreativePaths,
} from '@/src/components/app/workspace/CreativePathControls';
import LiveTargetingEditor from '@/src/components/app/workspace/LiveTargetingEditor';
import KeepRunningPanel from '@/src/components/app/workspace/KeepRunningPanel';
import { GrowthPanel } from '@/src/components/app/workspace/growth/GrowthPanel';
import ConfirmDialog from '@/src/components/app/workspace/ConfirmDialog';
import {
  GooglePlacement,
  GooglePlacementPicker,
  GooglePlacementPreview,
  GOOGLE_PLACEMENTS,
  placementLabel,
} from '@/src/components/app/workspace/GooglePlacementPreview';
import ObjectivePicker from '@/src/components/app/workspace/ObjectivePicker';
import { ToastService } from '@/src/utils/toast.util';
import { metaConnectUrl } from '@/src/utils/metaConnect.util';
import { ToastTypeEnum } from '@/src/models/enum-models/ToastTypeEnum';
import EmptyState from '@/src/components/app/atoms/EmptyState';
import { userStorage } from '@/src/utils/userStorage.util';

/** Where a Page's owner approves Uri Creative (URI Social's Business Manager) as a partner (Meta Business Suite → Settings → Requests). */
const META_REQUESTS_URL = 'https://business.facebook.com/latest/settings/requests';

import { ADS_RETURN_KEY } from './campaign-wizard/adsConnectReturn';

const PINK = '#C2185B';

// A wallet top-up handed off to Squad but not yet settled.
//
// Squad's checkout can charge a card and still render its own "Payment Failed"
// screen — their ValidateOTP endpoint returned 504 on a genuinely successful,
// receipted, webhook-delivered payment on 2026-09-09. The customer then closes the
// popup and never returns to our callback URL, so without this the successful
// payment is never settled here and the only thing they ever saw was a lie.
//
// Keyed per-reference with an expiry so an abandoned checkout can't nag forever.
const PENDING_TOPUP_KEY = 'jane_ads_pending_topup';
const PENDING_TOPUP_TTL_MS = 6 * 60 * 60 * 1000;

type PendingTopup = { reference: string; amountNgn: number; startedAt: number };

function writePendingTopup(reference: string, amountNgn: number): void {
  try {
    const val: PendingTopup = { reference, amountNgn, startedAt: Date.now() };
    userStorage.setItem(PENDING_TOPUP_KEY, JSON.stringify(val));
  } catch {
    // Private mode / blocked storage: the ?reference= callback still covers the
    // normal path, so this is a lost safety net rather than a broken flow.
  }
}

function readPendingTopup(): PendingTopup | null {
  try {
    const raw = userStorage.getItem(PENDING_TOPUP_KEY);
    if (!raw) return null;
    const val = JSON.parse(raw) as PendingTopup;
    if (!val?.reference || Date.now() - val.startedAt > PENDING_TOPUP_TTL_MS) {
      userStorage.removeItem(PENDING_TOPUP_KEY);
      return null;
    }
    return val;
  } catch {
    return null;
  }
}

function clearPendingTopup(): void {
  try {
    userStorage.removeItem(PENDING_TOPUP_KEY);
  } catch {
    /* nothing to clear */
  }
}

// A chosen (but not yet built) multi-plan audience selection — see pendingVariantsRef
// below. Threaded through the video hand-off below because it lives in a ref that
// gets wiped when this component unmounts for the hand-off and remounts on return.
type PendingVariants = { variants: PlanVariant[]; variantGroupId: string };

interface CampaignsPageProps {
  onJane?: () => void;
  // Leave Campaigns entirely for another workspace surface. Home's suggestions can
  // point at things this page doesn't own (Connected Accounts, for the WhatsApp
  // number linking), and a suggestion whose button goes nowhere is worse than no
  // suggestion at all.
  onNavigate?: (surface: string) => void;
  // Video quality hand-off (redirect to Video Polish, come back with the result):
  // asks the parent to switch pages and start a polish job for this file, returning
  // to this exact thread when done. Optional — omitted entirely, this page just
  // skips the "improve quality?" prompt and behaves as it always has.
  onRequestVideoPolish?: (file: File, threadId: string, pendingVariants?: PendingVariants) => void;
  // Set by the parent once a polish job finishes and the user chose to use the
  // result — this page picks it back up as if the user had just uploaded it.
  pendingResumeVideo?: { threadId: string; url: string; pendingVariants?: PendingVariants } | null;
  onResumeVideoConsumed?: () => void;
  // Same idea, for a Listening "ad_test" card: the thread and its seed
  // message already exist server-side (POST /listening/cards/{id}/create) —
  // this just resumes straight into that thread and sends the seed, same as
  // duplicateThread() does for a re-launched campaign.
  pendingResumeAdTest?: { threadId: string; seedMessage: string } | null;
  onResumeAdTestConsumed?: () => void;
}

type ContinueChoice =
  | { creative_source: 'generate'; concepts?: number }
  | ({
      creative_source: 'upload';
      reference_image_url: string;
      is_video: boolean;
      asset_attestation?: AssetAttestation;
    } & Partial<CreativeProvenanceInput>)
  | { creative_source: 'draft'; draft_id: string }
  | {
      creative_source: 'recomposite';
      reference_image_url: string;
      asset_attestation?: AssetAttestation;
    };

type ChatMsg =
  | { id: string; role: 'user'; text: string }
  | { id: string; role: 'jane'; kind: 'text'; text: string }
  | {
      id: string;
      role: 'jane';
      kind: 'result';
      result: LaunchFromMessageResult;
      // Set only when the user explicitly picked a format (style_choice below)
      // and what actually rendered came out different — its own content step
      // failed and generation fell through to the next-ranked format. Lets
      // ResultCard say so honestly instead of silently showing "Style: {X}"
      // for a format the user didn't ask for.
      formatFallbackFrom?: string;
    }
  | {
      id: string;
      role: 'jane';
      kind: 'style_choice';
      // The real pre-generation ranking (mirrors JaneVideoChat.tsx's plan.style),
      // computed BEFORE anything is generated — this step exists specifically so
      // the user sees and can override it first, not after the fact.
      suggested: AdFormat;
      alternatives: AdFormat[];
      sourceChoice: ContinueChoice;
      briefOverride?: string;
      // The format_id the user actually confirmed (the suggestion's own id, or
      // a listed alternative's) — undefined while the step is still awaiting
      // an answer. Once set, this step renders as resolved history, exactly
      // like a stale plan-variant card never re-opens after being answered.
      resolved?: string;
    };

interface SelectedMedia {
  source: 'upload' | 'draft';
  url: string;
  isVideo: boolean;
  draftId?: string;
  label: string;
  // VSG-01 v3 (§1.2/§6) — set only for a real (non-video) photo attached directly in
  // the composer, once the user has confirmed what it actually shows. Undefined for a
  // draft, a video, or a photo attached without answering (treated as "skip").
  assetAttestation?: AssetAttestation;
  // An AI studio video, or who is in an uploaded video and whether they agreed —
  // sent with the plan so the ad is labelled and checked honestly.
  provenance?: CreativeProvenanceInput;
}

const provenanceFields = (m: SelectedMedia | null | undefined) => m?.provenance ?? {};

export const naira = (n?: number | null) => (n == null ? 'N/A' : '₦' + Number(n).toLocaleString());

const refundNote = (c: CampaignRow): string => {
  const r = c.refund;
  if (!r || r.amount_ngn <= 0) return '';
  const amount = naira(Math.round(r.amount_ngn));
  if (r.state === 'done') return `${amount} this campaign didn't spend is back in your ad wallet.`;
  if (r.state === 'pending')
    return `This campaign has ended. The ${amount} it didn't spend comes back to your ad wallet within about an hour.`;
  if (c.status.toLowerCase().includes('paused') && r.ends_at) {
    const end = new Date(r.ends_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
    return `Paused. If it stays paused, the ${amount} it hasn't spent comes back to your ad wallet about an hour after it ends on ${end}.`;
  }
  return '';
};

/** Jane's reasoning, minus the questions she wrote into it. A plan card states the
 *  plan; "Does this align with where your clients come from?" there has nowhere to be
 *  answered and reads as if the plan is still undecided. */
const withoutQuestions = (text: string) =>
  text
    .split(/(?<=[.?!])\s+/)
    .map((s) => s.trim())
    .filter((s) => s && !s.endsWith('?'))
    .join(' ');

export const uid = () => Math.random().toString(36).slice(2);

const GREETING_TEXT =
  "Hi! Tell me what you'd like to promote, and I'll plan and launch a campaign for you. " +
  "I'll write the copy, design the visual, and set it up for you, paused until you say go.";
const makeGreeting = (): ChatMsg => ({ id: uid(), role: 'jane', kind: 'text', text: GREETING_TEXT });

// Tappable quick replies (Tier 5b) — pure UI sugar to cut down on typing when Jane
// asks for a budget (the only thing that ever triggers stage === 'need_more'). The
// goal chips that used to sit here are gone: ObjectivePicker asks the same question
// in Meta's own vocabulary, and it is the one that actually sets the objective.
const BUDGET_REPLY_CHIPS = ['₦5,000 budget', '₦10,000 budget', '₦20,000 budget', '20 customers'];

// Objective-first flow: nl.py now asks WHAT's being promoted (offer_type) right after
// business identity and before budget — these chips answer that question.
const OBJECTIVE_REPLY_CHIPS = ['Product', 'Service', 'Discount/Promo', 'Event', 'New Launch', 'Just Awareness'];

// Surface the backend's real FastAPI HTTPException `detail` (e.g. "Budget is too
// low…", a rate-limit notice) instead of a generic fallback, so the user gets an
// actionable message. The value reaching here can be shaped two ways and we must
// handle both: a raw axios error (`e.response.data.detail`) OR — because
// UriHttpClient's interceptor rejects with `error.response` directly — the already
// unwrapped response (`e.data.detail`). The earlier code only checked the first
// shape, so every jane-ads error (which comes through the interceptor) silently
// fell back to the generic text.
/** The launch request ended without a final answer, but the launch itself may still be
 *  running (or already done): the connection timed out / dropped / hit the gateway's
 *  limit, or the server says this plan is already launching or launched. */
function launchStillRunning(e: unknown): boolean {
  const err = e as { response?: { status?: number; data?: { detail?: unknown } }; code?: string } | null;
  const status = err?.response?.status;
  if (!err?.response) return true; // timeout or dropped connection
  if (status === 502 || status === 503 || status === 504) return true;
  const detail = String(err.response.data?.detail ?? '').toLowerCase();
  return status === 409 && (detail.includes('being launched') || detail.includes('already launched'));
}

function extractErrorMessage(e: unknown, fallback: string): string {
  const obj = e as { response?: { data?: { detail?: unknown } }; data?: { detail?: unknown } } | null;
  const detail = obj?.response?.data?.detail ?? obj?.data?.detail;
  if (typeof detail === 'string' && detail) return plainError(detail);
  if (e instanceof Error && e.message) return plainError(e.message);
  return fallback;
}

// Any failure that's actually about the WhatsApp number itself — not just the one
// specific phrase from the old native Click-to-WhatsApp integration ("not linked to
// your account"), which shouldn't even occur any more now that launches route through
// a wa.me link. Broadened on request so any number-shaped rejection (a malformed
// number Meta rejects, a future edge case, etc.) still gets the same guided fix
// instead of a dead error the client can only retry blindly.
function isWhatsappNumberError(msg: string): boolean {
  // "A traffic campaign cannot send people to whatsapp" is the campaign's goal and destination
  // disagreeing — the number is fine, and asking for one cannot fix it.
  if (/cannot send people to|can't send people to/i.test(msg)) return false;
  return /whatsapp|phone number/i.test(msg);
}

// The number saved here is now also a first-class field in Connected Accounts (not
// just a one-off chat fix) — this points there so the client knows there's a
// permanent place to manage it, not just this one retry.
function ConnectedAccountsWhatsappLink() {
  return (
    <a
      href="/workspace?tab=connections"
      style={{ fontSize: 12, color: PINK, textDecoration: 'underline', display: 'inline-block', marginTop: 4 }}
    >
      Manage this number anytime in Connected Accounts →
    </a>
  );
}

/**
 * Campaign section: chat with Jane to create a campaign in plain language, and manage
 * existing campaigns with their reach/conversation metrics. No platform jargon — the
 * user just describes what they want; Jane plans it, makes the creative, and launches
 * it (paused) on their behalf.
 */
// `onJane` in CampaignsPageProps is kept for prop-shape compatibility with the shared
// pattern every workspace page uses (WorkspaceDashboard passes it to all of them) —
// this page no longer shows a back link, so nothing here reads it.
export default function CampaignsPage({
  onNavigate,
  onRequestVideoPolish,
  pendingResumeVideo,
  pendingResumeAdTest,
  onResumeAdTestConsumed,
  onResumeVideoConsumed,
}: CampaignsPageProps) {
  const isMobile = useIsMobile();
  const [railOpen, setRailOpen] = useState(false);
  const [tab, setTab] = useState<'chat' | 'home' | 'manage' | 'growth' | 'wallet' | 'billing'>('chat');
  const [isAdmin, setIsAdmin] = useState(false);
  const [messages, setMessages] = useState<ChatMsg[]>([makeGreeting()]);
  // Mirrors `messages` for the rare case a handler needs to read the CURRENT
  // list inside a callback without risking a stale closure (resolveStyleChoice
  // below) — same pattern as activeThreadRef mirroring activeThreadId.
  const messagesRef = useRef<ChatMsg[]>(messages);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  const [input, setInput] = useState('');
  // The client's Meta campaign objective. Empty until they pick, and Jane then falls
  // back to the one her goal implies — the behaviour before the picker existed.
  const [objective, setObjective] = useState('');
  const [objectiveLabels, setObjectiveLabels] = useState<Record<string, string>>({});
  // A ref as well as state: the objective must ride on EVERY planFromMessage call, and
  // the follow-up ones fire from closures that would otherwise capture a stale value.
  // Attached media was silently dropped on four follow-up call sites for exactly this
  // reason; one source of truth avoids repeating it.
  const objectiveRef = useRef('');
  const [busy, setBusy] = useState(false);
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [media, setMedia] = useState<SelectedMedia | null>(null);
  // TikTok Carousel Ads (2+ photos, no video) — additive on top of `media` above,
  // which is reused as carousel slide 1. TikTok has no single-static-image ad unit
  // (video or Carousel Ads only), so this is how a photo-only business reaches
  // TikTok without shooting a video. Never touches the Meta/video paths at all —
  // only assembled into a real request when the user has both a base photo AND
  // at least one of these (2+ total), same "additive, opt-in" shape as
  // preferredPlatformRef.
  const [carouselExtraUrls, setCarouselExtraUrls] = useState<string[]>([]);
  const carouselExtraInputRef = useRef<HTMLInputElement>(null);
  const [carouselUploading, setCarouselUploading] = useState(false);
  const [briefSoFar, setBriefSoFar] = useState('');
  const creativePaths = useCreativePaths(briefSoFar);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [loadingDrafts, setLoadingDrafts] = useState(false);
  const [wallet, setWallet] = useState<WalletInfo | null>(null);
  const [loadingWallet, setLoadingWallet] = useState(false);
  // Visual Styles — Ads library, for the "Style: {name}" chip on a generated ad
  // (only ever shown when a result's creative.vsg01_format_id is non-empty — the
  // common case today is no format, since JANE_ADS_VSG01_ENABLED defaults off).
  // Fetched once here, same source as the Brand Playbook's gallery, no duplicate copy.
  const [adFormats, setAdFormats] = useState<AdFormat[]>([]);
  useEffect(() => {
    CampaignService.getAdFormats()
      .then((res) => setAdFormats(res.formats))
      .catch(() => setAdFormats([]));
  }, []);
  // Tier E — campaign threads (the left rail). activeThreadRef mirrors the state so the
  // async send/save handlers always read the current thread without a stale closure.
  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const activeThreadRef = useRef<string | null>(null);
  // The last plan's image — reused on refinements ("target lagos", "make it 10k") so a
  // targeting/budget tweak keeps the same visual instead of regenerating (and burning a
  // credit). Cleared on launch / + New / opening another thread.
  const lastCreativeRef = useRef<string>('');
  // Which image source the user picked for THIS campaign (upload / draft / let Jane
  // generate). Null until they choose — the first plan attempt asks (creative_source
  // 'ask' → the choose card). Reset on launch / + New / thread switch.
  const creativeChoiceRef = useRef<'generate' | 'upload' | 'draft' | 'recomposite' | null>(null);
  // false = not from the choose card; 'upload'/'recomposite' = which choose-card button
  // triggered this file picker, so handleFileChosen knows which creative_source to send.
  const uploadForChoiceRef = useRef<false | 'upload' | 'recomposite'>(false);
  // A video was just uploaded (from either upload path) and is waiting on the
  // "improve quality first?" prompt before it continues into the plan. Holds the
  // raw File (needed to seed Video Polish, which takes a fresh upload, not a URL)
  // alongside the already-hosted url/forChoice so "use as-is" can proceed exactly
  // as a normal video upload would have.
  // A video is uploaded and waiting on "who's in this video?" — answered before it
  // continues, so a person on camera is labelled honestly (creative_paths.py).
  const [pendingVideoWho, setPendingVideoWho] = useState<{
    url: string;
    label: string;
    forChoice: false | 'upload';
  } | null>(null);
  const [pendingVideoQualityCheck, setPendingVideoQualityCheck] = useState<{
    file: File;
    url: string;
    forChoice: false | 'upload';
  } | null>(null);
  // A real photo (upload or recomposite, never video — VSG-01's ad formats only
  // composite still images) was just hosted and is waiting on one question before
  // it continues into the plan: what does this photo actually show? Answering
  // lets the backend safely offer format-selection formats that need a genuine
  // product/customer photo (Review Card, Text on a Face, etc.) instead of a
  // generic image — "Skip" proceeds exactly as this flow always has.
  const [pendingAssetAttestation, setPendingAssetAttestation] = useState<{
    url: string;
    // 'compose' — a photo attached directly in the message box (the paperclip icon),
    // not through the choose-card — sits on `media` once answered, rather than
    // continuing the plan immediately (the user hasn't necessarily finished typing).
    forChoice: 'upload' | 'recomposite' | 'compose';
    label?: string;
  } | null>(null);
  // Multi-Plan Audience Variants — set while waiting for the user to pick an image
  // source for one or more selected variants (continueWithVariants asks first,
  // same as the normal flow, instead of silently auto-generating). Consumed and
  // cleared by continueWithSource once a source is chosen.
  const pendingVariantsRef = useRef<PendingVariants | null>(null);
  // The audience the client ALREADY chose, kept for the whole campaign — not consumed
  // like pendingVariantsRef above. Live-reported loop: after picking an audience, any
  // typed reply (e.g. answering Jane's own "which areas in Ikeja?" question) went
  // through send(), which carried no selected_plan_variant — so the backend, which
  // re-parses each call from scratch, had no idea a choice had been made and offered
  // the whole variant set again. Confirmed in a real thread: choose_plan_variant →
  // choose_creative_source → (typed "none") → choose_plan_variant AGAIN. Every
  // subsequent call now carries the choice, exactly like briefSoFar carries the brief,
  // and it's cleared in the same places briefSoFar is.
  const chosenVariantRef = useRef<{ variant: PlanVariant; variantGroupId: string } | null>(null);
  // The client's OWN audience ("none of these — describe your own"), kept for the whole
  // campaign for exactly the same reason chosenVariantRef is: it IS the choice, so every
  // later call has to carry it or the backend re-offers the picker it already answered.
  const ownAudienceRef = useRef<string | null>(null);
  // Explicit "put this on TikTok" toggle — same "has to ride along on every call or
  // the backend forgets it" reasoning as the refs above (_build_campaign_plan reads
  // preferred_platform fresh off each request, with no server-side memory of an
  // earlier turn's choice).
  const preferredPlatformRef = useRef<'' | 'meta' | 'tiktok' | 'google'>('');
  const [preferredPlatformUi, setPreferredPlatformUi] = useState<'' | 'meta' | 'tiktok' | 'google'>('');
  const setPreferredPlatform = (v: '' | 'meta' | 'tiktok' | 'google') => {
    preferredPlatformRef.current = v;
    setPreferredPlatformUi(v);
  };
  // Where on Google, when Google is chosen.
  const googlePlacementRef = useRef<GooglePlacement>('search');
  const [googlePlacementUi, setGooglePlacementUi] = useState<GooglePlacement>('search');
  const setGooglePlacement = (v: GooglePlacement) => {
    googlePlacementRef.current = v;
    setGooglePlacementUi(v);
  };
  // What every Jane request says about where the campaign should run.
  const platformFields = () =>
    preferredPlatformRef.current
      ? {
          preferred_platform: preferredPlatformRef.current,
          ...(preferredPlatformRef.current === 'google' ? { google_placement: googlePlacementRef.current } : {}),
        }
      : {};
  // Run the same brief on several platforms at once — a toggle on the single-select
  // PLATFORM row above, not a replacement for it. Each selected platform becomes its
  // own independent plan/launch (see sendMultiPlatform below); nothing here touches
  // the single-platform preferredPlatform state or flow.
  const [multiPlatformMode, setMultiPlatformMode] = useState(false);
  const [selectedPlatformsMulti, setSelectedPlatformsMulti] = useState<Set<'meta' | 'tiktok' | 'google'>>(new Set());
  const toggleMultiPlatform = (p: 'meta' | 'tiktok' | 'google') => {
    setSelectedPlatformsMulti((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  };
  // Captured directly rather than left in the brief's free text — the NL layer
  // reads budget out of the message for a single-platform plan, but a multi-platform
  // submission needs the real number client-side to split it evenly per platform.
  const [multiTotalBudget, setMultiTotalBudget] = useState('');
  const [multiDays, setMultiDays] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, busy]);

  // Spinner on the first load only; after starting/pausing/deleting a campaign or
  // pressing Refresh the cards update in place. A failed refresh keeps the list
  // that's on screen (emptying it read as "you have no campaigns").
  const campaignsLoadedRef = useRef(false);
  const loadCampaigns = useCallback(async () => {
    if (!campaignsLoadedRef.current) setLoadingList(true);
    try {
      const res = await CampaignService.listCampaigns();
      setCampaigns(res.campaigns || []);
      campaignsLoadedRef.current = true;
    } catch (e) {
      if (campaignsLoadedRef.current) {
        ToastService.showToast(
          extractErrorMessage(e, 'Couldn’t refresh your campaigns. Showing the last ones loaded.'),
          ToastTypeEnum.Error
        );
      } else {
        setCampaigns([]);
      }
    } finally {
      setLoadingList(false);
    }
  }, []);

  // Same: the wallet shows a spinner once, then refreshes in place (after a top-up).
  const walletLoadedRef = useRef(false);
  const loadWallet = useCallback(async () => {
    if (!walletLoadedRef.current) setLoadingWallet(true);
    try {
      setWallet(await CampaignService.getWallet());
      walletLoadedRef.current = true;
    } catch (e) {
      if (walletLoadedRef.current) {
        ToastService.showToast(extractErrorMessage(e, 'Couldn’t refresh your wallet. Try again.'), ToastTypeEnum.Error);
      } else {
        setWallet(null);
      }
    } finally {
      setLoadingWallet(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'manage') loadCampaigns();
    if (tab === 'wallet') loadWallet();
  }, [tab, loadCampaigns, loadWallet]);

  // Only admins get the Billing tab — the backend decides, so there's no email list
  // duplicated here. Runs once on mount.
  useEffect(() => {
    CampaignService.billingAccess()
      .then(setIsAdmin)
      .catch(() => setIsAdmin(false));
  }, []);

  // On mount, load the brand's campaign threads (the rail) and reopen whichever thread
  // THIS tab was last showing — so a reload lands back in the last conversation rather
  // than a blank greeting. Falls back to the most recent thread only for a tab that's
  // never opened one before (sessionStorage empty), not on every reload — that fallback
  // was the actual bug: it made a reload always jump to whatever's globally newest,
  // so starting a campaign in one tab made any OTHER tab snap to it on reload, looking
  // like the same generation was running in both. If the brand has no threads yet, we
  // leave the greeting and create one lazily on first send. Skipped when a video
  // or ad-test hand-off is resuming (below): that effect owns which thread opens
  // in that case, and racing both against each other let this one silently win
  // and clobber the resumed thread back to whatever this tab last had open.
  useEffect(() => {
    (async () => {
      try {
        const list = await CampaignService.listThreads();
        setThreads(list);
        if (!list.length || pendingResumeVideo || pendingResumeAdTest) return;
        let rememberedId: string | null = null;
        try {
          rememberedId = sessionStorage.getItem(ACTIVE_THREAD_SESSION_KEY);
        } catch {
          /* private browsing / storage disabled */
        }
        const target =
          rememberedId && list.some((t) => t.thread_id === rememberedId) ? rememberedId : list[0].thread_id;
        await openThread(target);
      } catch {
        /* start fresh */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fire-and-forget save — the chat must keep working locally even if this fails. Every
  // message is tagged with the active thread (Tier E) so it lands in the right conversation.
  const saveMsg = (msg: ChatMsg): Promise<void> | undefined => {
    // A pending style_choice is transient UI state, not history — it either
    // resolves into a real 'result' message (which IS saved) or the user
    // never answers it and a reload has nothing useful to restore anyway.
    if (msg.role === 'jane' && msg.kind === 'style_choice') return;
    const thread_id = activeThreadRef.current || undefined;
    return CampaignService.saveChatMessage(
      msg.role === 'user'
        ? { message_id: msg.id, role: 'user', kind: 'text', text: msg.text, thread_id }
        : msg.kind === 'result'
          ? { message_id: msg.id, role: 'jane', kind: 'result', result: msg.result, thread_id }
          : { message_id: msg.id, role: 'jane', kind: 'text', text: msg.text, thread_id }
    ).catch(() => {
      /* best-effort */
    });
  };

  // ── Threads (Tier E) ────────────────────────────────────────────────────────
  // sessionStorage, not localStorage: it's genuinely scoped to THIS browser
  // tab (a new tab, even to the same origin, gets its own empty
  // sessionStorage), which is exactly what's needed here — this tab
  // remembers which thread IT was showing across a reload, independent of
  // whatever the newest thread happens to be globally. Using localStorage
  // here was the root cause of a real, confusing bug: starting a new
  // campaign in one tab made that thread "most recent", so any OTHER tab
  // that reloaded jumped straight to it (see the mount effect below),
  // making it look like the same generation was happening in both tabs.
  const ACTIVE_THREAD_SESSION_KEY = 'uri_campaigns_active_thread_id';

  const selectThreadId = (id: string | null) => {
    activeThreadRef.current = id;
    setActiveThreadId(id);
    try {
      if (id) sessionStorage.setItem(ACTIVE_THREAD_SESSION_KEY, id);
      else sessionStorage.removeItem(ACTIVE_THREAD_SESSION_KEY);
    } catch {
      /* private browsing / storage disabled — this tab just won't remember across a reload */
    }
  };

  const refreshThreads = useCallback(async () => {
    setThreads(await CampaignService.listThreads());
  }, []);

  // A thread must exist before the first message is saved against it — created lazily so
  // '+ New' and a plain first message both work without leaving empty threads lying around.
  const ensureThread = async (): Promise<string> => {
    if (activeThreadRef.current) return activeThreadRef.current;
    const t = await CampaignService.createThread();
    selectThreadId(t.thread_id);
    setThreads((prev) => [t, ...prev]);
    return t.thread_id;
  };

  // Open a thread: load its saved messages into the chat, oldest first, after the greeting.
  // Returns the rebuilt brief — callers that need to act on it immediately (the video
  // hand-off resume below) can't rely on reading `briefSoFar` right after awaiting this:
  // that state update from setBriefSoFar hasn't flushed yet, so continueWithSource would
  // still see whatever briefSoFar was BEFORE this call (empty, on a fresh mount) via its
  // stale closure — silently no-opping since it bails out on an empty brief.
  const openThread = useCallback(async (threadId: string): Promise<string> => {
    selectThreadId(threadId);
    setMedia(null);
    setCarouselExtraUrls([]);
    setBriefSoFar('');
    lastCreativeRef.current = '';
    creativeChoiceRef.current = null;
    chosenVariantRef.current = null;
    ownAudienceRef.current = null;
    preferredPlatformRef.current = '';
    setPreferredPlatformUi('');
    // A fresh conversation starts with NO objective chosen. Carrying the
    // last one over launches a campaign against a goal nobody picked for it.
    setObjective('');
    objectiveRef.current = '';
    setMessages([makeGreeting()]);
    let rebuiltBrief = '';
    try {
      const saved = await CampaignService.getThreadHistory(threadId);
      if (saved.length) {
        // Carry the last plan's image forward so a refinement after reopening reuses it.
        const lastWithImage = [...saved].reverse().find((s) => s.result?.creative?.image_url);
        if (lastWithImage?.result?.creative?.image_url)
          lastCreativeRef.current = lastWithImage.result.creative.image_url;
        setMessages([
          makeGreeting(),
          ...saved.map(
            (s): ChatMsg =>
              s.kind === 'result'
                ? { id: s.message_id, role: 'jane', kind: 'result', result: s.result as LaunchFromMessageResult }
                : s.role === 'user'
                  ? { id: s.message_id, role: 'user', text: s.text }
                  : { id: s.message_id, role: 'jane', kind: 'text', text: s.text }
          ),
        ]);
        // Rebuild the accumulated brief the same way send() does — user turns since the
        // last resolved plan/launch — so a follow-up carries the full picture.
        // Only a real launch ends a campaign's brief; a shown plan does not (refinements
        // can still follow), so accumulate user turns since the last LAUNCH, not the last plan.
        const lastResolved = saved.map((s) => s.kind === 'result' && s.result?.stage === 'launched').lastIndexOf(true);
        const sinceResolved = saved.slice(lastResolved + 1).filter((s) => s.role === 'user');
        if (sinceResolved.length) {
          rebuiltBrief = sinceResolved.map((s) => s.text).join('. ');
          setBriefSoFar(rebuiltBrief);
        }
      }
    } catch {
      /* couldn't load — just the greeting */
    }
    return rebuiltBrief;
  }, []);

  // '+ New' — start a fresh campaign thread and a clean chat.
  const startNewThread = async () => {
    setMedia(null);
    setCarouselExtraUrls([]);
    setBriefSoFar('');
    lastCreativeRef.current = '';
    creativeChoiceRef.current = null;
    chosenVariantRef.current = null;
    ownAudienceRef.current = null;
    preferredPlatformRef.current = '';
    setPreferredPlatformUi('');
    // A fresh conversation starts with NO objective chosen. Carrying the
    // last one over launches a campaign against a goal nobody picked for it.
    setObjective('');
    objectiveRef.current = '';
    setMessages([makeGreeting()]);
    try {
      const t = await CampaignService.createThread();
      selectThreadId(t.thread_id);
      setThreads((prev) => [t, ...prev]);
    } catch {
      selectThreadId(null);
    }
  };

  // Duplicate a launched campaign into a fresh draft thread, then auto-send its rebuilt
  // brief so Jane re-plans it — the user just tweaks and relaunches.
  const duplicateThread = async (threadId: string) => {
    try {
      const { thread, seed_message } = await CampaignService.duplicateThread(threadId);
      selectThreadId(thread.thread_id);
      setThreads((prev) => [thread, ...prev]);
      setMedia(null);
      setCarouselExtraUrls([]);
      setBriefSoFar('');
      chosenVariantRef.current = null;
      ownAudienceRef.current = null;
      preferredPlatformRef.current = '';
      setPreferredPlatformUi('');
      // A fresh conversation starts with NO objective chosen. Carrying the
      // last one over launches a campaign against a goal nobody picked for it.
      setObjective('');
      objectiveRef.current = '';
      setMessages([makeGreeting()]);
      await send(seed_message);
    } catch (e) {
      ToastService.showToast(extractErrorMessage(e, 'Could not duplicate that campaign.'), ToastTypeEnum.Error);
    }
  };

  // Remove a conversation from the rail. Never touches the actual launched campaign
  // (that stays in 'Campaign Manager' regardless) — this only clears chat clutter.
  const deleteThread = async (threadId: string) => {
    try {
      await CampaignService.deleteThread(threadId);
      setThreads((prev) => prev.filter((t) => t.thread_id !== threadId));
      if (activeThreadRef.current === threadId) {
        selectThreadId(null);
        setMedia(null);
        setCarouselExtraUrls([]);
        setBriefSoFar('');
        lastCreativeRef.current = '';
        creativeChoiceRef.current = null;
        chosenVariantRef.current = null;
        ownAudienceRef.current = null;
        preferredPlatformRef.current = '';
        setPreferredPlatformUi('');
        // A fresh conversation starts with NO objective chosen. Carrying the
        // last one over launches a campaign against a goal nobody picked for it.
        setObjective('');
        objectiveRef.current = '';
        setMessages([makeGreeting()]);
      }
    } catch (e) {
      ToastService.showToast(extractErrorMessage(e, 'Could not delete that conversation.'), ToastTypeEnum.Error);
    }
  };

  // Settling a Squad checkout.
  //
  // Two ways in, and the second is the one that matters: Squad's callback returns here
  // with ?reference=<ref> on a clean payment, but when their own checkout breaks the
  // user never gets back here at all. Live-confirmed 2026-09-09: Squad's ValidateOTP
  // returned 504 on a card payment that had ALREADY succeeded — charged, receipted,
  // webhook delivered — and their popup showed "Payment Failed". The customer saw a
  // failure for money they had genuinely paid, and nothing on our side ever ran.
  //
  // So the reference is persisted before the redirect and settled from storage on the
  // next load too. We own the reference, so we can always ask Squad the truth rather
  // than relaying their popup's wrong answer.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('reference');
    const pending = readPendingTopup();
    const reference = fromUrl || pending?.reference;
    if (!reference) return;
    if (fromUrl) {
      // Strip the ref from the URL so a refresh doesn't re-verify.
      window.history.replaceState({}, document.title, window.location.pathname + '?tab=campaigns');
    }
    (async () => {
      // A payment can be genuinely in flight for a few seconds (3DS, or Squad's
      // webhook still landing), so an inconclusive answer is retried rather than
      // reported as a failure.
      let status = '';
      for (const waitMs of [0, 2000, 4000, 6000]) {
        if (waitMs) await new Promise((r) => setTimeout(r, waitMs));
        try {
          status = (await CampaignService.verifyTopup(reference)).status;
        } catch {
          status = 'pending';
        }
        if (status === 'completed' || status === 'failed') break;
      }

      if (status === 'completed') {
        clearPendingTopup();
        ToastService.showToast('Wallet topped up successfully.', ToastTypeEnum.Success);
      } else if (status === 'failed') {
        clearPendingTopup();
        ToastService.showToast('That payment did not go through — you were not charged.', ToastTypeEnum.Error);
      } else {
        // Still unknown. KEEP the pending reference so the next visit settles it,
        // and never tell someone their payment failed when we don't know that.
        ToastService.showToast(
          "We're still confirming that payment. If you were charged it'll appear here shortly — don't pay again.",
          ToastTypeEnum.Warning
        );
      }
      if (fromUrl) setTab('wallet');
      loadWallet();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Picking an objective has to MOVE THE CONVERSATION ON.
   *
   * It used to only tint a card: the client chose Awareness, nothing happened, and the
   * picker sat there looking broken while they wondered what to do next. The choice is
   * an answer to Jane's question, so it reads back as one — their pick as a message,
   * Jane acknowledging it and asking the next thing.
   *
   * No API call: Jane cannot plan anything until she knows WHAT is being promoted, and
   * the objective rides along on that request when it comes. */
  const pickObjective = (value: string, label: string, blurb: string, caveat: string) => {
    setObjective(value);
    objectiveRef.current = value;
    setObjectiveLabels((prev) => ({ ...prev, [value]: label }));
    // The caveat goes in JANE'S REPLY, not on the card. It used to render only on the
    // selected card, and once picking started advancing the conversation the card
    // vanished the instant it was chosen — so the one warning that changes what a
    // client should expect ("optimises for taps, not confirmed purchases") became
    // unreachable. Here it is read at the moment of choosing and stays in the thread.
    const caveatLine = caveat ? ` One thing worth knowing: ${caveat}` : '';
    setMessages((m) => [
      ...m,
      { id: uid(), role: 'user', text: label },
      {
        id: uid(),
        role: 'jane',
        kind: 'text',
        text:
          `${label} it is — ${blurb.replace(/\.$/, '')}.${caveatLine} ` +
          'So, what are you promoting? Tell me what it is and roughly what you want to spend.',
      },
    ]);
  };

  const send = async (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || busy) return;
    if (override == null) setInput('');
    const attachedMedia = media;
    const carouselImageUrls =
      attachedMedia?.source === 'upload' && !attachedMedia.isVideo && carouselExtraUrls.length > 0
        ? [attachedMedia.url, ...carouselExtraUrls]
        : [];
    // The backend parses each call fresh, with no memory of earlier turns — so a
    // follow-up like "use this draft" (no budget) would otherwise loop forever
    // asking for the same thing. Send the whole brief-so-far each time so Jane
    // has the full picture; it resets once a campaign actually launches.
    const combinedMessage = briefSoFar ? `${briefSoFar}. ${text}` : text;
    setBusy(true);
    const threadId = await ensureThread();
    const userMsg: ChatMsg = { id: uid(), role: 'user', text };
    setMessages((m) => [...m, userMsg]);
    saveMsg(userMsg);
    try {
      const result = await CampaignService.planFromMessage({
        ...platformFields(),
        ...(objectiveRef.current ? { objective: objectiveRef.current } : {}),
        ...(carouselImageUrls.length >= 2 ? { carousel_image_urls: carouselImageUrls } : {}),
        message: combinedMessage,
        thread_id: threadId,
        // Keep the already-chosen audience attached to every follow-up, so typing a
        // reply refines THIS campaign instead of re-opening the audience question.
        ...(chosenVariantRef.current
          ? {
              selected_plan_variant: chosenVariantRef.current.variant,
              variant_group_id: chosenVariantRef.current.variantGroupId,
            }
          : {}),
        // Same reason as the variant above: the client's own audience IS their answer
        // to the picker, so it has to ride along or the backend re-asks.
        ...(ownAudienceRef.current ? { target_audience: ownAudienceRef.current } : {}),
        ...(attachedMedia?.source === 'upload'
          ? {
              creative_source: 'upload',
              reference_image_url: attachedMedia.url,
              is_video: attachedMedia.isVideo,
              asset_attestation: attachedMedia.assetAttestation,
              ...provenanceFields(attachedMedia),
            }
          : attachedMedia?.source === 'draft'
            ? { creative_source: 'draft', draft_id: attachedMedia.draftId }
            : // No media attached. If a plan already produced an image, this is a refinement →
              // reuse it (no regen/credit). Else honor an already-picked source. Else ASK (Jane
              // offers upload / past post / generate) instead of silently auto-generating.
              lastCreativeRef.current
              ? { reuse_image_url: lastCreativeRef.current }
              : { creative_source: creativeChoiceRef.current ?? ('ask' as const) }),
      });
      const resultMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'result', result };
      setMessages((m) => [...m, resultMsg]);
      saveMsg(resultMsg);
      if (result.creative?.image_url) lastCreativeRef.current = result.creative.image_url;
      // Keep the accumulated brief through the WHOLE campaign — including after a plan is
      // shown — so a follow-up like "target lagos and abuja" refines THIS campaign instead
      // of being parsed with no context (which made Jane re-ask the objective and drop the
      // geo). Only a real launch (or "+ New") starts a fresh brief.
      setBriefSoFar(combinedMessage);
      refreshThreads(); // title/status/preview may have changed
    } catch (e) {
      // Show the backend's message as-is — it's already a full, user-friendly
      // sentence (e.g. the "we're experiencing some difficulties, try again later"
      // shown when the AI is unreachable). No "Sorry," prefix, which read awkwardly
      // in front of a complete sentence.
      const msg = extractErrorMessage(e, "We're experiencing some difficulties — please try again in a little while.");
      const errMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'text', text: msg };
      setMessages((m) => [...m, errMsg]);
      saveMsg(errMsg);
    } finally {
      setBusy(false);
    }
  };

  // Same brief, run independently on every platform the client checked — each its
  // own single-platform plan/launch through the exact pipeline send() already uses
  // one platform at a time, just fired in parallel with an even budget split and a
  // shared campaign_group_id tying the siblings together. No new backend behaviour:
  // creative generation, launch, billing and the adapters are untouched — only
  // budget_ngn_override/days_override/campaign_group_id are new, additive fields.
  const sendMultiPlatform = async () => {
    const text = input.trim();
    if (!text || busy) return;
    const platforms = Array.from(selectedPlatformsMulti);
    if (platforms.length < 2) {
      ToastService.showToast('Pick at least 2 platforms to run this on.', ToastTypeEnum.Error);
      return;
    }
    const totalBudget = Number(multiTotalBudget);
    const days = Number(multiDays);
    if (!totalBudget || totalBudget <= 0) {
      ToastService.showToast('Enter a total budget to split across the platforms.', ToastTypeEnum.Error);
      return;
    }
    if (!days || days <= 0) {
      ToastService.showToast('Enter how many days this should run.', ToastTypeEnum.Error);
      return;
    }
    const perPlatformBudget = totalBudget / platforms.length;

    setInput('');
    const attachedMedia = media;
    const carouselImageUrls =
      attachedMedia?.source === 'upload' && !attachedMedia.isVideo && carouselExtraUrls.length > 0
        ? [attachedMedia.url, ...carouselExtraUrls]
        : [];
    const combinedMessage = briefSoFar ? `${briefSoFar}. ${text}` : text;
    setBusy(true);
    const threadId = await ensureThread();
    const userMsg: ChatMsg = { id: uid(), role: 'user', text };
    setMessages((m) => [...m, userMsg]);
    saveMsg(userMsg);

    const campaignGroupId = uid();
    const sharedFields = (platform: 'meta' | 'tiktok' | 'google') => ({
      preferred_platform: platform,
      ...(platform === 'google' ? { google_placement: googlePlacementRef.current } : {}),
      ...(objectiveRef.current ? { objective: objectiveRef.current } : {}),
      ...(carouselImageUrls.length >= 2 ? { carousel_image_urls: carouselImageUrls } : {}),
      message: combinedMessage,
      thread_id: threadId,
      budget_ngn_override: perPlatformBudget,
      days_override: days,
      campaign_group_id: campaignGroupId,
      ...(chosenVariantRef.current
        ? {
            selected_plan_variant: chosenVariantRef.current.variant,
            variant_group_id: chosenVariantRef.current.variantGroupId,
          }
        : {}),
      ...(ownAudienceRef.current ? { target_audience: ownAudienceRef.current } : {}),
      ...(attachedMedia?.source === 'upload'
        ? {
            creative_source: 'upload' as const,
            reference_image_url: attachedMedia.url,
            is_video: attachedMedia.isVideo,
            asset_attestation: attachedMedia.assetAttestation,
            ...provenanceFields(attachedMedia),
          }
        : attachedMedia?.source === 'draft'
          ? { creative_source: 'draft' as const, draft_id: attachedMedia.draftId }
          : lastCreativeRef.current
            ? { reuse_image_url: lastCreativeRef.current }
            : { creative_source: creativeChoiceRef.current ?? ('ask' as const) }),
    });

    const introMsg: ChatMsg = {
      id: uid(),
      role: 'jane',
      kind: 'text',
      text: `Here's a plan for each platform — ₦${perPlatformBudget.toLocaleString()} each, ${days} day${days === 1 ? '' : 's'}:`,
    };
    setMessages((m) => [...m, introMsg]);
    saveMsg(introMsg);

    const outcomes = await Promise.allSettled(platforms.map((p) => CampaignService.planFromMessage(sharedFields(p))));
    outcomes.forEach((outcome, i) => {
      const platform = platforms[i];
      if (outcome.status === 'fulfilled') {
        const result = outcome.value;
        const resultMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'result', result };
        setMessages((m) => [...m, resultMsg]);
        saveMsg(resultMsg);
        if (result.creative?.image_url) lastCreativeRef.current = result.creative.image_url;
      } else {
        const msg = extractErrorMessage(
          outcome.reason,
          "We're experiencing some difficulties — please try again in a little while."
        );
        const errMsg: ChatMsg = {
          id: uid(),
          role: 'jane',
          kind: 'text',
          text: `${platformChoice(platform).label}: ${msg}`,
        };
        setMessages((m) => [...m, errMsg]);
        saveMsg(errMsg);
      }
    });

    setBriefSoFar(combinedMessage);
    refreshThreads();
    setBusy(false);
  };

  // Answer the need_whatsapp step: send the brand's WhatsApp number (stored server-side
  // for reuse) and continue building the plan. Kept separate from send() because the
  // number is a distinct field, not another line of the campaign brief.
  const submitWhatsapp = async (number: string) => {
    const clean = number.trim();
    if (!clean || busy) return;
    setBusy(true);
    const threadId = await ensureThread();
    const userMsg: ChatMsg = { id: uid(), role: 'user', text: clean };
    setMessages((m) => [...m, userMsg]);
    saveMsg(userMsg);
    try {
      const attachedMedia = media;
      const carouselImageUrls =
        attachedMedia?.source === 'upload' && !attachedMedia.isVideo && carouselExtraUrls.length > 0
          ? [attachedMedia.url, ...carouselExtraUrls]
          : [];
      const result = await CampaignService.planFromMessage({
        ...platformFields(),
        ...(objectiveRef.current ? { objective: objectiveRef.current } : {}),
        ...(carouselImageUrls.length >= 2 ? { carousel_image_urls: carouselImageUrls } : {}),
        message: briefSoFar || clean,
        whatsapp_number: clean,
        thread_id: threadId,
        ...(ownAudienceRef.current ? { target_audience: ownAudienceRef.current } : {}),
        ...(attachedMedia?.source === 'upload'
          ? {
              creative_source: 'upload',
              reference_image_url: attachedMedia.url,
              is_video: attachedMedia.isVideo,
              asset_attestation: attachedMedia.assetAttestation,
              ...provenanceFields(attachedMedia),
            }
          : attachedMedia?.source === 'draft'
            ? { creative_source: 'draft', draft_id: attachedMedia.draftId }
            : {}),
      });
      const resultMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'result', result };
      setMessages((m) => [...m, resultMsg]);
      saveMsg(resultMsg);
      if (result.creative?.image_url) lastCreativeRef.current = result.creative.image_url;
      // Keep the brief (the campaign context) intact — a plan isn't the end of the
      // conversation, refinements can still follow. Only a launch/​+New resets it.
      refreshThreads();
    } catch (e) {
      const msg = extractErrorMessage(e, "We're experiencing some difficulties — please try again in a little while.");
      const errMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'text', text: msg };
      setMessages((m) => [...m, errMsg]);
      saveMsg(errMsg);
    } finally {
      setBusy(false);
    }
  };

  // Answer a meta_connection_ads_no_whatsapp prompt: save the brand's WhatsApp number,
  // then re-run the SAME brief — no new user bubble, so this reads as "progress not
  // restart," rather than answering a fresh question.
  const submitMetaConnectionWhatsapp = async (number: string) => {
    const clean = number.trim();
    if (!clean || busy || !briefSoFar) return;
    setBusy(true);
    try {
      // Saves to the brand's own settings — the SAME place the launch path reads the
      // number from (resolve_ads_page_for_launch -> get_brand_whatsapp). This used to
      // call setMetaConnectionWhatsapp, which writes to the per-brand Meta *connection*
      // row; since every brand now launches from URI's shared Page, most brands have no
      // such row, so saving here just 409'd with meta_connection_none and the number
      // never reached the launch at all. Live-reported.
      await CampaignService.setWhatsapp(clean);
      // Same media-drop bug as continueWithOwnAudience/continueWithDestination/
      // continueWithVariants below (confirmed live 2026-09-17) — this omitted
      // media entirely, so a video attached before hitting this prompt vanished.
      const attachedMedia = media;
      const carouselImageUrls =
        attachedMedia?.source === 'upload' && !attachedMedia.isVideo && carouselExtraUrls.length > 0
          ? [attachedMedia.url, ...carouselExtraUrls]
          : [];
      const result = await CampaignService.planFromMessage({
        ...platformFields(),
        ...(objectiveRef.current ? { objective: objectiveRef.current } : {}),
        ...(carouselImageUrls.length >= 2 ? { carousel_image_urls: carouselImageUrls } : {}),
        message: briefSoFar,
        thread_id: activeThreadRef.current ?? undefined,
        ...(ownAudienceRef.current ? { target_audience: ownAudienceRef.current } : {}),
        ...(attachedMedia?.source === 'upload'
          ? {
              creative_source: 'upload',
              reference_image_url: attachedMedia.url,
              is_video: attachedMedia.isVideo,
              asset_attestation: attachedMedia.assetAttestation,
              ...provenanceFields(attachedMedia),
            }
          : attachedMedia?.source === 'draft'
            ? { creative_source: 'draft', draft_id: attachedMedia.draftId }
            : lastCreativeRef.current
              ? { reuse_image_url: lastCreativeRef.current }
              : {}),
      });
      const resultMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'result', result };
      setMessages((m) => [...m, resultMsg]);
      saveMsg(resultMsg);
      refreshThreads();
    } catch (e) {
      const msg = extractErrorMessage(e, "That number didn't save — please try again.");
      const errMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'text', text: msg };
      setMessages((m) => [...m, errMsg]);
      saveMsg(errMsg);
    } finally {
      setBusy(false);
    }
  };

  // Continue building the plan once the user picks how to source the image from the
  // choose-creative-source card. Reuses the accumulated brief (no new user bubble) and
  // re-runs the plan with a concrete source, so the image/caption step finally runs.
  //
  // Multi-Plan Audience Variants: if pendingVariantsRef is set — the user picked one
  // or more audience variants and this source choice is answering "how should Jane
  // make the image for them" — fan out to ONE independent build PER pending variant
  // using this same chosen source (spec §7 "one creative per plan"), instead of a
  // single call. Live-caught 2026-08-04: continueWithVariants used to skip this
  // ask entirely and silently auto-generate, dropping the upload/draft choice.
  // The actual generation call — always the SAME request shape whether it
  // was reached straight (no format to choose from) or after the user
  // resolved a style_choice step. formatOverride, once given, rides on
  // EVERY variant's request exactly as typed — never silently dropped for
  // a later variant in the same fan-out.
  const runGeneration = async (choice: ContinueChoice, briefOverride?: string, formatOverride?: string) => {
    const brief = briefOverride ?? briefSoFar;
    if (busy || !brief) return;
    creativeChoiceRef.current = choice.creative_source;
    const pendingVariants = pendingVariantsRef.current;
    pendingVariantsRef.current = null;
    setBusy(true);
    try {
      const variants = pendingVariants ? pendingVariants.variants : [null];
      for (const variant of variants) {
        const result = await CampaignService.planFromMessage({
          ...platformFields(),
          ...(objectiveRef.current ? { objective: objectiveRef.current } : {}),
          message: brief,
          thread_id: activeThreadRef.current ?? undefined,
          ...(variant ? { selected_plan_variant: variant, variant_group_id: pendingVariants!.variantGroupId } : {}),
          // Live-reported loop: without this, answering the image-source question threw
          // away a typed audience, so the backend regenerated the whole variant set and
          // put the plan picker back up — the same failure the destination answer had.
          ...(ownAudienceRef.current ? { target_audience: ownAudienceRef.current } : {}),
          ...choice,
          ...(formatOverride ? { vsg01_format_id: formatOverride } : {}),
        });
        const resultMsg: ChatMsg = {
          id: uid(),
          role: 'jane',
          kind: 'result',
          result,
          // Honest disclosure, not a silent swap: if the user picked a specific
          // format and what actually rendered is something else (its own content
          // step failed — e.g. no real quote for Review Card — and generation
          // fell through to the next-ranked format), say so on the result rather
          // than letting a generic "Style: X" line look like nothing happened.
          formatFallbackFrom:
            formatOverride && result.creative?.vsg01_format_id && result.creative.vsg01_format_id !== formatOverride
              ? formatOverride
              : undefined,
        };
        setMessages((m) => [...m, resultMsg]);
        saveMsg(resultMsg);
        // Remember the produced image so later typed refinements reuse it (no regen/credit).
        if (result.creative?.image_url) lastCreativeRef.current = result.creative.image_url;
      }
      refreshThreads();
    } catch (e) {
      const msg = extractErrorMessage(e, "We're experiencing some difficulties — please try again in a little while.");
      const errMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'text', text: msg };
      setMessages((m) => [...m, errMsg]);
      saveMsg(errMsg);
    } finally {
      setBusy(false);
    }
  };

  // The real entry point for "generate an ad": computes what format Jane
  // would suggest BEFORE anything is generated, and — when there's a real
  // suggestion to show — pauses on a style_choice step instead of firing
  // generation immediately. The user either confirms it or picks a listed
  // alternative; either way runGeneration only ever fires once a format
  // choice (possibly "none, just use your best judgement") is actually
  // settled, mirroring how choose_plan_variant already pauses this same
  // chat for an audience pick before building anything.
  const continueWithSource = async (choice: ContinueChoice, briefOverride?: string) => {
    const brief = briefOverride ?? briefSoFar;
    if (busy || !brief) return;
    const isVideo = choice.creative_source === 'upload' && choice.is_video;
    const assetAttestation = 'asset_attestation' in choice ? choice.asset_attestation : undefined;
    // Testing several ideas: each gets its own visual structure, so there's no one style to pick.
    if (choice.creative_source === 'generate' && (choice.concepts ?? 1) > 1) {
      await runGeneration(choice, briefOverride);
      return;
    }
    if (choice.creative_source === 'draft' || choice.creative_source === 'upload') {
      // Nothing is being DESIGNED on these paths, so there is no style to choose.
      // "Upload my own" means use the photo the user gave us — offering a visual
      // style there implies Jane will redraw it, and picking one would replace the
      // very image they chose to upload.
      //
      // "Use my product photo" (recomposite) is deliberately NOT here: that path
      // keeps the real product and builds a new scene around it, so the style
      // genuinely applies.
      await runGeneration(choice, briefOverride);
      return;
    }
    setBusy(true);
    const adSuggestion = await CampaignService.suggestAdFormat({
      asset_attestation: assetAttestation,
      recomposite: choice.creative_source === 'recomposite',
      is_video: isVideo,
      description: brief,
    }).catch(() => ({ suggested: null, alternatives: [] }));
    setBusy(false);

    if (!adSuggestion.suggested) {
      await runGeneration(choice, briefOverride);
      return;
    }
    const choiceMsg: ChatMsg = {
      id: uid(),
      role: 'jane',
      kind: 'style_choice',
      suggested: adSuggestion.suggested,
      alternatives: adSuggestion.alternatives,
      sourceChoice: choice,
      briefOverride,
    };
    setMessages((m) => [...m, choiceMsg]);
  };

  // Called once the user resolves a style_choice step — either its "Use this
  // style" button (formatId = the suggestion's own id) or picking a listed
  // alternative. Marks the step resolved (so its UI stops offering choices —
  // it's history now, like a stale plan card) and fires the real generation
  // with that format forced.
  const resolveStyleChoice = (msgId: string, formatId: string) => {
    setMessages((m) =>
      m.map((msg) =>
        msg.role === 'jane' && msg.kind === 'style_choice' && msg.id === msgId ? { ...msg, resolved: formatId } : msg
      )
    );
    const msg = messagesRef.current.find((m) => m.id === msgId);
    if (msg && msg.role === 'jane' && msg.kind === 'style_choice') {
      runGeneration(msg.sourceChoice, msg.briefOverride, formatId);
    }
  };

  // Answer a choose_destination prompt: tell the backend where this ad should send
  // people, then re-run the SAME brief — no new user bubble, so this reads as
  // "progress not restart". The backend saves the answer as the brand's destination,
  // so every later call in this build (and the next campaign) resolves it from storage
  // and the picker doesn't reappear.
  const continueWithDestination = async (answer: {
    destination_type: string;
    destination_value: string;
    destination_cta: string;
  }) => {
    if (busy || !briefSoFar) return;
    setBusy(true);
    // Same media-drop bug as continueWithOwnAudience/submitMetaConnectionWhatsapp/
    // continueWithVariants (confirmed live 2026-09-17) — this hardcoded
    // creative_source: 'ask' unconditionally, so an already-attached video/image
    // vanished the moment the user answered the destination question.
    const attachedMedia = media;
    const carouselImageUrls =
      attachedMedia?.source === 'upload' && !attachedMedia.isVideo && carouselExtraUrls.length > 0
        ? [attachedMedia.url, ...carouselExtraUrls]
        : [];
    try {
      const result = await CampaignService.planFromMessage({
        ...platformFields(),
        ...(objectiveRef.current ? { objective: objectiveRef.current } : {}),
        ...(carouselImageUrls.length >= 2 ? { carousel_image_urls: carouselImageUrls } : {}),
        message: briefSoFar,
        thread_id: activeThreadRef.current ?? undefined,
        ...(attachedMedia?.source === 'upload'
          ? {
              creative_source: 'upload',
              reference_image_url: attachedMedia.url,
              is_video: attachedMedia.isVideo,
              asset_attestation: attachedMedia.assetAttestation,
              ...provenanceFields(attachedMedia),
            }
          : attachedMedia?.source === 'draft'
            ? { creative_source: 'draft', draft_id: attachedMedia.draftId }
            : lastCreativeRef.current
              ? { reuse_image_url: lastCreativeRef.current }
              : { creative_source: 'ask' as const }),
        // Carry the audience choice, exactly as continueWithSource does — without it
        // the backend has no way to know one was made and regenerates the whole
        // variant set, dropping the user back to "pick an audience".
        ...(chosenVariantRef.current
          ? {
              selected_plan_variant: chosenVariantRef.current.variant,
              variant_group_id: chosenVariantRef.current.variantGroupId,
            }
          : {}),
        // Same reason as the variant above: the client's own audience IS their answer
        // to the picker, so it has to ride along or the backend re-asks.
        ...(ownAudienceRef.current ? { target_audience: ownAudienceRef.current } : {}),
        ...answer,
      } as Parameters<typeof CampaignService.planFromMessage>[0]);
      const resultMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'result', result };
      setMessages((m) => [...m, resultMsg]);
      saveMsg(resultMsg);
      refreshThreads();
    } catch (e) {
      const msg = extractErrorMessage(e, "That didn't save — please try again.");
      const errMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'text', text: msg };
      setMessages((m) => [...m, errMsg]);
      saveMsg(errMsg);
    } finally {
      setBusy(false);
    }
  };

  // Multi-Plan Audience Variants — the client picked one or more ranked audience
  // strategies from a choose_plan_variant card set. Ask how to source the image for
  // them, same as every other path gets (upload / past post / let Jane generate) —
  // continueWithSource fans this one choice out to every pending variant once the
  // user answers.
  const continueWithVariants = async (variants: PlanVariant[], variantGroupId: string) => {
    if (busy || !briefSoFar || variants.length === 0) return;
    pendingVariantsRef.current = { variants, variantGroupId };
    // Picking a card and typing an audience are competing answers to one question —
    // only ownAudienceRef is about that choice. Confirmed live (2026-09-17): an
    // earlier blind find-and-replace across every ownAudienceRef.current = null
    // site also inserted a preferredPlatformRef reset HERE, which has nothing to
    // do with audience-vs-card — it silently wiped the TikTok choice the instant
    // the user picked a plan card, so the very next call (the one that actually
    // builds the creative) went out with no platform preference and Jane silently
    // fell back to Meta.
    ownAudienceRef.current = null;
    // Remember the choice for the REST of the campaign, so a typed reply after this
    // point never drops back to "pick an audience" (see chosenVariantRef above).
    chosenVariantRef.current = { variant: variants[0], variantGroupId };
    setBusy(true);
    // Same media-drop bug as the other call sites (confirmed live 2026-09-17) —
    // creative_source was hardcoded 'ask' here too, so has_video (and TikTok's
    // requirement for it) got evaluated against nothing even with a video already
    // attached.
    const attachedMedia = media;
    const carouselImageUrls =
      attachedMedia?.source === 'upload' && !attachedMedia.isVideo && carouselExtraUrls.length > 0
        ? [attachedMedia.url, ...carouselExtraUrls]
        : [];
    try {
      // Live-reported bug: this call omitted selected_plan_variant entirely, so the
      // backend had no way to know a choice had already been made — it just
      // regenerated a fresh set of audience variants again instead of asking about
      // the image source, making "Build this ad" look like it did nothing but repeat
      // the original message. Only the FIRST selected variant is needed here (just
      // to signal "a choice was made" and skip regeneration) — continueWithSource
      // below still builds each pending variant with its own correct data.
      const result = await CampaignService.planFromMessage({
        ...platformFields(),
        ...(objectiveRef.current ? { objective: objectiveRef.current } : {}),
        ...(carouselImageUrls.length >= 2 ? { carousel_image_urls: carouselImageUrls } : {}),
        message: briefSoFar,
        thread_id: activeThreadRef.current ?? undefined,
        ...(attachedMedia?.source === 'upload'
          ? {
              creative_source: 'upload',
              reference_image_url: attachedMedia.url,
              is_video: attachedMedia.isVideo,
              asset_attestation: attachedMedia.assetAttestation,
              ...provenanceFields(attachedMedia),
            }
          : attachedMedia?.source === 'draft'
            ? { creative_source: 'draft', draft_id: attachedMedia.draftId }
            : lastCreativeRef.current
              ? { reuse_image_url: lastCreativeRef.current }
              : { creative_source: 'ask' as const }),
        selected_plan_variant: variants[0],
        variant_group_id: variantGroupId,
      });
      const resultMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'result', result };
      setMessages((m) => [...m, resultMsg]);
      saveMsg(resultMsg);
    } catch (e) {
      pendingVariantsRef.current = null;
      const msg = extractErrorMessage(e, "We're experiencing some difficulties — please try again in a little while.");
      const errMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'text', text: msg };
      setMessages((m) => [...m, errMsg]);
      saveMsg(errMsg);
    } finally {
      setBusy(false);
    }
  };

  // "None of these — describe your own audience": the client knows their customers
  // better than any generated variant does. Same shape as continueWithVariants, but the
  // choice is their sentence rather than a card — the backend treats it as having
  // chosen (so the picker isn't re-presented) and it outranks both the variants and the
  // brand profile for the Meta targeting AND the ad's own copy.
  const continueWithOwnAudience = async (text: string) => {
    const audience = text.trim();
    if (busy || !briefSoFar || !audience) return;
    ownAudienceRef.current = audience;
    // No variant was chosen, so nothing should keep claiming one was.
    chosenVariantRef.current = null;
    pendingVariantsRef.current = null;
    setBusy(true);
    // Confirmed live (2026-09-17): this always hardcoded creative_source: 'ask',
    // silently dropping any media the user had already attached in the composer
    // (the chip stays visible, but the backend never learns about it on this
    // call) — a TikTok request would then get rejected as "needs video" even
    // with a real video attached, and any campaign would lose the attachment
    // entirely. Same media-forwarding logic send() already uses.
    const attachedMedia = media;
    const carouselImageUrls =
      attachedMedia?.source === 'upload' && !attachedMedia.isVideo && carouselExtraUrls.length > 0
        ? [attachedMedia.url, ...carouselExtraUrls]
        : [];
    try {
      const result = await CampaignService.planFromMessage({
        ...platformFields(),
        ...(objectiveRef.current ? { objective: objectiveRef.current } : {}),
        ...(carouselImageUrls.length >= 2 ? { carousel_image_urls: carouselImageUrls } : {}),
        message: briefSoFar,
        thread_id: activeThreadRef.current ?? undefined,
        target_audience: audience,
        ...(attachedMedia?.source === 'upload'
          ? {
              creative_source: 'upload',
              reference_image_url: attachedMedia.url,
              is_video: attachedMedia.isVideo,
              asset_attestation: attachedMedia.assetAttestation,
              ...provenanceFields(attachedMedia),
            }
          : attachedMedia?.source === 'draft'
            ? { creative_source: 'draft', draft_id: attachedMedia.draftId }
            : lastCreativeRef.current
              ? { reuse_image_url: lastCreativeRef.current }
              : { creative_source: creativeChoiceRef.current ?? ('ask' as const) }),
      });
      const resultMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'result', result };
      setMessages((m) => [...m, resultMsg]);
      saveMsg(resultMsg);
    } catch (e) {
      ownAudienceRef.current = null;
      preferredPlatformRef.current = '';
      setPreferredPlatformUi('');
      // A fresh conversation starts with NO objective chosen. Carrying the
      // last one over launches a campaign against a goal nobody picked for it.
      setObjective('');
      objectiveRef.current = '';
      const msg = extractErrorMessage(e, "We're experiencing some difficulties — please try again in a little while.");
      const errMsg: ChatMsg = { id: uid(), role: 'jane', kind: 'text', text: msg };
      setMessages((m) => [...m, errMsg]);
      saveMsg(errMsg);
    } finally {
      setBusy(false);
    }
  };

  const handleFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    const forChoice = uploadForChoiceRef.current;
    uploadForChoiceRef.current = false;
    if (!files.length) return;

    // TikTok carousel shortcut, user-requested 2026-09-24: picking several photos
    // at once from THIS button (composer attach, not the choose-source card or a
    // recomposite request — forChoice is only set by those) builds the whole
    // carousel in one action, file[0] becoming the base photo and the rest
    // becoming slides, instead of needing a separate visit to "+ Add carousel
    // photos" for anything past the first. Runs as its own self-contained branch
    // rather than reusing the single-file logic below (attestation prompt,
    // video-quality-check) — those assume exactly one file and one decision to
    // make about it, and a carousel slide is just a photo with no such decision,
    // same reasoning handleCarouselExtraFileChosen already applies.
    //
    // Live-caught 2026-09-24: this used to also require preferredPlatformUi ===
    // 'tiktok' already being true, which meant multi-select silently did nothing
    // unless the client had clicked the "TikTok" chip before attaching photos —
    // backwards ordering. Multi-photo-select has no other meaning in this
    // composer (Meta has no multi-image concept here), so picking 2+ files is
    // itself the signal — it now selects TikTok as a side effect rather than
    // requiring it as a precondition.
    if (files.length > 1 && !forChoice) {
      if (preferredPlatformUi !== 'tiktok') setPreferredPlatform('tiktok');
      setUploadError('');
      setUploading(true);
      try {
        const results = await Promise.allSettled(files.map((f) => CampaignService.uploadMedia(f)));
        const photos: string[] = [];
        let videoSkipped = 0;
        let failed = 0;
        for (const result of results) {
          if (result.status !== 'fulfilled') {
            failed += 1;
            continue;
          }
          if (result.value.is_video) {
            videoSkipped += 1;
            continue;
          }
          photos.push(result.value.url);
        }
        if (photos.length) {
          setMedia({ source: 'upload', url: photos[0], isVideo: false, label: files[0].name });
          setCarouselExtraUrls(photos.slice(1));
        }
        const notes: string[] = [];
        if (videoSkipped > 0) notes.push(`${videoSkipped} skipped — carousel slides are photos, not video`);
        if (failed > 0) notes.push(`${failed} failed to upload`);
        if (!photos.length && !notes.length) notes.push('Upload failed, please try again');
        if (notes.length) setUploadError(notes.join('; ') + '.');
      } finally {
        setUploading(false);
      }
      return;
    }

    const file = files[0];
    if (!file) return;
    setUploadError('');
    setUploading(true);
    setDraftsOpen(false);
    try {
      const { url, is_video } = await CampaignService.uploadMedia(file);
      if (forChoice === 'recomposite') {
        // Recomposite is image-only — the content engine's product-preservation
        // pipeline has no video path.
        if (is_video) {
          setUploadError('Recompositing works with a photo, not a video — please choose an image.');
          return;
        }
        setPendingAssetAttestation({ url, forChoice: 'recomposite' });
      } else if (is_video && onRequestVideoPolish) {
        // Ask before committing to this video — Video Polish (upscale/stabilise/
        // captions) is one redirect away, and most raw phone footage benefits from
        // it. "Use as-is" below falls through to exactly what used to happen here.
        setPendingVideoQualityCheck({ file, url, forChoice: forChoice === 'upload' ? 'upload' : false });
      } else if (forChoice === 'upload' && !is_video) {
        // Came from the choose card with a real photo — ask what it actually shows
        // before continuing (a video skips straight through, same as before).
        setPendingAssetAttestation({ url, forChoice: 'upload' });
      } else if (is_video) {
        setPendingVideoWho({ url, label: file.name, forChoice: forChoice === 'upload' ? 'upload' : false });
      } else if (forChoice === 'upload') {
        await continueWithSource({ creative_source: 'upload', reference_image_url: url, is_video });
      } else if (!is_video) {
        // Attached directly in the composer (the paperclip icon), not through the
        // choose-card — ask what it actually shows before it sits on the message
        // as media, same as every other real-photo entry point in this flow.
        setPendingAssetAttestation({ url, forChoice: 'compose', label: file.name });
      } else {
        setMedia({ source: 'upload', url, isVideo: is_video, label: file.name });
      }
    } catch (err) {
      const sizeLimit = err instanceof Error && err.message.startsWith('Video must be under');
      setUploadError(sizeLimit ? (err as Error).message : 'Upload failed, please try again.');
    } finally {
      setUploading(false);
    }
  };

  // TikTok Carousel Ads — a second (third, ...) photo for the slides beyond the
  // base `media` attachment. Deliberately a plain, direct upload with none of
  // handleFileChosen's branches (recomposite/video-quality-check/attestation) —
  // a carousel slide is just a photo, no format decision to make about it.
  // Multi-select: picking several files in one dialog uploads them all in parallel
  // and adds every slide in one go, rather than repeating "+ Add carousel photo"
  // once per image. TikTok Carousel Ads cap at 35 slides total (base photo
  // included), so anything past that is dropped rather than sent to a launch that
  // would just reject it; a stray video mixed into the selection is skipped, not
  // treated as a reason to fail the whole batch — the good photos still upload.
  const handleCarouselExtraFileChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;

    const remainingSlots = Math.max(0, 35 - 1 - carouselExtraUrls.length);
    const toUpload = files.slice(0, remainingSlots);
    const dropped = files.length - toUpload.length;

    setUploadError('');
    if (!toUpload.length) {
      setUploadError("This carousel is already at TikTok's 35-photo limit.");
      return;
    }

    setCarouselUploading(true);
    try {
      const results = await Promise.allSettled(toUpload.map((file) => CampaignService.uploadMedia(file)));
      const uploaded: string[] = [];
      let videoSkipped = 0;
      let failed = 0;
      for (const result of results) {
        if (result.status !== 'fulfilled') {
          failed += 1;
          continue;
        }
        if (result.value.is_video) {
          videoSkipped += 1;
          continue;
        }
        uploaded.push(result.value.url);
      }
      if (uploaded.length) setCarouselExtraUrls((prev) => [...prev, ...uploaded]);

      const notes: string[] = [];
      if (dropped > 0) notes.push(`${dropped} skipped — TikTok carousels max out at 35 photos`);
      if (videoSkipped > 0) notes.push(`${videoSkipped} skipped — carousel slides are photos, not video`);
      if (failed > 0) notes.push(`${failed} failed to upload`);
      if (notes.length) setUploadError(notes.join('; ') + '.');
    } finally {
      setCarouselUploading(false);
    }
  };

  // Answer the "what does this photo actually show?" prompt — value is undefined
  // for "Skip", which proceeds exactly as this flow always has (no format-selection
  // attempt on the backend, the photo is just used as-is).
  const resolveAssetAttestation = async (value?: AssetAttestation) => {
    const pending = pendingAssetAttestation;
    if (!pending) return;
    setPendingAssetAttestation(null);
    if (pending.forChoice === 'recomposite') {
      await continueWithSource({
        creative_source: 'recomposite',
        reference_image_url: pending.url,
        asset_attestation: value,
      });
    } else if (pending.forChoice === 'upload') {
      await continueWithSource({
        creative_source: 'upload',
        reference_image_url: pending.url,
        is_video: false,
        asset_attestation: value,
      });
    } else {
      // Composer attach — the photo sits on the message as media; the user keeps
      // typing/sends whenever they're ready, same as the pre-existing attach flow.
      setMedia({
        source: 'upload',
        url: pending.url,
        isVideo: false,
        label: pending.label ?? 'Photo',
        assetAttestation: value,
      });
    }
  };

  // "Use as-is" on the improve-quality prompt — exactly what would have happened
  // before this feature existed.
  const dismissVideoQualityCheck = async () => {
    const pending = pendingVideoQualityCheck;
    if (!pending) return;
    setPendingVideoQualityCheck(null);
    setPendingVideoWho({ url: pending.url, label: pending.file.name, forChoice: pending.forChoice });
  };

  // "Who's in this video?" answered — carry it with the video into the plan.
  const resolveVideoWho = async (provenance?: CreativeProvenanceInput) => {
    const pending = pendingVideoWho;
    if (!pending) return;
    setPendingVideoWho(null);
    if (pending.forChoice === 'upload') {
      await continueWithSource({
        creative_source: 'upload',
        reference_image_url: pending.url,
        is_video: true,
        ...(provenance ?? {}),
      });
    } else {
      setMedia({ source: 'upload', url: pending.url, isVideo: true, label: pending.label, provenance });
    }
  };

  // "Improve it" — hand the raw file off to the parent (Video Polish needs a fresh
  // upload, not a URL) and remember which thread to come back to. The parent
  // switches pages; this component just waits for pendingResumeVideo below.
  // Live-reported bug: this component unmounts for the hand-off (a fresh
  // CampaignsPage instance mounts on return, wiping pendingVariantsRef) — if the
  // client had already picked an audience plan before uploading the video, that
  // choice was silently lost and the resumed build came back with NO
  // selected_plan_variant, which the backend reads as "nothing chosen yet" and
  // answers by generating a fresh set of plans instead of building the ad with the
  // video — pass the pending variants through explicitly so they survive the
  // remount, same as the brief already does.
  const requestVideoPolishForPending = async () => {
    const pending = pendingVideoQualityCheck;
    if (!pending || !onRequestVideoPolish) return;
    setPendingVideoQualityCheck(null);
    const threadId = await ensureThread();
    onRequestVideoPolish(pending.file, threadId, pendingVariantsRef.current ?? undefined);
  };

  // Coming back from Video Polish with a finished clip — resume the exact thread
  // it was requested from and continue exactly as a normal video upload would,
  // now that the client has actually chosen to use this result.
  useEffect(() => {
    if (!pendingResumeVideo) return;
    (async () => {
      await openThread(pendingResumeVideo.threadId);
      // openThread just reset both refs above — restore the pre-hand-off audience
      // choice, if there was one, before continueWithSource reads pendingVariantsRef.
      if (pendingResumeVideo.pendingVariants) {
        pendingVariantsRef.current = pendingResumeVideo.pendingVariants;
        chosenVariantRef.current = {
          variant: pendingResumeVideo.pendingVariants.variants[0],
          variantGroupId: pendingResumeVideo.pendingVariants.variantGroupId,
        };
      }
      // Ask who's in it, as for any upload. The plan continues once it's answered,
      // by which time openThread's brief has rendered, so no stale-brief workaround.
      setPendingVideoWho({ url: pendingResumeVideo.url, label: 'Polished video', forChoice: 'upload' });
      onResumeVideoConsumed?.();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingResumeVideo]);

  // Coming from a Listening "ad_test" card: the draft thread and its seed
  // message already exist server-side — open that exact thread and send the
  // seed, same as duplicateThread() does for a re-launched campaign, just
  // arriving from a different tab instead of a button in this one.
  useEffect(() => {
    if (!pendingResumeAdTest) return;
    (async () => {
      await openThread(pendingResumeAdTest.threadId);
      await send(pendingResumeAdTest.seedMessage);
      onResumeAdTestConsumed?.();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingResumeAdTest]);

  const openDrafts = async () => {
    setDraftsOpen((v) => !v);
    if (draftsOpen || drafts.length) return;
    setLoadingDrafts(true);
    try {
      const res = await CampaignService.listDrafts();
      setDrafts((res.drafts || []).filter((d) => d.image_url));
    } catch {
      setDrafts([]);
    } finally {
      setLoadingDrafts(false);
    }
  };

  const pickDraft = (d: DraftSummary) => {
    setMedia({ source: 'draft', url: d.image_url, isVideo: false, draftId: d.draft_id, label: d.content || 'Draft' });
    setDraftsOpen(false);
  };

  // Lets a plan-review card (still "planned") turn into a launch confirmation
  // ("launched") in place, once the user confirms and it actually goes live.
  const updateResultMessage = (id: string, result: LaunchFromMessageResult) => {
    setMessages((prev) =>
      prev.map((msg) => (msg.id === id && msg.role === 'jane' && msg.kind === 'result' ? { ...msg, result } : msg))
    );
    // Same message_id — the backend upserts, so this replaces the saved "planned"
    // row with "launched" in place rather than creating a second saved message.
    // The save is what moves the thread to "launched", so the rail is re-read
    // only once it has landed — refreshing straight away still read "planned".
    saveMsg({ id, role: 'jane', kind: 'result', result })?.then(() => {
      if (result.stage === 'launched') refreshThreads();
    });
  };

  // The newest interactive card (a 'result' choice/plan card OR a 'style_choice'
  // suggestion card) is the only live one. Everything above it is a question Jane
  // has already moved past, and a stale card's buttons must not fire — see the
  // `stale` prop below. This used to track 'result' messages only, which missed
  // a 'style_choice' message appended afterward (the result card stayed live
  // instead of retiring) and, separately, needs to have moved past by the same
  // measure once one of the transient pending prompts below opens — that's a live
  // question the message list doesn't even contain yet, but it's still newer than
  // every card above it. Live-reported: the original "how would you like to
  // handle the image?" card stayed fully clickable while "what does this photo
  // show?" opened underneath it, reading as the same options looping back.
  let lastInteractiveIndex = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg.role === 'jane' && (msg.kind === 'result' || msg.kind === 'style_choice')) {
      lastInteractiveIndex = i;
      break;
    }
  }
  const inTransientPrompt = Boolean(pendingAssetAttestation) || Boolean(pendingVideoQualityCheck);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        fontFamily: 'var(--wf, Urbanist, sans-serif)',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: isMobile ? '12px 12px 0' : '16px 24px 0',
          display: 'flex',
          alignItems: isMobile ? 'stretch' : 'center',
          flexDirection: isMobile ? 'column' : 'row',
          gap: isMobile ? 10 : 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {isMobile && tab === 'chat' && (
            <button
              onClick={() => setRailOpen(true)}
              aria-label="Open campaign threads"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 36,
                height: 36,
                flexShrink: 0,
                border: '1px solid #e0dcd9',
                borderRadius: 9,
                background: '#fff',
                color: '#555',
                cursor: 'pointer',
              }}
            >
              <span style={{ fontSize: 15, lineHeight: 1 }}>☰</span>
            </button>
          )}
          <h1 style={{ fontSize: isMobile ? 18 : 20, fontWeight: 800, color: '#1a0a12', margin: 0 }}>Campaigns</h1>
        </div>
        <div
          className={isMobile ? 'tab-scroll' : undefined}
          style={{
            marginLeft: isMobile ? undefined : 'auto',
            display: 'flex',
            gap: 4,
            background: '#f4f2f0',
            padding: 3,
            borderRadius: 10,
            ...(isMobile ? ({ overflowX: 'auto', scrollbarWidth: 'none', msOverflowStyle: 'none' } as const) : {}),
          }}
        >
          {(
            [
              ['chat', 'Create with Jane'],
              ['home', 'Home'],
              ['manage', 'Campaign Manager'],
              ['growth', 'Growth'],
              ['wallet', 'Wallet'],
              ...(isAdmin ? [['billing', 'Revenue'] as const] : []),
            ] as const
          ).map(([t, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              style={{
                padding: isMobile ? '8px 14px' : '7px 16px',
                border: 'none',
                borderRadius: 8,
                flexShrink: 0,
                whiteSpace: 'nowrap',
                background: tab === t ? '#fff' : 'transparent',
                color: tab === t ? PINK : '#888',
                fontWeight: tab === t ? 700 : 500,
                fontSize: 13,
                cursor: 'pointer',
                boxShadow: tab === t ? '0 1px 3px rgba(0,0,0,.08)' : 'none',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'chat' ? (
        <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
          <ThreadRail
            threads={threads}
            activeThreadId={activeThreadId}
            busy={busy}
            isMobile={isMobile}
            open={railOpen}
            onClose={() => setRailOpen(false)}
            onSelect={(id) => {
              openThread(id);
              setRailOpen(false);
            }}
            onNew={() => {
              startNewThread();
              setRailOpen(false);
            }}
            onDuplicate={duplicateThread}
            onDelete={deleteThread}
          />
          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
            <div ref={scrollRef} className="camp-pane" style={{ flex: 1, overflowY: 'auto', padding: '18px 24px' }}>
              {messages.map((m, i) => (
                <div key={m.id} style={{ marginBottom: 16 }}>
                  {m.role === 'user' ? (
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <div
                        style={{
                          maxWidth: 520,
                          padding: '11px 16px',
                          borderRadius: '14px 3px 14px 14px',
                          background: '#1a0a12',
                          color: '#f3d0df',
                          fontSize: 13,
                          lineHeight: 1.6,
                        }}
                      >
                        {m.text}
                      </div>
                    </div>
                  ) : m.kind === 'text' ? (
                    <JaneBubble>{m.text}</JaneBubble>
                  ) : m.kind === 'style_choice' ? (
                    <AdFormatSuggestionCard
                      suggested={m.suggested}
                      alternatives={m.alternatives}
                      resolved={m.resolved}
                      stale={inTransientPrompt || i !== lastInteractiveIndex}
                      onChoose={(formatId) => resolveStyleChoice(m.id, formatId)}
                    />
                  ) : (
                    <ResultCard
                      result={m.result}
                      adFormats={adFormats}
                      formatFallbackFrom={m.formatFallbackFrom}
                      // A question Jane already moved past is history: readable, but its
                      // buttons must not fire. Live-reported: a rejected link left TWO
                      // destination pickers on screen, the stale one still holding the bad
                      // value and still submittable. Only the newest interactive card is
                      // live — and any open transient prompt (asset attestation, video
                      // quality check) counts as newer still, even before it becomes a
                      // message of its own.
                      stale={inTransientPrompt || i !== lastInteractiveIndex}
                      // Only the one live, non-stale card can be the thing a busy
                      // request is actually about — passing it to every card would
                      // flash "Setting up…" on an already-answered one too.
                      busy={!inTransientPrompt && i === lastInteractiveIndex && busy}
                      onPickPlatform={(p) => {
                        setPreferredPlatform(p);
                        send('Use this platform instead.');
                      }}
                      onResultChange={(r) => updateResultMessage(m.id, r)}
                      onLaunched={() => {
                        // Campaign is live — this brief is done. Clear it so the next message
                        // starts a fresh campaign instead of appending to the launched one.
                        setBriefSoFar('');
                        setMedia(null);
                        setCarouselExtraUrls([]);
                        lastCreativeRef.current = '';
                        creativeChoiceRef.current = null;
                        chosenVariantRef.current = null;
                        ownAudienceRef.current = null;
                        preferredPlatformRef.current = '';
                        setPreferredPlatformUi('');
                        setGooglePlacement('search');
                        // A fresh conversation starts with NO objective chosen. Carrying the
                        // last one over launches a campaign against a goal nobody picked for it.
                        setObjective('');
                        objectiveRef.current = '';
                        loadCampaigns();
                        refreshThreads();
                      }}
                      onQuickReply={(text) => send(text)}
                      onTopUp={() => setTab('wallet')}
                      onSubmitWhatsapp={submitWhatsapp}
                      onSubmitMetaConnectionWhatsapp={submitMetaConnectionWhatsapp}
                      onChooseGenerate={() => continueWithSource({ creative_source: 'generate' })}
                      onChooseConcepts={(n) => continueWithSource({ creative_source: 'generate', concepts: n })}
                      onChooseUpload={() => {
                        uploadForChoiceRef.current = 'upload';
                        fileInputRef.current?.click();
                      }}
                      onChooseRecomposite={() => {
                        uploadForChoiceRef.current = 'recomposite';
                        fileInputRef.current?.click();
                      }}
                      onChooseDraft={(draftId) => continueWithSource({ creative_source: 'draft', draft_id: draftId })}
                      onChooseAiVideo={(url, provenance) =>
                        continueWithSource({
                          creative_source: 'upload',
                          reference_image_url: url,
                          is_video: true,
                          ...provenance,
                        })
                      }
                      creativePaths={creativePaths}
                      briefText={briefSoFar}
                      onChooseVariants={(variants, groupId) => continueWithVariants(variants, groupId)}
                      onChooseOwnAudience={(audience) => continueWithOwnAudience(audience)}
                      onChooseDestination={continueWithDestination}
                    />
                  )}
                </div>
              ))}
              {/* The objective picker REPLACES the old goal chips. Keeping both asked
                the same question twice in two different vocabularies — "Get me more
                sales" next to "Sales" — and only one of them decided anything. */}
              {messages.length === 1 && !busy && (
                <ObjectivePicker
                  selected={objective}
                  onPick={pickObjective}
                  platform={preferredPlatformUi === 'tiktok' ? 'tiktok' : 'meta'}
                />
              )}
              {busy && (
                <JaneBubble>
                  <TypingDots />
                </JaneBubble>
              )}
              {pendingVideoQualityCheck && (
                <div>
                  <JaneBubble>Want to improve this video&apos;s quality before using it?</JaneBubble>
                  <div
                    className="camp-indent"
                    style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8, marginLeft: 40 }}
                  >
                    <button
                      onClick={requestVideoPolishForPending}
                      style={{
                        background: `linear-gradient(135deg,${PINK},#8E1545)`,
                        border: 'none',
                        color: '#fff',
                        borderRadius: 12,
                        padding: '10px 14px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      ✨ Improve it
                    </button>
                    <button
                      onClick={dismissVideoQualityCheck}
                      style={{
                        background: '#fff',
                        border: `1.5px solid ${PINK}`,
                        color: PINK,
                        borderRadius: 12,
                        padding: '10px 14px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Use as-is
                    </button>
                  </div>
                </div>
              )}
              {pendingVideoWho && (
                <div>
                  <JaneBubble>Who’s in this video?</JaneBubble>
                  <div className="camp-indent" style={{ marginTop: 8, marginLeft: 40 }}>
                    <VideoWhoPrompt info={creativePaths} onAnswer={resolveVideoWho} />
                  </div>
                </div>
              )}
              {pendingAssetAttestation && (
                <div>
                  <JaneBubble>What does this photo actually show?</JaneBubble>
                  <div
                    className="camp-indent"
                    style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8, marginLeft: 40 }}
                  >
                    <button
                      onClick={() => resolveAssetAttestation('product_photo')}
                      style={{
                        background: `linear-gradient(135deg,${PINK},#8E1545)`,
                        border: 'none',
                        color: '#fff',
                        borderRadius: 12,
                        padding: '10px 14px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      📦 My real product
                    </button>
                    <button
                      onClick={() => resolveAssetAttestation('real_customer_photo')}
                      style={{
                        background: `linear-gradient(135deg,${PINK},#8E1545)`,
                        border: 'none',
                        color: '#fff',
                        borderRadius: 12,
                        padding: '10px 14px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      🙋 A real customer (I have their permission)
                    </button>
                    <button
                      onClick={() => resolveAssetAttestation('owner_photo')}
                      style={{
                        background: `linear-gradient(135deg,${PINK},#8E1545)`,
                        border: 'none',
                        color: '#fff',
                        borderRadius: 12,
                        padding: '10px 14px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      🧑🏾 Me or my team
                    </button>
                    <button
                      onClick={() => resolveAssetAttestation(undefined)}
                      style={{
                        background: '#fff',
                        border: `1.5px solid ${PINK}`,
                        color: PINK,
                        borderRadius: 12,
                        padding: '10px 14px',
                        fontSize: 13,
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      Skip
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div
              style={{
                padding: isMobile ? '10px 12px 14px' : '12px 24px 20px',
                borderTop: '1px solid #eee',
                background: '#fff',
                position: 'relative',
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm"
                // Live-caught 2026-09-24: this used to be gated on
                // preferredPlatformUi === 'tiktok', which meant the OS picker only
                // allowed multi-select if the client had already clicked the "TikTok"
                // chip BEFORE attaching photos — backwards from how people actually
                // use this (attach photos first, worry about platform after). Always
                // multiple now; handleFileChosen's own carousel-batch branch is what
                // decides what a multi-file pick MEANS (and now auto-selects TikTok
                // itself, rather than requiring it to already be chosen).
                multiple
                style={{ display: 'none' }}
                onChange={handleFileChosen}
              />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={busy || uploading}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    background: '#f6f5f3',
                    border: '1px solid #e0dcd9',
                    borderRadius: 20,
                    padding: '6px 12px',
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: '#555',
                    cursor: busy || uploading ? 'default' : 'pointer',
                  }}
                >
                  📎 {uploading ? 'Uploading…' : 'Upload photo/video'}
                </button>
                <button
                  onClick={openDrafts}
                  disabled={busy}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    background: '#f6f5f3',
                    border: '1px solid #e0dcd9',
                    borderRadius: 20,
                    padding: '6px 12px',
                    fontSize: 12.5,
                    fontWeight: 600,
                    color: '#555',
                    cursor: busy ? 'default' : 'pointer',
                  }}
                >
                  🖼 Choose from drafts
                </button>
                {media && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      background: '#fce4ec',
                      border: '1px solid #f5c2d8',
                      borderRadius: 20,
                      padding: '4px 6px 4px 4px',
                    }}
                  >
                    {media.isVideo || !media.url ? (
                      <div
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          background: '#eee',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                        }}
                      >
                        {media.isVideo ? '▶' : '🖼'}
                      </div>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={media.url}
                        alt=""
                        style={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'cover' }}
                      />
                    )}
                    <span
                      style={{
                        fontSize: 12,
                        color: PINK,
                        fontWeight: 600,
                        maxWidth: 140,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {media.source === 'draft' ? 'From drafts' : media.label}
                    </span>
                    <button
                      onClick={() => {
                        setMedia(null);
                        // Removing the base photo invalidates any carousel slides
                        // riding on it (media is reused as slide 1).
                        setCarouselExtraUrls([]);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: PINK,
                        cursor: 'pointer',
                        fontSize: 13,
                        padding: '0 4px',
                        lineHeight: 1,
                      }}
                    >
                      ×
                    </button>
                  </div>
                )}
                {/* TikTok Carousel Ads — only offered once a real base photo is
                    attached and TikTok is the chosen platform; a video makes this
                    irrelevant (TikTok already accepts that directly), and Meta has
                    no carousel path here at all. */}
                {preferredPlatformUi === 'tiktok' && media?.source === 'upload' && !media.isVideo && (
                  <>
                    <input
                      ref={carouselExtraInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      style={{ display: 'none' }}
                      onChange={handleCarouselExtraFileChosen}
                    />
                    <button
                      onClick={() => carouselExtraInputRef.current?.click()}
                      disabled={busy || carouselUploading}
                      title="TikTok Carousel Ads need 2+ photos — select as many as you want at once"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        background: '#f6f5f3',
                        border: '1px solid #e0dcd9',
                        borderRadius: 20,
                        padding: '6px 12px',
                        fontSize: 12.5,
                        fontWeight: 600,
                        color: '#555',
                        cursor: busy || carouselUploading ? 'default' : 'pointer',
                      }}
                    >
                      + {carouselUploading ? 'Uploading…' : 'Add carousel photos'}
                    </button>
                    {carouselExtraUrls.map((url, i) => (
                      <div
                        key={url + i}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          background: '#fce4ec',
                          border: '1px solid #f5c2d8',
                          borderRadius: 20,
                          padding: '4px 6px 4px 4px',
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt=""
                          style={{ width: 22, height: 22, borderRadius: '50%', objectFit: 'cover' }}
                        />
                        <span style={{ fontSize: 12, color: PINK, fontWeight: 600 }}>Slide {i + 2}</span>
                        <button
                          onClick={() => setCarouselExtraUrls((prev) => prev.filter((_, idx) => idx !== i))}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: PINK,
                            cursor: 'pointer',
                            fontSize: 13,
                            padding: '0 4px',
                            lineHeight: 1,
                          }}
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
              {uploadError && <p style={{ margin: '0 0 8px', fontSize: 12, color: '#c62828' }}>{uploadError}</p>}
              {draftsOpen && (
                <div
                  style={{
                    position: 'absolute',
                    bottom: '100%',
                    left: isMobile ? 12 : 24,
                    marginBottom: 8,
                    width: isMobile ? 'calc(100vw - 40px)' : 320,
                    maxHeight: 320,
                    overflowY: 'auto',
                    background: '#fff',
                    border: '1px solid #e0dcd9',
                    borderRadius: 12,
                    boxShadow: '0 8px 24px rgba(0,0,0,.12)',
                    zIndex: 10,
                    padding: 8,
                  }}
                >
                  {loadingDrafts ? (
                    <p style={{ margin: 8, fontSize: 13, color: '#aaa' }}>Loading…</p>
                  ) : drafts.length === 0 ? (
                    <p style={{ margin: 8, fontSize: 13, color: '#aaa' }}>No drafts with an image yet.</p>
                  ) : (
                    drafts.map((d) => (
                      <button
                        key={d.draft_id}
                        onClick={() => pickDraft(d)}
                        style={{
                          display: 'flex',
                          gap: 10,
                          alignItems: 'center',
                          width: '100%',
                          textAlign: 'left',
                          background: 'none',
                          border: 'none',
                          borderRadius: 8,
                          padding: 8,
                          cursor: 'pointer',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = '#f6f5f3')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                      >
                        {d.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={d.image_url}
                            alt=""
                            style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
                          />
                        ) : (
                          <div
                            style={{ width: 44, height: 44, borderRadius: 8, background: '#f4f2f0', flexShrink: 0 }}
                          />
                        )}
                        <span
                          style={{
                            fontSize: 12.5,
                            color: '#333',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                          }}
                        >
                          {d.content || d.platform}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11, fontWeight: 700, color: '#888' }}>PLATFORM</span>
                {!multiPlatformMode &&
                  PLATFORM_CHOICES.map((c) => {
                    const on = preferredPlatformUi === c.value;
                    return (
                      <button
                        key={c.value || 'auto'}
                        type="button"
                        data-testid={`platform-chip-${c.value || 'auto'}`}
                        aria-pressed={on}
                        onClick={() => setPreferredPlatform(c.value)}
                        title={c.hint}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '4px 11px',
                          borderRadius: 20,
                          border: `1.5px solid ${on ? PINK : '#e0dcd9'}`,
                          background: on ? PINK : '#fff',
                          color: on ? '#fff' : '#666',
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                          boxShadow: on ? '0 2px 8px rgba(194,24,91,.25)' : 'none',
                        }}
                      >
                        {on && <Check size={12} strokeWidth={3} />}
                        {c.value === 'tiktok' && !on && <Music2 size={12} strokeWidth={2} />}
                        {c.label}
                      </button>
                    );
                  })}
                {multiPlatformMode &&
                  (['meta', 'tiktok', 'google'] as const).map((p) => {
                    const on = selectedPlatformsMulti.has(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        data-testid={`multi-platform-chip-${p}`}
                        aria-pressed={on}
                        onClick={() => toggleMultiPlatform(p)}
                        title={platformChoice(p).hint}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '4px 11px',
                          borderRadius: 20,
                          border: `1.5px solid ${on ? PINK : '#e0dcd9'}`,
                          background: on ? PINK : '#fff',
                          color: on ? '#fff' : '#666',
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                          boxShadow: on ? '0 2px 8px rgba(194,24,91,.25)' : 'none',
                        }}
                      >
                        {on && <Check size={12} strokeWidth={3} />}
                        {p === 'tiktok' && !on && <Music2 size={12} strokeWidth={2} />}
                        {platformChoice(p).label}
                      </button>
                    );
                  })}
                {/* Run on several platforms at once, one brief, an even budget split per
                    platform — each becomes its own independent plan/launch (sendMultiPlatform),
                    reviewed and launched separately. A toggle, not a replacement for the
                    single-select row above: Jane's own single-platform picks still work exactly
                    as before when this is off. */}
                <button
                  type="button"
                  onClick={() => setMultiPlatformMode((v) => !v)}
                  style={{
                    marginLeft: 'auto',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '4px 11px',
                    borderRadius: 20,
                    border: `1.5px solid ${multiPlatformMode ? PINK : '#e0dcd9'}`,
                    background: multiPlatformMode ? '#FDF2F8' : '#fff',
                    color: multiPlatformMode ? PINK : '#888',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {multiPlatformMode ? '✓ Multiple platforms' : 'Run on multiple platforms'}
                </button>
              </div>
              {!multiPlatformMode && (
                <p style={{ margin: '5px 0 8px', fontSize: 11.5, color: '#777', lineHeight: 1.4 }}>
                  {preferredPlatformUi === 'google'
                    ? `This campaign will run on ${placementLabel(googlePlacementUi)}. ${
                        GOOGLE_PLACEMENTS.find((g) => g.value === googlePlacementUi)?.where ?? ''
                      } Pick where:`
                    : platformChoice(preferredPlatformUi).hint}
                </p>
              )}
              {!multiPlatformMode && preferredPlatformUi === 'google' && (
                <GooglePlacementPicker
                  value={googlePlacementUi}
                  onChange={setGooglePlacement}
                  ad={{
                    headline: 'Your headline here',
                    text: 'A short line about what you offer and why to tap.',
                    imageUrl: media && !media.isVideo ? media.url : undefined,
                    business: 'Your business',
                  }}
                />
              )}
              {multiPlatformMode && (
                <div style={{ display: 'flex', gap: 10, margin: '5px 0 8px', flexWrap: 'wrap' }}>
                  <label style={{ fontSize: 11.5, color: '#777' }}>
                    Total budget (₦)
                    <input
                      type="number"
                      min={0}
                      value={multiTotalBudget}
                      onChange={(e) => setMultiTotalBudget(e.target.value)}
                      placeholder="e.g. 60000"
                      disabled={busy}
                      style={{
                        display: 'block',
                        marginTop: 3,
                        width: 140,
                        border: '1.5px solid #e0dcd9',
                        borderRadius: 10,
                        padding: '7px 10px',
                        fontSize: 13,
                      }}
                    />
                  </label>
                  <label style={{ fontSize: 11.5, color: '#777' }}>
                    Days
                    <input
                      type="number"
                      min={1}
                      value={multiDays}
                      onChange={(e) => setMultiDays(e.target.value)}
                      placeholder="e.g. 7"
                      disabled={busy}
                      style={{
                        display: 'block',
                        marginTop: 3,
                        width: 90,
                        border: '1.5px solid #e0dcd9',
                        borderRadius: 10,
                        padding: '7px 10px',
                        fontSize: 13,
                      }}
                    />
                  </label>
                  {selectedPlatformsMulti.size >= 2 && Number(multiTotalBudget) > 0 && (
                    <p style={{ fontSize: 11, color: '#999', alignSelf: 'flex-end', margin: 0 }}>
                      ≈ ₦{(Number(multiTotalBudget) / selectedPlatformsMulti.size).toLocaleString()} per platform
                    </p>
                  )}
                </div>
              )}
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      if (multiPlatformMode) sendMultiPlatform();
                      else send();
                    }
                  }}
                  placeholder={
                    multiPlatformMode
                      ? 'Describe what to promote — Jane will plan it for each platform you picked…'
                      : preferredPlatformUi === 'google'
                        ? `Tell Jane what to promote on ${placementLabel(googlePlacementUi)}…`
                        : platformChoice(preferredPlatformUi).placeholder
                  }
                  rows={1}
                  disabled={busy}
                  style={{
                    flex: 1,
                    resize: 'none',
                    border: '1.5px solid #e0dcd9',
                    borderRadius: 12,
                    padding: '11px 14px',
                    fontSize: 14,
                    fontFamily: 'inherit',
                    color: '#111',
                    maxHeight: 120,
                  }}
                />
                <button
                  onClick={() => (multiPlatformMode ? sendMultiPlatform() : send())}
                  disabled={
                    busy ||
                    !input.trim() ||
                    (multiPlatformMode && (selectedPlatformsMulti.size < 2 || !multiTotalBudget || !multiDays))
                  }
                  style={{
                    padding: '11px 20px',
                    border: 'none',
                    borderRadius: 12,
                    background:
                      busy ||
                      !input.trim() ||
                      (multiPlatformMode && (selectedPlatformsMulti.size < 2 || !multiTotalBudget || !multiDays))
                        ? '#ddd'
                        : `linear-gradient(135deg,${PINK},#8E1545)`,
                    color: '#fff',
                    fontWeight: 800,
                    fontSize: 14,
                    cursor:
                      busy ||
                      !input.trim() ||
                      (multiPlatformMode && (selectedPlatformsMulti.size < 2 || !multiTotalBudget || !multiDays))
                        ? 'default'
                        : 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {busy ? 'Working…' : 'Send'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : tab === 'manage' ? (
        <div className="camp-pane" style={{ flex: 1, overflowY: 'auto', padding: '18px 24px' }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 14 }}>
            <p style={{ margin: 0, color: '#888', fontSize: 13 }}>
              Your campaigns. Start or stop them, and change who a running one targets.
            </p>
            <button
              onClick={loadCampaigns}
              style={{
                marginLeft: 'auto',
                background: 'none',
                border: '1px solid #e0dcd9',
                borderRadius: 8,
                padding: '6px 12px',
                fontSize: 12,
                cursor: 'pointer',
                color: '#555',
              }}
            >
              <RotateCw size={12} strokeWidth={2} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              Refresh
            </button>
          </div>
          {loadingList ? (
            <p style={{ color: '#aaa', fontSize: 13 }}>Loading…</p>
          ) : campaigns.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 0', color: '#aaa' }}>
              <p style={{ fontSize: 14, margin: 0 }}>No campaigns yet.</p>
              <button
                onClick={() => setTab('chat')}
                style={{
                  marginTop: 12,
                  background: PINK,
                  color: '#fff',
                  border: 'none',
                  borderRadius: 10,
                  padding: '9px 18px',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                Create one with Jane
              </button>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {campaigns.map((c) => (
                <CampaignCard key={c.campaign_id} c={c} onChanged={loadCampaigns} />
              ))}
            </div>
          )}
        </div>
      ) : tab === 'home' ? (
        // DASH-PRD-01 §4 — lives beside Campaign Manager rather than in the sidebar:
        // everything it answers is about campaigns, and its suggestions route into
        // the tabs either side of it.
        <HomePanel
          onNavigate={(surface) => {
            if (surface === 'wallet') setTab('wallet');
            else if (surface === 'campaigns') setTab('chat');
            else if (surface === 'ask_jane') setTab('chat');
            else onNavigate?.(surface);
          }}
        />
      ) : tab === 'growth' ? (
        <GrowthPanel isMobile={isMobile} />
      ) : tab === 'wallet' ? (
        <WalletTab wallet={wallet} loading={loadingWallet} onFunded={loadWallet} />
      ) : (
        <BillingTab />
      )}
    </div>
  );
}

// Tier E — the left rail: a browsable list of the brand's campaign conversations. '+ New'
// starts a fresh one; clicking a thread reopens it; a launched one can be duplicated.
function ThreadRail({
  threads,
  activeThreadId,
  busy,
  isMobile,
  open,
  onClose,
  onSelect,
  onNew,
  onDuplicate,
  onDelete,
}: {
  threads: ThreadSummary[];
  activeThreadId: string | null;
  busy: boolean;
  isMobile: boolean;
  open: boolean;
  onClose: () => void;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const statusColor: Record<string, string> = { draft: '#999', planned: '#a15c00', launched: '#1a7f37' };

  // On phones the rail would eat most of the screen, so it becomes a slide-over
  // drawer opened from the header instead of a permanent column.
  if (isMobile && !open) return null;

  return (
    <>
      {isMobile && (
        <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.38)', zIndex: 40 }} />
      )}
      <div
        style={{
          width: isMobile ? 'min(82vw, 300px)' : 220,
          flexShrink: 0,
          borderRight: '1px solid #eee',
          display: 'flex',
          flexDirection: 'column',
          background: '#fafafa',
          ...(isMobile
            ? ({
                position: 'fixed',
                top: 0,
                left: 0,
                bottom: 0,
                zIndex: 41,
                boxShadow: '0 0 28px rgba(0,0,0,.18)',
              } as const)
            : {}),
        }}
      >
        {isMobile && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 12px 0',
            }}
          >
            <span style={{ fontSize: 13, fontWeight: 800, color: '#1a0a12' }}>Campaign threads</span>
            <button
              onClick={onClose}
              aria-label="Close campaign threads"
              style={{
                border: 'none',
                background: 'none',
                fontSize: 20,
                lineHeight: 1,
                color: '#888',
                cursor: 'pointer',
                padding: 4,
              }}
            >
              ×
            </button>
          </div>
        )}
        <div style={{ padding: '12px 12px 8px' }}>
          <button
            onClick={onNew}
            disabled={busy}
            style={{
              width: '100%',
              background: PINK,
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              padding: '9px 12px',
              fontSize: 13,
              fontWeight: 700,
              cursor: busy ? 'default' : 'pointer',
            }}
          >
            + New campaign
          </button>
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 12px' }}>
          {threads.length === 0 ? (
            <p style={{ fontSize: 11.5, color: '#aaa', padding: '8px 6px', lineHeight: 1.5 }}>
              Your campaigns will show up here as you create them.
            </p>
          ) : (
            threads.map((t) => {
              const active = t.thread_id === activeThreadId;
              return (
                <div
                  key={t.thread_id}
                  onClick={() => onSelect(t.thread_id)}
                  style={{
                    padding: '9px 10px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    marginBottom: 4,
                    background: active ? '#fce4ec' : 'transparent',
                    border: active ? `1px solid ${PINK}` : '1px solid transparent',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 8, color: statusColor[t.status] || '#999' }}>●</span>
                    <span
                      style={{
                        fontSize: 12.5,
                        fontWeight: 700,
                        color: '#1a0a12',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        flex: 1,
                      }}
                    >
                      {t.title || 'New campaign'}
                    </span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          window.confirm(
                            'Delete this conversation? Any launched campaign keeps running — this only removes the chat.'
                          )
                        ) {
                          onDelete(t.thread_id);
                        }
                      }}
                      disabled={busy}
                      aria-label="Delete conversation"
                      title="Delete conversation"
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#bbb',
                        fontSize: 14,
                        lineHeight: 1,
                        cursor: busy ? 'default' : 'pointer',
                        padding: '0 2px',
                        flexShrink: 0,
                      }}
                    >
                      ✕
                    </button>
                  </div>
                  {t.preview && (
                    <p
                      style={{
                        margin: '2px 0 0 14px',
                        fontSize: 11,
                        color: '#999',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {t.preview}
                    </p>
                  )}
                  {t.status === 'launched' && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDuplicate(t.thread_id);
                      }}
                      disabled={busy}
                      style={{
                        marginTop: 4,
                        marginLeft: 14,
                        background: 'none',
                        border: 'none',
                        color: PINK,
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: busy ? 'default' : 'pointer',
                        padding: 0,
                      }}
                    >
                      ⧉ Duplicate
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
}

function JaneBubble({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
      <div
        style={{
          width: 30,
          height: 30,
          borderRadius: '50%',
          background: `linear-gradient(135deg,${PINK},#8E1545)`,
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 800,
          fontSize: 13,
          flexShrink: 0,
        }}
      >
        J
      </div>
      <div
        style={{
          maxWidth: 560,
          padding: '11px 16px',
          borderRadius: '3px 14px 14px 14px',
          background: '#f6f5f3',
          color: '#333',
          fontSize: 13,
          lineHeight: 1.6,
        }}
      >
        {children}
      </div>
    </div>
  );
}

// A typed answer to one of Jane's open questions ("which cities?"). The chat page has its
// composer for this; the campaign wizard has none, so without it that question is a dead end.
function FreeTextReply({ onSend }: { onSend: (text: string) => void }) {
  const [text, setText] = useState('');
  const send = () => {
    const answer = text.trim();
    if (!answer) return;
    setText('');
    onSend(answer);
  };
  return (
    <div className="camp-indent" style={{ display: 'flex', gap: 8, marginTop: 10, marginLeft: 40 }}>
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && send()}
        placeholder="Type your answer…"
        style={{
          flex: 1,
          minWidth: 0,
          border: '1.5px solid #ece8e6',
          borderRadius: 10,
          padding: '9px 12px',
          fontSize: 13,
          fontFamily: 'inherit',
          outline: 'none',
        }}
      />
      <button
        type="button"
        onClick={send}
        disabled={!text.trim()}
        style={{
          background: PINK,
          color: '#fff',
          border: 'none',
          borderRadius: 10,
          padding: '9px 18px',
          fontSize: 13,
          fontWeight: 700,
          cursor: text.trim() ? 'pointer' : 'default',
          opacity: text.trim() ? 1 : 0.5,
        }}
      >
        Send
      </button>
    </div>
  );
}

export function QuickReplyChips({ chips, onPick }: { chips: string[]; onPick: (text: string) => void }) {
  return (
    <div className="camp-indent" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8, marginLeft: 40 }}>
      {chips.map((chip) => (
        <button
          key={chip}
          onClick={() => onPick(chip)}
          style={{
            background: '#fff',
            border: `1.5px solid ${PINK}`,
            color: PINK,
            borderRadius: 20,
            padding: '6px 14px',
            fontSize: 12.5,
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          {chip}
        </button>
      ))}
    </div>
  );
}

// Where ad leads go: the brand's own WhatsApp number. Anyone who taps the ad opens a
// chat straight with this number, so it must be captured before a plan can be built.
// Tier C/D — Jane's reasoning laid out: every choice + its why, plus estimates. Turns
// the plan card from a black box into "here's what I'm doing and why," like a strategist.
function CampaignReview({ summary, edited }: { summary: CampaignSummary; edited?: boolean }) {
  const rows: { label: string; rv: { value: string; reason: string } }[] = [
    { label: 'Objective', rv: summary.objective },
    { label: 'Audience', rv: summary.audience },
    { label: 'Platforms', rv: summary.platforms },
    { label: 'Budget', rv: summary.budget_allocation },
    { label: 'Duration', rv: summary.duration },
    { label: 'Optimization', rv: summary.optimization },
  ];
  const e = summary.estimates;
  const audience =
    e.audience_size_low != null && e.audience_size_high != null
      ? `${e.audience_size_low.toLocaleString()}–${e.audience_size_high.toLocaleString()}`
      : null;
  const estItems: { label: string; value: string }[] = [];
  if (audience) estItems.push({ label: 'Audience you could reach', value: audience });
  if (e.estimated_clicks != null)
    // The server names this after the ad's real destination — hard-coding "WhatsApp"
    // here mislabelled the figure on every website/Instagram/custom campaign.
    estItems.push({ label: e.clicks_label || 'Est. clicks', value: `~${e.estimated_clicks.toLocaleString()}` });
  if (e.estimated_leads != null)
    estItems.push({ label: 'Est. leads', value: `~${e.estimated_leads.toLocaleString()}` });
  if (e.cost_per_result_ngn != null)
    estItems.push({ label: 'Est. cost per result', value: naira(e.cost_per_result_ngn) });

  return (
    <div style={{ margin: '0 0 12px', border: '1px solid #eee', borderRadius: 10, overflow: 'hidden' }}>
      <div style={{ background: '#faf7f8', padding: '8px 12px', fontSize: 12, fontWeight: 800, color: PINK }}>
        Jane&rsquo;s plan — here&rsquo;s my thinking
      </div>
      {edited && (
        /* This block is Jane's ORIGINAL reasoning and its prose is not regenerated on
           edit. Saying so is the honest option: silently leaving it would give two
           contradictory answers to "what is about to launch". */
        <div style={{ background: '#fff8ec', borderBottom: '1px solid #f0e0c0', padding: '7px 12px' }}>
          <p style={{ margin: 0, fontSize: 11.5, color: '#8a5a00' }}>
            You&rsquo;ve changed this plan. Jane&rsquo;s reasoning below was her original proposal — the ad will launch
            with your saved values, shown underneath.
          </p>
        </div>
      )}
      <div style={{ padding: '4px 12px' }}>
        {rows.map((r) => (
          <div key={r.label} style={{ padding: '8px 0', borderBottom: '1px solid #f2f0f0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <span
                style={{ fontSize: 11, fontWeight: 700, color: '#999', textTransform: 'uppercase', letterSpacing: 0.3 }}
              >
                {r.label}
              </span>
              <span style={{ fontSize: 12.5, fontWeight: 700, color: '#1a0a12', textAlign: 'right' }}>
                {r.rv.value}
              </span>
            </div>
            <p style={{ margin: '3px 0 0', fontSize: 11.5, color: '#888', lineHeight: 1.45 }}>{r.rv.reason}</p>
          </div>
        ))}
      </div>
      {estItems.length > 0 && (
        <div style={{ padding: '10px 12px', background: '#fbfbfb' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
            {estItems.map((it) => (
              <div key={it.label} style={{ minWidth: 90 }}>
                <div style={{ fontSize: 14, fontWeight: 800, color: '#1a0a12' }}>{it.value}</div>
                <div style={{ fontSize: 10.5, color: '#999' }}>{it.label}</div>
              </div>
            ))}
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 10.5, color: '#aaa', fontStyle: 'italic' }}>{e.note}</p>
        </div>
      )}
    </div>
  );
}

// The image-source choice Jane offers after budget: upload your own, reuse a past post,
// or let Jane generate one. Rendered inside a Jane bubble so it reads as her asking.
// Where a tap on this ad lands (the choose_destination stage). Asked just BEFORE the
// image step, because the answer changes the ad itself — the button, and the CTA baked
// into the generated image. Every option's copy, placeholder and validation come from
// the backend (destination.py), so this card never drifts from what the server accepts:
// one input box whatever they pick, plus a button picker for any option whose
// `takes_cta` is set (all of them, since WhatsApp stopped using Meta's native button).
export function ChooseDestination({
  options,
  ctaChoices,
  selected,
  error,
  onSubmit,
  busy,
}: {
  options: DestinationOption[];
  ctaChoices: CtaChoice[];
  selected?: { destination_type: string; destination_cta: string };
  error?: string;
  onSubmit: (answer: { destination_type: string; destination_value: string; destination_cta: string }) => void;
  busy?: boolean;
}) {
  const [type, setType] = useState(selected?.destination_type || options[0]?.value || 'whatsapp');
  const active = options.find((o) => o.value === type) || options[0];
  // Prefill with what the brand already has for THIS type, so switching options shows
  // their real saved value instead of an empty box they'd have to retype.
  const [value, setValue] = useState(active?.current || '');
  const [cta, setCta] = useState(selected?.destination_cta || 'learn_more');

  const pick = (next: string) => {
    setType(next);
    setValue(options.find((o) => o.value === next)?.current || '');
  };
  // A blank input is allowed only when the brand already has a value saved for this
  // type — that's "keep what I have, just change the button".
  const canSubmit = Boolean(value.trim() || active?.current) && !busy;
  const submit = () => {
    if (canSubmit) onSubmit({ destination_type: type, destination_value: value.trim(), destination_cta: cta });
  };

  const optionBtn = (isActive: boolean): React.CSSProperties => ({
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 2,
    background: isActive ? PINK : '#fff',
    border: `1.5px solid ${PINK}`,
    color: isActive ? '#fff' : PINK,
    borderRadius: 12,
    padding: '10px 14px',
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    textAlign: 'left',
  });
  const sub = (isActive: boolean): React.CSSProperties => ({
    fontSize: 11,
    fontWeight: 500,
    color: isActive ? 'rgba(255,255,255,0.85)' : '#a06',
    opacity: isActive ? 1 : 0.85,
  });

  return (
    <div>
      <JaneBubble>Where should people who tap your ad end up?</JaneBubble>
      <div className="camp-indent" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8, marginLeft: 40 }}>
        {options.map((opt) => (
          <button key={opt.value} onClick={() => pick(opt.value)} style={optionBtn(opt.value === type)}>
            {opt.label}
            <span style={sub(opt.value === type)}>{opt.hint}</span>
          </button>
        ))}
      </div>

      {active && (
        <div className="camp-indent" style={{ marginTop: 10, marginLeft: 40, maxWidth: 420 }}>
          <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#666', marginBottom: 4 }}>
            {active.input_label}
          </label>
          {/* Said BEFORE the number is typed, not as a later warning: a number that
              isn't linked to the Page still launches, just as a plain wa.me link ad
              that can never report a conversation — and we can't detect the mismatch
              to warn about it afterwards (reading a Page's linked number needs
              whatsapp_business_management, a scope our token doesn't hold). */}
          {active.input_note && (
            <div style={{ fontSize: 11, color: '#999', lineHeight: 1.5, marginBottom: 6 }}>{active.input_note}</div>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
              placeholder={active.placeholder}
              aria-label={active.input_label}
              inputMode={active.value === 'whatsapp' ? 'tel' : 'url'}
              style={{
                flex: 1,
                border: '1.5px solid #e0dcd9',
                borderRadius: 20,
                padding: '8px 14px',
                fontSize: 13,
                outline: 'none',
              }}
            />
            <button
              onClick={submit}
              disabled={!canSubmit}
              style={{
                background: PINK,
                border: 'none',
                color: '#fff',
                borderRadius: 20,
                padding: '8px 18px',
                fontSize: 13,
                fontWeight: 700,
                cursor: canSubmit ? 'pointer' : 'default',
                opacity: canSubmit ? 1 : 0.5,
              }}
            >
              {busy ? 'Setting up…' : 'Use this'}
            </button>
          </div>

          {active.takes_cta && ctaChoices.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#666', marginBottom: 4 }}>
                What should the button say?
              </label>
              <select
                value={cta}
                onChange={(e) => setCta(e.target.value)}
                aria-label="What should the button say?"
                style={{
                  border: '1.5px solid #e0dcd9',
                  borderRadius: 20,
                  padding: '8px 14px',
                  fontSize: 13,
                  outline: 'none',
                  background: '#fff',
                }}
              >
                {ctaChoices.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {error && <div style={{ marginTop: 8, fontSize: 12, color: '#c0392b' }}>{error}</div>}
        </div>
      )}
    </div>
  );
}

export function ChooseCreativeSource({
  drafts,
  onGenerate,
  onTestConcepts,
  maxConcepts = 1,
  onUpload,
  onRecomposite,
  onPickDraft,
  onPickAiVideo,
  info,
  description,
}: {
  drafts: DraftSummary[];
  onGenerate: () => void;
  onTestConcepts?: (n: number) => void;
  maxConcepts?: number;
  onUpload: () => void;
  onRecomposite: () => void;
  onPickDraft: (draftId: string) => void;
  onPickAiVideo?: (url: string, provenance: CreativeProvenanceInput) => void;
  info: CreativePathsInfo | null;
  description: string;
}) {
  const [open, setOpen] = useState<'' | 'drafts' | 'ai_video' | 'film' | 'test'>('');
  const toggle = (k: 'drafts' | 'ai_video' | 'film' | 'test') => setOpen((v) => (v === k ? '' : k));
  const showDrafts = open === 'drafts';
  const aiVideo = info?.paths.ai_video;
  const ugc = info?.paths.ugc;
  const optionBtn: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 2,
    background: '#fff',
    border: `1.5px solid ${PINK}`,
    color: PINK,
    borderRadius: 12,
    padding: '10px 14px',
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    textAlign: 'left',
  };
  const sub: React.CSSProperties = { fontSize: 11, fontWeight: 500, color: '#a06', opacity: 0.85 };
  return (
    <div>
      <JaneBubble>Great — how should we make your ad?</JaneBubble>
      <div className="camp-indent" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8, marginLeft: 40 }}>
        <button onClick={onGenerate} style={optionBtn}>
          ✨ Let Jane create one<span style={sub}>I&apos;ll design a visual for you</span>
        </button>
        {onTestConcepts && maxConcepts >= 2 && (
          <button onClick={() => toggle('test')} style={optionBtn}>
            🧩 Make several ads<span style={sub}>Different styles, Meta finds the best · 1 credit each</span>
          </button>
        )}
        <button onClick={onUpload} style={optionBtn}>
          📎 Upload my own<span style={sub}>Use your own photo or video</span>
        </button>
        <button onClick={onRecomposite} style={optionBtn}>
          🎨 Use my product photo<span style={sub}>Keep the real product, new scene around it</span>
        </button>
        {drafts.length > 0 && (
          <button onClick={() => toggle('drafts')} style={optionBtn}>
            🖼 Use a past post<span style={sub}>{drafts.length} available</span>
          </button>
        )}
        {onPickAiVideo && (
          <button
            onClick={() => toggle('ai_video')}
            disabled={aiVideo ? !aiVideo.open : false}
            title={aiVideo?.why_closed ?? undefined}
            style={{ ...optionBtn, opacity: aiVideo && !aiVideo.open ? 0.45 : 1 }}
          >
            🎬 Use an AI video
            <span style={sub}>
              {aiVideo && !aiVideo.open ? aiVideo.why_closed : 'One you made in the video studio'}
            </span>
          </button>
        )}
        <button
          onClick={() => toggle('film')}
          disabled={ugc ? !ugc.open : false}
          title={ugc?.why_closed ?? undefined}
          style={{ ...optionBtn, opacity: ugc && !ugc.open ? 0.45 : 1 }}
        >
          🎥 Film a video
          <span style={sub}>{ugc && !ugc.open ? ugc.why_closed : 'Jane writes the brief for whoever films it'}</span>
        </button>
      </div>
      {open === 'test' && onTestConcepts && (
        <div
          className="camp-indent"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 10, marginLeft: 40 }}
        >
          <span style={{ fontSize: 13, color: '#555', fontWeight: 700 }}>How many ads should Jane make?</span>
          {Array.from({ length: maxConcepts - 1 }, (_, i) => i + 2).map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`Make ${n} ads`}
              onClick={() => onTestConcepts(n)}
              style={{ ...optionBtn, alignItems: 'center', minWidth: 44 }}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      {open === 'ai_video' && onPickAiVideo && info?.paths.ai_video.open !== false && (
        <div className="camp-indent" style={{ marginTop: 10, marginLeft: 40 }}>
          <AiVideoChoices info={info} onPick={onPickAiVideo} />
        </div>
      )}
      {open === 'film' && info?.paths.ugc.open !== false && (
        <div className="camp-indent" style={{ marginTop: 10, marginLeft: 40 }}>
          <VideoBriefInline info={info} description={description} onUploadFilmed={onUpload} />
        </div>
      )}
      {showDrafts && drafts.length > 0 && (
        <div
          className="camp-indent"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10, marginLeft: 40, maxWidth: 560 }}
        >
          {drafts.map((d) => (
            <button
              key={d.draft_id}
              onClick={() => onPickDraft(d.draft_id)}
              title={d.content}
              style={{
                padding: 0,
                border: '2px solid #eee',
                borderRadius: 10,
                overflow: 'hidden',
                cursor: 'pointer',
                background: '#fff',
                width: 84,
                height: 84,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={d.image_url}
                alt="past post"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Multi-Plan Audience Variants — up to five ranked, genuinely-distinct audience
// strategies (spec v1.0.0). Mobile-first: stacked vertically, the recommended card
// expanded by default, others collapsed to a one-line summary (spec §4.2). Budget
// gates how many can be selected (max_selectable, computed server-side — never
// guessed here) — single-select becomes a radio-like tap, multi-select toggles.
export function PlanVariantCards({
  variantSet,
  onConfirm,
  onConfirmOwnAudience,
}: {
  variantSet: PlanVariantSet;
  onConfirm: (variants: PlanVariant[]) => void;
  onConfirmOwnAudience: (audience: string) => void;
}) {
  // Every variant's full reasoning (why it could work, its trade-off, creative fit,
  // budget) is shown from the start, not just the recommended one — the whole point
  // of presenting genuinely distinct options is comparing their trade-offs side by
  // side, which a collapsed-to-just-a-headline card actively hides. Collapsible
  // per-card afterward is still fine (progressive disclosure once already seen).
  const [expandedRanks, setExpandedRanks] = useState<Set<number>>(
    () => new Set(variantSet.variants.map((v) => v.rank))
  );
  const [selectedRanks, setSelectedRanks] = useState<number[]>([]);
  const creditCount = Math.max(selectedRanks.length, 1);
  // Guards against a duplicate build from a second tap (see the Build button below).
  const [confirmed, setConfirmed] = useState(false);
  // "None of these" — the client's own audience, in their words. Picking a card and
  // typing an audience are mutually exclusive answers to the same question, so each
  // clears the other rather than leaving two conflicting choices on screen.
  const [ownAudience, setOwnAudience] = useState('');

  const toggleExpanded = (rank: number) => {
    setExpandedRanks((prev) => {
      const next = new Set(prev);
      if (next.has(rank)) next.delete(rank);
      else next.add(rank);
      return next;
    });
  };
  const maxSelectable = variantSet.max_selectable;

  const toggleSelect = (rank: number) => {
    setOwnAudience(''); // a card and a typed audience are competing answers
    setSelectedRanks((prev) => {
      if (prev.includes(rank)) return prev.filter((r) => r !== rank);
      if (maxSelectable === 1) return [rank];
      if (prev.length >= maxSelectable) return prev; // ignore taps past the budget-gated limit
      return [...prev, rank];
    });
  };

  const cardStyle = (v: PlanVariant): React.CSSProperties => ({
    border: `1.5px solid ${v.recommended ? PINK : '#eee'}`,
    borderRadius: 12,
    padding: '12px 14px',
    background: '#fff',
    cursor: 'pointer',
  });
  const label: React.CSSProperties = {
    fontSize: 10.5,
    fontWeight: 700,
    color: '#999',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  };

  return (
    <div>
      <JaneBubble>{variantSet.recommendation_reason}</JaneBubble>
      {variantSet.selection_rule_reason && (
        <p style={{ margin: '4px 0 8px 40px', fontSize: 11.5, color: '#888', fontStyle: 'italic', maxWidth: 520 }}>
          {variantSet.selection_rule_reason}
        </p>
      )}
      <div
        className="camp-indent"
        style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8, marginLeft: 40, maxWidth: 560 }}
      >
        {variantSet.variants.map((v) => {
          const isExpanded = expandedRanks.has(v.rank);
          const isSelected = selectedRanks.includes(v.rank);
          return (
            <div key={v.rank} style={cardStyle(v)}>
              <div
                onClick={() => toggleExpanded(v.rank)}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}
              >
                <div>
                  <span style={label}>Plan {v.rank}</span>
                  <p style={{ margin: '2px 0 0', fontSize: 14, fontWeight: 800, color: '#1a0a12' }}>
                    {v.who_its_for.charAt(0).toUpperCase() + v.who_its_for.slice(1)}
                  </p>
                </div>
                {v.recommended && (
                  <span style={{ fontSize: 10.5, fontWeight: 800, color: PINK, whiteSpace: 'nowrap' }}>
                    ★ RECOMMENDED
                  </span>
                )}
              </div>
              {isExpanded && (
                <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div>
                    <span style={label}>Why this could work</span>
                    <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#444', lineHeight: 1.5 }}>
                      {v.why_this_could_work}
                    </p>
                  </div>
                  <div>
                    <span style={label}>Trade-off</span>
                    <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#a15c00', lineHeight: 1.5 }}>
                      {v.trade_off}
                    </p>
                  </div>
                  <div>
                    <span style={label}>Creative</span>
                    <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#444' }}>
                      {v.needs_video ? 'Video of you talking' : 'Photos would work'}
                    </p>
                  </div>
                  <div>
                    <span style={label}>Budget</span>
                    <p style={{ margin: '2px 0 0', fontSize: 12.5, color: '#444' }}>
                      {naira(v.budget_alone_ngn)} if run alone
                      {v.budget_shared_ngn != null && `, or ${naira(v.budget_shared_ngn)} alongside another`}
                    </p>
                  </div>
                </div>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  toggleSelect(v.rank);
                }}
                style={{
                  marginTop: 10,
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  border: `1.5px solid ${PINK}`,
                  borderRadius: 10,
                  padding: '8px 12px',
                  fontWeight: 700,
                  fontSize: 12.5,
                  cursor: 'pointer',
                  background: isSelected ? PINK : '#fff',
                  color: isSelected ? '#fff' : PINK,
                }}
              >
                {isSelected ? (
                  <>
                    <Check size={13} strokeWidth={2.5} />
                    <span>Selected</span>
                  </>
                ) : maxSelectable > 1 ? (
                  'Select this one'
                ) : (
                  'Choose this one'
                )}
              </button>
            </div>
          );
        })}
      </div>
      {maxSelectable > 1 && (
        <p style={{ margin: '10px 0 0 40px', fontSize: 11.5, color: '#888', maxWidth: 520 }}>
          ℹ️ Picking more than one means a separate ad for each — since they need different messages, one shared ad
          would end up vague. That's {creditCount} creative credit{creditCount === 1 ? '' : 's'}.
        </p>
      )}
      {/* None of these — the business knows its own customers better than any generated
          variant does, so there has to be a way to say so without fighting the picker. */}
      <div
        style={{
          margin: '14px 0 0 40px',
          maxWidth: 520,
          borderTop: '1px solid #eee',
          paddingTop: 12,
        }}
      >
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.3, color: '#888', textTransform: 'uppercase' }}>
          None of these
        </div>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#333', margin: '4px 0 8px' }}>
          Describe your own audience
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            value={ownAudience}
            onChange={(e) => {
              setOwnAudience(e.target.value);
              if (e.target.value.trim()) setSelectedRanks([]);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && ownAudience.trim() && !confirmed) {
                setConfirmed(true);
                onConfirmOwnAudience(ownAudience.trim());
              }
            }}
            placeholder="e.g. gym owners in Lekki aged 25-40"
            aria-label="Describe your own audience"
            style={{
              flex: 1,
              minWidth: 240,
              border: '1.5px solid #e0dcd9',
              borderRadius: 20,
              padding: '8px 14px',
              fontSize: 13,
              outline: 'none',
            }}
          />
          <button
            onClick={() => {
              if (confirmed || !ownAudience.trim()) return;
              setConfirmed(true);
              onConfirmOwnAudience(ownAudience.trim());
            }}
            disabled={!ownAudience.trim() || confirmed}
            style={{
              border: 'none',
              borderRadius: 20,
              padding: '8px 18px',
              fontWeight: 700,
              fontSize: 13,
              cursor: ownAudience.trim() && !confirmed ? 'pointer' : 'default',
              background: ownAudience.trim() && !confirmed ? PINK : '#eee',
              color: ownAudience.trim() && !confirmed ? '#fff' : '#999',
            }}
          >
            Use this instead
          </button>
        </div>
      </div>
      <button
        onClick={() => {
          if (confirmed) return;
          setConfirmed(true);
          onConfirm(variantSet.variants.filter((v) => selectedRanks.includes(v.rank)));
        }}
        // Live-reported: this stayed clickable after use, so a second tap fired a
        // duplicate build — and because the consultant re-parses each call, the extra
        // one came back as a fresh question, which read as Jane looping.
        disabled={selectedRanks.length === 0 || confirmed}
        style={{
          marginTop: 10,
          marginLeft: 40,
          border: 'none',
          borderRadius: 10,
          padding: '10px 16px',
          fontWeight: 700,
          fontSize: 13,
          cursor: selectedRanks.length && !confirmed ? 'pointer' : 'default',
          background: selectedRanks.length && !confirmed ? `linear-gradient(135deg,${PINK},#8E1545)` : '#eee',
          color: selectedRanks.length && !confirmed ? '#fff' : '#999',
        }}
      >
        {confirmed ? 'Building…' : selectedRanks.length > 1 ? `Build ${selectedRanks.length} ads` : 'Build this ad'}
      </button>
    </div>
  );
}

// The one-tap CTA for every meta_connection_* state that needs the OAuth grant
// (NONE/CONTENT_ONLY/EXPIRED and the legacy need_facebook_page) — goes straight to the
// backend's redirect endpoint (same pattern as the working instagram_direct connect
// button in WorkspaceDashboard.tsx), which sends the browser to Facebook's own OAuth
// dialog. Facebook redirects back to /workspace?tab=connections&connected=facebook_ads,
// handled there to call finalizeFacebookAds().
export function ConnectMetaAdsLink({ children }: { children: React.ReactNode }) {
  const apiBase = (process.env.NEXT_PUBLIC_URI_API_BASE_URL || '').replace(/\/$/, '');
  const href = `${apiBase}/social-media/connect/facebook-ads/initiate?source=jane_ads`;
  return (
    <a
      href={href}
      onClick={(e) => {
        try {
          localStorage.setItem(ADS_RETURN_KEY, JSON.stringify({ at: Date.now() }));
        } catch {
          /* private mode: they just land on Connected Accounts as before */
        }
        // A ticket first (so the connect finishes in any browser), and Facebook's sign-in
        // kept in the browser instead of the Facebook app.
        e.preventDefault();
        metaConnectUrl('facebook_ads', 'jane_ads').then((url) => {
          window.location.href = url;
        });
      }}
      style={{
        display: 'inline-block',
        background: PINK,
        color: '#fff',
        textDecoration: 'none',
        borderRadius: 20,
        padding: '8px 16px',
        fontSize: 12.5,
        fontWeight: 700,
      }}
    >
      {children}
    </a>
  );
}

// Plan Defence — a question box beneath the "planned" review card. Answers/what-ifs
// come straight from the backend's own persisted derivation (never fabricated here);
// a correction ("challenge") comes back as a preview that only replaces the shown
// plan once the user explicitly confirms it.
function PlanAskBox({
  planId,
  onPlanUpdated,
}: {
  planId: string;
  onPlanUpdated: (updates: Partial<LaunchFromMessageResult>) => void;
}) {
  const [question, setQuestion] = useState('');
  const [lastQuestion, setLastQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState<PlanAskResult | null>(null);
  const [error, setError] = useState('');

  const ask = async () => {
    const q = question.trim();
    if (!q || asking) return;
    setAsking(true);
    setError('');
    try {
      const result = await CampaignService.askAboutPlan(planId, q);
      // Jane changed an ad's words: show the new ones right away.
      if (result.kind === 'edit_ad' && (result.creative || result.concepts)) {
        onPlanUpdated({
          ...(result.creative ? { creative: result.creative } : {}),
          ...(result.concepts ? { concepts: result.concepts } : {}),
        });
      }
      setAnswer(result);
      setLastQuestion(q);
      setQuestion('');
    } catch (e) {
      setError(extractErrorMessage(e, "I couldn't work that out just now — try again in a moment."));
    } finally {
      setAsking(false);
    }
  };

  const confirmCorrection = async () => {
    if (!lastQuestion || asking) return;
    setAsking(true);
    setError('');
    try {
      const confirmed = await CampaignService.askAboutPlan(planId, lastQuestion, true);
      onPlanUpdated({ plan: confirmed.plan, creative: confirmed.creative, summary: confirmed.summary });
      setAnswer(null);
    } catch (e) {
      setError(extractErrorMessage(e, "Couldn't apply that correction — try again."));
    } finally {
      setAsking(false);
    }
  };

  return (
    <div style={{ marginTop: 10, borderTop: '1px solid #f0e3d0', paddingTop: 10 }}>
      <div style={{ display: 'flex', gap: 6 }}>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && ask()}
          placeholder="Ask Jane about this plan, or what to change — e.g. why this budget? Make the headline shorter"
          disabled={asking}
          style={{ flex: 1, border: '1px solid #e5d9c8', borderRadius: 8, padding: '7px 10px', fontSize: 12.5 }}
        />
        <button
          onClick={ask}
          disabled={asking || !question.trim()}
          style={{
            border: 'none',
            borderRadius: 8,
            padding: '7px 12px',
            fontWeight: 700,
            fontSize: 12,
            cursor: asking ? 'default' : 'pointer',
            background: asking ? '#eee' : PINK,
            color: asking ? '#999' : '#fff',
          }}
        >
          {asking ? '…' : 'Ask'}
        </button>
      </div>
      {error && <p style={{ margin: '6px 0 0', fontSize: 11.5, color: '#c62828' }}>{error}</p>}
      {answer && (
        <div
          style={{
            marginTop: 8,
            background: '#fff',
            border: '1px solid #f0e3d0',
            borderRadius: 8,
            padding: '8px 10px',
          }}
        >
          <p style={{ margin: 0, fontSize: 12.5, color: '#1a0a12', lineHeight: 1.5 }}>{answer.answer || answer.note}</p>
          {answer.kind === 'challenge' && answer.stage === 'challenge_preview' && (
            <button
              onClick={confirmCorrection}
              disabled={asking}
              style={{
                marginTop: 8,
                border: `1.5px solid ${PINK}`,
                borderRadius: 8,
                padding: '6px 10px',
                fontSize: 11.5,
                fontWeight: 700,
                cursor: 'pointer',
                background: '#fff',
                color: PINK,
              }}
            >
              Replace plan with this correction
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function NeedWhatsapp({
  question,
  onSubmit,
  showConnectedAccountsLink,
}: {
  question?: string;
  onSubmit: (number: string) => void;
  showConnectedAccountsLink?: boolean;
}) {
  const [value, setValue] = useState('');
  const submit = () => {
    if (value.trim()) onSubmit(value);
  };
  return (
    <div>
      <JaneBubble>
        {question ||
          'Which WhatsApp number should I send your leads to? Anyone who taps your ad will message this number directly.'}
      </JaneBubble>
      <div className="camp-indent" style={{ display: 'flex', gap: 8, marginTop: 8, marginLeft: 40, maxWidth: 360 }}>
        <input
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder="e.g. 0803 123 4567"
          inputMode="tel"
          style={{
            flex: 1,
            border: '1.5px solid #e0dcd9',
            borderRadius: 20,
            padding: '8px 14px',
            fontSize: 13,
            outline: 'none',
          }}
        />
        <button
          onClick={submit}
          disabled={!value.trim()}
          style={{
            background: PINK,
            border: 'none',
            color: '#fff',
            borderRadius: 20,
            padding: '8px 18px',
            fontSize: 13,
            fontWeight: 700,
            cursor: value.trim() ? 'pointer' : 'default',
            opacity: value.trim() ? 1 : 0.5,
          }}
        >
          Save
        </button>
      </div>
      {showConnectedAccountsLink && (
        <div className="camp-indent" style={{ marginLeft: 40, marginTop: 6 }}>
          <ConnectedAccountsWhatsappLink />
        </div>
      )}
    </div>
  );
}

// A thumbnail/preview image the user can tap to see full-size in a lightbox overlay.
// Self-contained (owns its own open state) so it drops into any card without lifting
// state up. Click the backdrop or the ✕ to close; a video renders <video controls>.
function ZoomableImage({
  src,
  alt,
  style,
  isVideo,
}: {
  src: string;
  alt: string;
  style?: React.CSSProperties;
  isVideo?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label={`View full ${alt || 'image'}`}
        style={{ padding: 0, border: 'none', background: 'none', cursor: 'zoom-in', display: 'block', width: '100%' }}
      >
        {isVideo ? (
          <video src={src} style={style} muted />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={alt} style={style} />
        )}
      </button>
      {open && (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.85)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            cursor: 'zoom-out',
          }}
        >
          <button
            onClick={() => setOpen(false)}
            aria-label="Close"
            style={{
              position: 'absolute',
              top: 20,
              right: 24,
              background: 'rgba(255,255,255,0.15)',
              border: 'none',
              color: '#fff',
              borderRadius: '50%',
              width: 36,
              height: 36,
              fontSize: 18,
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
          {isVideo ? (
            <video
              src={src}
              controls
              autoPlay
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: '90vw', maxHeight: '90vh', borderRadius: 8 }}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={alt}
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: '90vw', maxHeight: '90vh', objectFit: 'contain', borderRadius: 8 }}
            />
          )}
        </div>
      )}
    </>
  );
}

function TypingDots() {
  return (
    <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center', height: 13 }}>
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: '#aaa',
            animation: 'jane-typing-bounce 1.1s infinite ease-in-out',
            animationDelay: `${i * 0.15}s`,
          }}
        />
      ))}
      <style jsx>{`
        @keyframes jane-typing-bounce {
          0%,
          60%,
          100% {
            transform: translateY(0);
            opacity: 0.5;
          }
          30% {
            transform: translateY(-4px);
            opacity: 1;
          }
        }
      `}</style>
    </span>
  );
}

// A question card Jane asked. Once she's moved past it, it stays on screen (the thread
// reads as a real conversation, so nothing is rewritten or removed) but goes
// non-interactive — `inert` takes it out of the tab order and makes the browser swallow
// clicks, which plain pointer-events:none does not. Live-reported: a rejected link left
// two destination pickers on screen and tapping the older one resubmitted the bad value
// over the new answer. Only prompt stages go inert; a planned/launched card stays usable.
//
// The wrapper is ALWAYS rendered, never conditionally: adding a div around the card the
// moment it goes stale changes the element tree, so React remounts the card and it loses
// its own state — caught in e2e as a stale picker silently reverting from the link the
// user had typed back to the default WhatsApp option. History must not rewrite itself.
function PromptCard({ stale, children }: { stale?: boolean; children: React.ReactNode }) {
  return (
    <div inert={stale || undefined} style={{ opacity: stale ? 0.5 : 1 }}>
      {children}
    </div>
  );
}

/** Where a plan stands for a launch started from outside its card (the wizard's
 *  "Launch all"): reported by the card, since only it knows about unsaved edits,
 *  blocking plan checks and a launch already in flight. */
export interface ResultCardLaunchState {
  ready: boolean;
  busy: boolean;
  launched: boolean;
  error: string;
  dueNgn: number | null;
  balanceNgn: number | null;
}
export type ResultCardLaunchOutcome = 'launched' | 'following' | 'failed' | 'skipped';

export function ResultCard({
  result,
  adFormats,
  formatFallbackFrom,
  onChangeStyle,
  onResultChange,
  onLaunched,
  onQuickReply,
  onFreeTextReply,
  onTopUp,
  onSubmitWhatsapp,
  onSubmitMetaConnectionWhatsapp,
  onChooseGenerate,
  onChooseConcepts,
  onChooseUpload,
  onChooseRecomposite,
  onChooseDraft,
  onChooseAiVideo,
  creativePaths,
  briefText,
  onChooseVariants,
  onChooseOwnAudience,
  onChooseDestination,
  stale,
  busy,
  onPickPlatform,
  onLaunchState,
  registerLaunch,
  onOpenCampaigns,
}: {
  result: LaunchFromMessageResult;
  adFormats: AdFormat[];
  // Set only when the user picked a specific format up front (the new
  // style_choice step) and generation actually fell through to a different
  // one — see runGeneration's own comment for why that can legitimately
  // happen (the chosen format's content step failed for this specific ad).
  formatFallbackFrom?: string;
  /** The campaign wizard's way back to its Style step ("Change style" beside the style tag). */
  onChangeStyle?: () => void;
  onResultChange: (result: LaunchFromMessageResult) => void;
  onLaunched: () => void;
  onQuickReply: (text: string) => void;
  /** Passed only where there is no chat composer to answer in (the campaign wizard): shows
   *  a text box under Jane's open questions. */
  onFreeTextReply?: (text: string) => void;
  onTopUp: () => void;
  onSubmitWhatsapp: (number: string) => void;
  onSubmitMetaConnectionWhatsapp: (number: string) => void;
  onChooseGenerate: () => void;
  onChooseConcepts?: (n: number) => void;
  onChooseUpload: () => void;
  onChooseRecomposite: () => void;
  onChooseDraft: (draftId: string) => void;
  onChooseAiVideo?: (url: string, provenance: CreativeProvenanceInput) => void;
  creativePaths?: CreativePathsInfo | null;
  briefText?: string;
  onChooseVariants: (variants: PlanVariant[], variantGroupId: string) => void;
  onChooseOwnAudience: (audience: string) => void;
  onChooseDestination: (answer: {
    destination_type: string;
    destination_value: string;
    destination_cta: string;
  }) => void;
  // True for every result card except the newest — see PromptCard above.
  stale?: boolean;
  // The chat-level in-flight flag — threaded down to ChooseDestination so its
  // "Use this" button can show it's actually working instead of sitting there
  // unchanged while the request runs in the background (the only other
  // feedback is a typing-dots bubble the viewport auto-scrolls to, far from
  // where the user just clicked).
  busy?: boolean;
  // Lets the "Runs on X — Not right?" line on an already-generated plan
  // actually switch platforms, instead of just saying "ask again" with
  // nothing to click. Sets the same preferred-platform state the composer's
  // own PLATFORM chips use, then resends the brief so Jane replans with it.
  onPickPlatform?: (platform: '' | 'meta' | 'tiktok' | 'google') => void;
  /** Reports whether this plan could launch right now — see ResultCardLaunchState. */
  onLaunchState?: (state: ResultCardLaunchState) => void;
  /** Hands the parent this card's own launch (the exact same path as its Launch
   *  button, checks and all), or null on unmount. */
  registerLaunch?: (launch: (() => Promise<ResultCardLaunchOutcome>) | null) => void;
  // Shown once the ad is created: takes the owner to the Campaigns list, where it
  // is switched on.
  onOpenCampaigns?: () => void;
}) {
  const [launching, setLaunching] = useState(false);
  const [planChecks, setPlanChecks] = useState<PlanChecksState>({
    blocked: false,
    allowOutOfArea: false,
    canLaunch: true,
  });
  const launchBlocked = planChecks.blocked || !planChecks.canLaunch;
  // Edits sitting unsaved in the review panel are NOT on the stored plan, so a launch
  // now would run Jane's original ad while the screen shows the client's version.
  const [unsavedEdits, setUnsavedEdits] = useState(false);
  const [launchError, setLaunchError] = useState('');
  // Google video ads: YouTube is still processing the video. The launch is tried again on its own.
  const [videoWait, setVideoWait] = useState('');
  const videoRetry = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (videoRetry.current) clearTimeout(videoRetry.current);
    },
    []
  );
  // A launch still being worked on server-side (a video ad is prepared first and can
  // take minutes — longer than the connection lasts). While true the card says so and
  // follows the plan's real status, instead of calling it failed / "already launched".
  const [followingLaunch, setFollowingLaunch] = useState(false);
  const followTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (followTimer.current) clearTimeout(followTimer.current);
    },
    []
  );
  const followLaunch = (planId: string, startedAt = Date.now()) => {
    if (followTimer.current) clearTimeout(followTimer.current);
    setFollowingLaunch(true);
    setLaunchError('');
    const tick = async () => {
      let st: Awaited<ReturnType<typeof CampaignService.getPlanStatus>> | null = null;
      try {
        st = await CampaignService.getPlanStatus(planId);
      } catch {
        st = null; // a blip — keep following
      }
      if (st?.status === 'launched') {
        setFollowingLaunch(false);
        window.dispatchEvent(new Event('ad-wallet-changed'));
        onResultChange({
          ...result,
          stage: 'launched',
          launch: {
            campaign_id: st.campaign_id,
            status: 'paused',
            note:
              st.launch_note || 'It is now with the platform for its usual ad review before it starts showing.',
            ads_manager_url: '',
            platform: (st.platform || undefined) as 'tiktok' | 'meta' | 'google' | undefined,
          },
        });
        onLaunched();
        return;
      }
      if (st && st.status !== 'launching') {
        setFollowingLaunch(false);
        if (st.status === 'pending') {
          setLaunchError(
            st.last_launch_error
              ? `The launch didn't go through. ${st.last_launch_error} Nothing was charged — you can launch again.`
              : "The launch didn't go through. Nothing was charged — you can launch again."
          );
        } else if (st.status === 'expired') {
          setLaunchError('This plan has expired — describe the campaign to Jane again to make a fresh one.');
        }
        return;
      }
      if (Date.now() - startedAt > 15 * 60 * 1000) {
        setFollowingLaunch(false);
        setLaunchError(
          "This is taking longer than usual. Check Campaign Manager → Campaigns in a few minutes — don't launch again, so it isn't created twice."
        );
        return;
      }
      followTimer.current = setTimeout(() => void tick(), 8000);
    };
    void tick();
  };
  // Coming back to a plan whose launch is underway or already done (a refresh, a
  // resumed draft): show where it really stands rather than offering Launch again.
  useEffect(() => {
    if (result.stage !== 'planned' || !result.plan_id) return;
    const planId = result.plan_id;
    CampaignService.getPlanStatus(planId)
      .then((st) => {
        if (st.status === 'launched' || st.status === 'launching') followLaunch(planId);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result.plan_id]);
  // Pre-existing rules-of-hooks bug: these two were declared after several early
  // returns below (meta_connection_ads_no_whatsapp, choose_creative_source, etc.),
  // meaning React skipped them whenever an earlier stage matched — moved up here
  // alongside the other hooks so every render calls the same hooks in the same order.
  const [fixingWhatsapp, setFixingWhatsapp] = useState(false);
  const [whatsappFix, setWhatsappFix] = useState('');

  // Every stage below is a QUESTION Jane asked, as opposed to the plan/launch card
  // further down. Gathered into one function so a superseded one can be rendered
  // inert in a single place (PromptCard) instead of each card growing its own
  // disabled state — and so a new prompt stage gets that behaviour for free.
  const confirmLaunch = async (): Promise<ResultCardLaunchOutcome> => {
    if (launching || followingLaunch || unsavedEdits || !result.plan_id || launchBlocked) return 'skipped';
    setLaunchError('');
    setLaunching(true);
    try {
      const launched = await CampaignService.launchPlan(result.plan_id, planChecks.allowOutOfArea);
      // Launching debits the ad wallet in full, so the header badge is now stale.
      window.dispatchEvent(new Event('ad-wallet-changed'));
      setVideoWait('');
      onResultChange(launched);
      onLaunched();
      return 'launched';
    } catch (e) {
      if (launchStillRunning(e)) {
        followLaunch(result.plan_id);
        return 'following';
      }
      const msg = extractErrorMessage(e, 'Could not launch this campaign, please try again.');
      if (/Getting your video ready on YouTube/.test(msg)) {
        setVideoWait(msg);
        if (videoRetry.current) clearTimeout(videoRetry.current);
        videoRetry.current = setTimeout(() => void confirmLaunchRef.current(), 20000);
        return 'following';
      }
      setVideoWait('');
      setLaunchError(msg);
      // Meta's own pre-flight rejection when the number Jane has on file isn't actually
      // linked to the Page yet (a real, live-validated error, not guessed) — offer the
      // fix right here instead of a dead error the client can only retry blindly.
      setFixingWhatsapp(isWhatsappNumberError(msg));
      return 'failed';
    } finally {
      setLaunching(false);
    }
  };
  // "Launch all" (the wizard) runs this card's own launch, so every check above applies.
  // Declared before the early returns below: hooks can't follow them.
  const confirmLaunchRef = useRef(confirmLaunch);
  useEffect(() => {
    confirmLaunchRef.current = confirmLaunch;
  });
  useEffect(() => {
    if (!registerLaunch) return;
    registerLaunch(() => confirmLaunchRef.current());
    return () => registerLaunch(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const launchReady =
    result.stage === 'planned' && !!result.plan_id && !launchBlocked && !unsavedEdits && !launching && !followingLaunch;
  const dueNgn = result.wallet ? (result.wallet.total_due_ngn ?? result.wallet.budget_ngn ?? null) : null;
  const balanceNgn = result.wallet?.balance_ngn ?? null;
  useEffect(() => {
    onLaunchState?.({
      ready: launchReady,
      busy: launching || followingLaunch,
      launched: result.stage === 'launched',
      error: launchError,
      dueNgn,
      balanceNgn,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [launchReady, launching, followingLaunch, result.stage, launchError, dueNgn, balanceNgn]);

  const renderPrompt = (): React.ReactNode => {
    if (result.stage === 'need_whatsapp') {
      return <NeedWhatsapp question={result.question} onSubmit={onSubmitWhatsapp} />;
    }
    if (result.stage === 'choose_destination' && result.destination_options) {
      return (
        <div>
          {/* Same reason choose_creative_source shows it: Jane's geography/audience call is
              confirmed back to the client before they commit, never silently decided. */}
          {result.explanation && <JaneBubble>{result.explanation}</JaneBubble>}
          <ChooseDestination
            options={result.destination_options}
            ctaChoices={result.cta_choices || []}
            selected={result.selected}
            error={result.error}
            onSubmit={onChooseDestination}
            busy={busy}
          />
        </div>
      );
    }

    if (result.stage === 'choose_creative_source') {
      return (
        <div>
          {/* Jane's geography/audience call (jane-strategy-extraction §7.6) is required to be
              confirmed back to the client, never silently decided — this is the point she'd
              otherwise reach "ready" and skip straight to image selection with the client never
              seeing (or able to correct) where she's decided to target. */}
          {result.explanation && <JaneBubble>{result.explanation}</JaneBubble>}
          <ChooseCreativeSource
            drafts={result.creative_options?.drafts || []}
            onGenerate={onChooseGenerate}
            onTestConcepts={onChooseConcepts}
            maxConcepts={result.creative_options?.max_concepts ?? 1}
            onUpload={onChooseUpload}
            onRecomposite={onChooseRecomposite}
            onPickDraft={onChooseDraft}
            onPickAiVideo={onChooseAiVideo}
            info={creativePaths ?? null}
            description={briefText ?? ''}
          />
        </div>
      );
    }

    if (result.stage === 'choose_plan_variant' && result.plan_variants) {
      const groupId = result.variant_group_id || '';
      return (
        <PlanVariantCards
          variantSet={result.plan_variants}
          onConfirm={(variants) => onChooseVariants(variants, groupId)}
          onConfirmOwnAudience={onChooseOwnAudience}
        />
      );
    }

    if (result.stage === 'need_more') {
      // need_more now covers three distinct questions (nl.py asks business identity, THEN
      // the objective/offer_type, THEN budget — in that order) — chips only make sense for
      // the objective and budget questions, so gate on what's actually missing instead of
      // assuming. Nothing to suggest for "what would you like to promote?" — that needs
      // free text, not a quick reply.
      const asksForObjective = result.understood?.missing?.includes('offer_type');
      const asksForBudget = result.understood?.missing?.includes('budget_ngn');
      return (
        <div>
          <JaneBubble>{result.question || 'Could you tell me a bit more, especially your budget?'}</JaneBubble>
          {asksForObjective && <QuickReplyChips chips={OBJECTIVE_REPLY_CHIPS} onPick={onQuickReply} />}
          {asksForBudget && <QuickReplyChips chips={BUDGET_REPLY_CHIPS} onPick={onQuickReply} />}
          {onFreeTextReply && <FreeTextReply onSend={onFreeTextReply} />}
        </div>
      );
    }
    if (result.stage === 'advise') {
      return (
        <JaneBubble>
          {result.advice?.reason || "That budget's a little low to run well, want to bump it up?"}
        </JaneBubble>
      );
    }
    if (result.stage === 'need_facebook_page') {
      // Legacy stage — only ever rendered from an OLD saved thread message; the
      // backend no longer emits it (superseded by the meta_connection_* states below).
      return (
        <div>
          <JaneBubble>
            {result.question ||
              "Connect your Facebook Page (with WhatsApp linked to it) so leads reach you, then come back and I'll launch."}
          </JaneBubble>
          <div className="camp-indent" style={{ marginLeft: 40, marginTop: 8 }}>
            <ConnectMetaAdsLink>Connect Facebook Page →</ConnectMetaAdsLink>
          </div>
        </div>
      );
    }

    // Per-Brand Page Connection plan — six explicit states (never inferred from one
    // boolean), checked before Jane even builds a plan. Each state below is framed
    // as "progress not restart": what's already true stays true, one reason, one tap.
    if (result.stage === 'meta_connection_none') {
      return (
        <div>
          <JaneBubble>
            To run real ads, I need your Facebook Page connected with ads permission — this makes sure the ad runs from
            YOUR Page, not a shared one, so followers and replies come to you.
          </JaneBubble>
          <div className="camp-indent" style={{ marginLeft: 40, marginTop: 8 }}>
            <ConnectMetaAdsLink>Connect Facebook Page →</ConnectMetaAdsLink>
          </div>
        </div>
      );
    }
    if (result.stage === 'meta_connection_content_only') {
      return (
        <div>
          <JaneBubble>
            You&rsquo;re already connected for posting — running ads just needs one more permission from Facebook
            (advertising access), on top of what you&rsquo;ve already granted.
          </JaneBubble>
          <div className="camp-indent" style={{ marginLeft: 40, marginTop: 8 }}>
            <ConnectMetaAdsLink>Add ads permission →</ConnectMetaAdsLink>
          </div>
        </div>
      );
    }
    if (result.stage === 'meta_connection_expired') {
      return (
        <div>
          <JaneBubble>
            {result.page_name ? `Your connection to ${result.page_name} needs` : 'Your Facebook connection needs'}{' '}
            refreshing — a permission may have been changed or revoked. Reconnect and I&rsquo;ll pick up right where we
            left off.
          </JaneBubble>
          <div className="camp-indent" style={{ marginLeft: 40, marginTop: 8 }}>
            <ConnectMetaAdsLink>Reconnect Facebook Page →</ConnectMetaAdsLink>
          </div>
        </div>
      );
    }
    // Meta refused to grant URI advertising access to the Page — the token and the
    // permissions are fine, so offering "Reconnect" (as meta_connection_expired does)
    // sends the client round a loop that re-runs the identical refused call. Name the
    // one thing they can actually change: their own role on the Page.
    if (result.stage === 'meta_connection_page_not_shared') {
      return (
        <div>
          <JaneBubble>
            Almost there — Facebook needs you to approve URI Social&rsquo;s business account, <b>Uri Creative</b>, as a
            partner on {result.page_name || 'your Page'} before I can run ads from it. We&rsquo;ve sent the request:
            open Meta Business Suite, go to <b>Settings → Requests</b>, and approve Uri Creative. Then come back and
            continue — no need to reconnect.
          </JaneBubble>
          <div className="camp-indent" style={{ marginLeft: 40, marginTop: 8 }}>
            <a
              href={META_REQUESTS_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: '#C2185B', fontWeight: 700, fontSize: 13.5 }}
            >
              Open requests in Meta Business Suite →
            </a>
          </div>
        </div>
      );
    }
    if (result.stage === 'meta_connection_no_page') {
      return (
        <JaneBubble>
          Ads need a Facebook Page behind them, and your account doesn&rsquo;t have one yet. Create a Page in Facebook
          first, then come back and reconnect.
        </JaneBubble>
      );
    }
    if (result.stage === 'meta_connection_ads_no_whatsapp') {
      return (
        <NeedWhatsapp
          question={
            `${result.page_name ? `${result.page_name} is` : 'Your ads permission is'} connected — ` +
            "just need the WhatsApp number leads should message. That's it — ads route through a plain " +
            'WhatsApp link, so there is no separate Facebook Page linking step to do afterward.'
          }
          onSubmit={onSubmitMetaConnectionWhatsapp}
          showConnectedAccountsLink
        />
      );
    }
    if (result.stage === 'tiktok_needs_video') {
      return (
        <JaneBubble>
          TikTok needs either a video, or at least 2 photos for a carousel ad. Attach a video (upload your own, or ask
          me to generate one), or use &ldquo;Add carousel photos&rdquo; after attaching a first photo — you can select
          several at once — then send your message again.
        </JaneBubble>
      );
    }
    if (result.stage === 'tiktok_not_configured') {
      return <JaneBubble>TikTok Ads isn&rsquo;t connected right now — try again shortly.</JaneBubble>;
    }
    if (result.stage === 'tiktok_connection_no_whatsapp') {
      return (
        <JaneBubble>
          {result.question || 'I need a WhatsApp number to run this TikTok ad.'}{' '}
          <a href="/workspace/?tab=connections" style={{ color: PINK, fontWeight: 600 }}>
            Open Connected Accounts →
          </a>
        </JaneBubble>
      );
    }
    if (
      result.stage === 'google_not_connected' ||
      result.stage === 'google_budget_too_low' ||
      result.stage === 'google_connection_no_whatsapp'
    ) {
      return (
        <JaneBubble>
          {result.question || 'Google can’t run this as asked yet.'}
          {result.stage !== 'google_budget_too_low' && (
            <>
              {' '}
              <a href="/workspace/?tab=connections" style={{ color: PINK, fontWeight: 600 }}>
                Open Connected Accounts →
              </a>
            </>
          )}
        </JaneBubble>
      );
    }
    return null;
  };

  const prompt = renderPrompt();
  if (prompt) return <PromptCard stale={stale}>{prompt}</PromptCard>;

  const submitWhatsappFixAndRetry = async () => {
    const clean = whatsappFix.trim();
    if (!clean || launching) return;
    setLaunching(true);
    setLaunchError('');
    try {
      // Saves to the brand's own settings — the SAME place the launch path reads the
      // number from (resolve_ads_page_for_launch -> get_brand_whatsapp). This used to
      // call setMetaConnectionWhatsapp, which writes to the per-brand Meta *connection*
      // row; since every brand now launches from URI's shared Page, most brands have no
      // such row, so saving here just 409'd with meta_connection_none and the number
      // never reached the launch at all. Live-reported.
      await CampaignService.setWhatsapp(clean);
      setFixingWhatsapp(false);
      setWhatsappFix('');
      const launched = await CampaignService.launchPlan(result.plan_id!, planChecks.allowOutOfArea);
      window.dispatchEvent(new Event('ad-wallet-changed'));
      onResultChange(launched);
      onLaunched();
    } catch (e) {
      const msg = extractErrorMessage(e, "That didn't work — please try again.");
      setLaunchError(msg);
      setFixingWhatsapp(isWhatsappNumberError(msg));
    } finally {
      setLaunching(false);
    }
  };

  const { plan, creative, wallet } = result;
  const geoLabel = plan?.geo?.pins?.length
    ? plan.geo.pins.map((x) => x.name).join(', ')
    : plan?.geo?.fallback_area
      ? `All of ${plan.geo.fallback_area}`
      : '';
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
      <div
        style={{
          width: 30,
          height: 30,
          borderRadius: '50%',
          flexShrink: 0,
          background: `linear-gradient(135deg,${PINK},#8E1545)`,
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontWeight: 800,
          fontSize: 13,
        }}
      >
        J
      </div>
      <div
        style={{
          maxWidth: 560,
          flex: 1,
          border: '1px solid #eee',
          borderRadius: 14,
          overflow: 'hidden',
          background: '#fff',
        }}
      >
        {plan?.platforms?.[0]?.platform && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              padding: '9px 16px',
              background: '#1a0a12',
              color: '#fff',
              fontSize: 12.5,
            }}
          >
            <span style={{ opacity: 0.7, fontWeight: 600 }}>Runs on</span>
            <strong style={{ fontWeight: 800 }}>
              {runsOnLabel(plan.platforms[0].platform, plan.google_keyword_context?.placement)}
            </strong>
            {/* Used to just say "pick another platform below and ask again" with
                nothing actually below it to pick — the only way to change it was
                typing a fresh message and hoping Jane's NL parse caught the intent.
                These call the same setPreferredPlatform the composer's own PLATFORM
                chips use, then resend the brief so Jane replans with it explicitly. */}
            {result.stage === 'planned' && onPickPlatform && (
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
                <span style={{ opacity: 0.7, fontSize: 11.5 }}>Not right?</span>
                {(['meta', 'tiktok', 'google'] as const)
                  .filter((p) => p !== plan.platforms[0].platform)
                  .map((p) => (
                    <button
                      key={p}
                      type="button"
                      disabled={busy}
                      onClick={() => onPickPlatform(p)}
                      style={{
                        background: 'rgba(255,255,255,0.12)',
                        border: '1px solid rgba(255,255,255,0.3)',
                        color: '#fff',
                        borderRadius: 20,
                        padding: '3px 10px',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: busy ? 'default' : 'pointer',
                        opacity: busy ? 0.5 : 1,
                      }}
                    >
                      {platformChoice(p).label}
                    </button>
                  ))}
              </div>
            )}
          </div>
        )}
        {plan?.platforms?.[0]?.platform === 'google' && (
          <GooglePlacementPreview
            placement={(plan.google_keyword_context?.placement as GooglePlacement) || 'search'}
            ad={{
              headline: creative?.headline,
              text: creative?.primary_text,
              imageUrl:
                creative?.video_still_url ||
                (creative?.image_url && !creative.is_video ? creative.image_url : undefined),
              // A video ad: a pasted YouTube video, or the owner's own (plays until a still exists).
              isVideo: Boolean(creative?.is_video || creative?.youtube_video_id),
              videoUrl: creative?.is_video ? creative.image_url : undefined,
              business: plan.google_keyword_context?.business_name,
            }}
          />
        )}
        {creative?.image_url && plan?.platforms?.[0]?.platform !== 'google' && !result.concepts?.length && (
          <ZoomableImage
            src={creative.image_url}
            alt="campaign visual"
            isVideo={creative.is_video}
            style={{ width: '100%', display: 'block', maxHeight: 320, objectFit: 'contain', background: '#f5f5f5' }}
          />
        )}
        {creative?.image_url && plan?.platforms?.[0]?.platform === 'meta' && (
          <AdTestBuilder
            planId={result.stage === 'planned' ? result.plan_id : undefined}
            main={creative}
            concepts={result.concepts ?? []}
            layout={result.ad_layout ?? 'single_ad_set'}
            adSetCount={result.ad_set_count ?? 0}
            recommended={result.recommended_structure ?? null}
            canSplit={!!result.can_split}
            dailyNgn={plan.platforms[0].budget_ngn / Math.max(1, plan.platforms[0].days)}
            description={briefText ?? ''}
            wanted={result.concepts_wanted ?? 0}
            onChange={(next) => onResultChange({ ...result, ...next })}
          />
        )}
        <div style={{ padding: 16 }}>
          {!result.concepts?.length && (
            <>
              <p style={{ margin: '0 0 4px', fontWeight: 800, fontSize: 15, color: '#1a0a12' }}>{creative?.headline}</p>
              <p style={{ margin: '0 0 12px', fontSize: 13, color: '#555', lineHeight: 1.5 }}>
                {creative?.primary_text}
              </p>
            </>
          )}
          {creative?.vsg01_format_id &&
            !result.concepts?.length &&
            (() => {
              const usedFormat = adFormats.find((f) => f.format_id === creative.vsg01_format_id);
              if (!usedFormat) return null;
              const fallbackFrom = formatFallbackFrom
                ? adFormats.find((f) => f.format_id === formatFallbackFrom)
                : undefined;
              return <UsedStyleTag format={usedFormat} fallbackFrom={fallbackFrom} onChange={onChangeStyle} />;
            })()}
          {plan?.explanation && withoutQuestions(plan.explanation) && (
            <div style={{ margin: '14px 0 12px' }}>
              <p
                style={{
                  margin: '0 0 4px',
                  fontSize: 10.5,
                  fontWeight: 700,
                  letterSpacing: 0.6,
                  textTransform: 'uppercase',
                  color: '#999',
                }}
              >
                Why this plan
              </p>
              <p style={{ margin: 0, fontSize: 13, color: '#555', lineHeight: 1.55 }}>
                {withoutQuestions(plan.explanation)}
              </p>
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {plan?.platforms?.map((p, i) => (
              <span
                key={i}
                style={{
                  fontSize: 11.5,
                  fontWeight: 700,
                  padding: '4px 10px',
                  borderRadius: 20,
                  background: '#fce4ec',
                  color: PINK,
                  lineHeight: 1.3,
                }}
              >
                {naira(p.budget_ngn)} · {p.days} {p.days === 1 ? 'day' : 'days'}
              </span>
            ))}
            {geoLabel && plan?.platforms?.[0]?.platform !== 'tiktok' ? (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 11.5,
                  fontWeight: 600,
                  padding: '4px 10px',
                  borderRadius: 20,
                  background: '#f0eded',
                  color: '#666',
                  lineHeight: 1.3,
                }}
              >
                <MapPin size={12} strokeWidth={2} style={{ flexShrink: 0 }} />
                {geoLabel}
              </span>
            ) : null}
          </div>
          {(() => {
            // Where taps land follows the destination the client chose. The brand's saved
            // WhatsApp number is on file for every campaign, so printing it unconditionally
            // told website/link campaigns their leads went to WhatsApp.
            const dest = result.destination_type || 'whatsapp';
            const line: React.CSSProperties = { margin: '0 0 12px', fontSize: 12, color: '#666' };
            if (dest === 'whatsapp') {
              return result.whatsapp_number ? (
                <p style={line}>
                  💬 Leads message <strong>+{result.whatsapp_number}</strong> on WhatsApp
                </p>
              ) : null;
            }
            const label =
              dest === 'website'
                ? '🌐 Taps open your website'
                : dest === 'instagram_dm'
                  ? '📩 Taps land in your Instagram DMs'
                  : '🔗 Taps open your link';
            return (
              <p style={line}>
                {label}
                {result.destination_link ? (
                  <>
                    {' '}
                    — <strong>{result.destination_link}</strong>
                  </>
                ) : null}
              </p>
            );
          })()}
          {(result.warnings ?? []).map((w) => (
            <div
              key={w}
              style={{
                background: '#fff4e5',
                border: '1px solid #f5c98a',
                borderRadius: 10,
                padding: '10px 12px',
                margin: '0 0 12px',
                fontSize: 12.5,
                color: '#7a4a00',
                whiteSpace: 'pre-line',
                lineHeight: 1.5,
              }}
            >
              ⚠️ {w}
            </div>
          ))}
          {result.summary && (
            <CampaignReview summary={result.summary} edited={result.plan_edited && result.summary_stale} />
          )}
          {result.stage === 'planned' && result.plan_id && (
            <PlanChecksPanel
              planId={result.plan_id}
              refreshKey={JSON.stringify([result.summary ?? '', result.concepts?.length ?? 0, result.ad_layout ?? ''])}
              onState={setPlanChecks}
            />
          )}
          {result.stage === 'planned' ? (
            <div style={{ background: '#fdf8f3', border: '1px solid #f0e3d0', borderRadius: 10, padding: '10px 12px' }}>
              {/* One number: what actually leaves the wallet, which IS the budget the
                  client stated. URI's fee is taken out of that budget before the
                  campaign is planned, so there is nothing to add on and nothing to
                  itemise. This used to read "X ad spend + Y service fee = Z from your
                  wallet", which asked them to fund more than the figure they gave. */}
              {wallet && <BudgetBreakdown wallet={wallet} />}
              {wallet && (
                <p style={{ margin: '0 0 8px', fontSize: 12, color: '#777', lineHeight: 1.5 }}>
                  <strong>{naira(wallet.total_due_ngn ?? wallet.budget_ngn)}</strong> from your wallet
                  {wallet.google_billing === 'own' ? (
                    <>
                      {' '}
                      — URI&rsquo;s fee. Google bills your own Google Ads account for the{' '}
                      <strong>{naira(wallet.ad_spend_ngn ?? wallet.budget_ngn)}</strong> ad spend.
                    </>
                  ) : wallet.google_billing === 'uri' ? (
                    <> — covers everything. Runs in URI&rsquo;s Google Ads account; there&rsquo;s no Google bill.</>
                  ) : null}
                </p>
              )}
              {wallet && !wallet.sufficient && (
                <>
                  <p style={{ margin: '0 0 8px', fontSize: 12.5, color: '#a15c00' }}>
                    You&rsquo;ll need {naira(wallet.total_due_ngn ?? wallet.budget_ngn)} in your wallet to run this —
                    you have {naira(wallet.balance_ngn)} now.
                  </p>
                  <button
                    onClick={onTopUp}
                    style={{
                      width: '100%',
                      marginBottom: 8,
                      border: `1.5px solid ${PINK}`,
                      borderRadius: 10,
                      padding: '9px 14px',
                      fontWeight: 700,
                      fontSize: 13,
                      cursor: 'pointer',
                      background: '#fff',
                      color: PINK,
                    }}
                  >
                    Top up wallet
                  </button>
                </>
              )}
              <button
                onClick={confirmLaunch}
                disabled={launching || followingLaunch || unsavedEdits || launchBlocked}
                title={
                  unsavedEdits
                    ? 'Save your changes first — otherwise the original ad launches'
                    : launchBlocked
                      ? 'Resolve the issues above first'
                      : undefined
                }
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 7,
                  border: 'none',
                  borderRadius: 10,
                  padding: '10px 14px',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: launching || followingLaunch || unsavedEdits || launchBlocked ? 'default' : 'pointer',
                  background:
                    launching || followingLaunch || unsavedEdits || launchBlocked
                      ? '#eee'
                      : `linear-gradient(135deg,${PINK},#8E1545)`,
                  color: launching || followingLaunch || unsavedEdits || launchBlocked ? '#999' : '#fff',
                }}
              >
                {followingLaunch ? (
                  'Launching… video ads can take a few minutes'
                ) : launching ? (
                  'Launching…'
                ) : unsavedEdits ? (
                  'Save your changes first'
                ) : (
                  <>
                    <Check size={14} strokeWidth={2.5} />
                    <span>
                      Looks good — launch on{' '}
                      {runsOnLabel(plan?.platforms?.[0]?.platform, plan?.google_keyword_context?.placement)}
                    </span>
                  </>
                )}
              </button>
              {videoWait && (
                <div
                  role="status"
                  style={{
                    marginTop: 8,
                    display: 'flex',
                    gap: 9,
                    alignItems: 'flex-start',
                    background: 'rgba(194,24,91,.05)',
                    border: '1px solid #f6c9db',
                    borderRadius: 10,
                    padding: '9px 11px',
                    fontSize: 12.5,
                    color: '#4a4245',
                    lineHeight: 1.5,
                  }}
                >
                  <span
                    aria-hidden
                    style={{
                      width: 14,
                      height: 14,
                      marginTop: 2,
                      flexShrink: 0,
                      borderRadius: '50%',
                      border: '2px solid #f3c6d8',
                      borderTopColor: '#C2185B',
                      animation: 'wzVidSpin 0.9s linear infinite',
                    }}
                  />
                  <style>{`@keyframes wzVidSpin{to{transform:rotate(360deg)}}`}</style>
                  <span>{videoWait} Keep this page open.</span>
                </div>
              )}
              {launchError && (
                <p style={{ margin: '8px 0 0', fontSize: 12, color: '#c62828', whiteSpace: 'pre-line' }}>
                  {launchError}
                </p>
              )}
              {fixingWhatsapp && (
                <div style={{ marginTop: 8 }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      value={whatsappFix}
                      onChange={(e) => setWhatsappFix(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && submitWhatsappFixAndRetry()}
                      placeholder="e.g. 0803 123 4567"
                      inputMode="tel"
                      style={{
                        flex: 1,
                        border: '1.5px solid #e0dcd9',
                        borderRadius: 20,
                        padding: '8px 14px',
                        fontSize: 13,
                        outline: 'none',
                      }}
                    />
                    <button
                      onClick={submitWhatsappFixAndRetry}
                      disabled={!whatsappFix.trim() || launching}
                      style={{
                        background: PINK,
                        border: 'none',
                        color: '#fff',
                        borderRadius: 20,
                        padding: '8px 18px',
                        fontSize: 13,
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        cursor: whatsappFix.trim() && !launching ? 'pointer' : 'default',
                        opacity: whatsappFix.trim() && !launching ? 1 : 0.5,
                      }}
                    >
                      Save &amp; retry
                    </button>
                  </div>
                  <ConnectedAccountsWhatsappLink />
                </div>
              )}
            </div>
          ) : null}
          {result.stage === 'planned' && result.plan_id && !followingLaunch && (
            <PlanReviewPanel
              planId={result.plan_id}
              // TikTok names states and cities, not neighbourhoods, so the pockets Jane
              // plans on (Ikoyi, Lekki, ...) are not something the client can review here.
              hiddenFieldKeys={result.plan?.platforms?.[0]?.platform === 'tiktok' ? ['locations'] : undefined}
              refreshKey={`${result.creative?.headline ?? ''}|${result.creative?.primary_text ?? ''}`}
              onDirtyChange={setUnsavedEdits}
              onSaved={(refreshed) =>
                onResultChange({
                  ...result,
                  plan_edited: refreshed.plan_edited,
                  // Only the parts the save recomputed — never blow away the rest of
                  // the planning payload the card still needs.
                  plan:
                    result.plan && refreshed.plan
                      ? ({ ...result.plan, ...(refreshed.plan as object) } as typeof result.plan)
                      : result.plan,
                  creative: (refreshed.creative as typeof result.creative) ?? result.creative,
                  // Rebuilt from the edited plan. Keep the old one only if the rebuild
                  // failed — the banner below then says the reasoning is Jane's original.
                  summary: (refreshed.summary as typeof result.summary) ?? result.summary,
                  summary_stale: !refreshed.summary,
                })
              }
            />
          )}
          {result.stage === 'planned' && result.plan_id && (
            <PlanAskBox
              planId={result.plan_id}
              onPlanUpdated={(updates) => onResultChange({ ...result, ...updates })}
            />
          )}
          {result.stage !== 'planned' && (
            <div
              style={{
                background: '#f6fbf6',
                border: '1px solid #cde9cd',
                borderRadius: 10,
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <p style={{ margin: 0, fontSize: 12.5, color: '#2e7d32', fontWeight: 700, flex: '1 1 220px' }}>
                <Check size={13} strokeWidth={2.5} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                Your ad is live. Activate your ads in &ldquo;Campaigns&rdquo; to go live.
              </p>
              {onOpenCampaigns && (
                <button
                  type="button"
                  onClick={onOpenCampaigns}
                  style={{
                    border: 'none',
                    background: '#2e7d32',
                    color: '#fff',
                    borderRadius: 9,
                    padding: '7px 15px',
                    fontSize: 12,
                    fontWeight: 800,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  Go to Campaigns
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Where the budget goes. The plan above is built on the ad spend (what the ads
 * themselves get), so it reads ₦6,300 when the owner typed ₦7,000 — this says
 * why, in one glance, instead of leaving them to wonder where ₦700 went.
 */
function BudgetBreakdown({ wallet }: { wallet: NonNullable<LaunchFromMessageResult['wallet']> }) {
  const ads = wallet.ad_spend_ngn ?? wallet.budget_ngn;
  const own = wallet.google_billing === 'own';
  const due = wallet.total_due_ngn ?? ads;
  const fee = Math.round((own ? due : due - ads) * 100) / 100;
  if (!ads || fee <= 0) return null;
  const total = ads + fee;
  const row = (label: string, value: number, hint: string, strong = false) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'baseline' }}>
      <span style={{ color: strong ? '#1a0a12' : '#555', fontWeight: strong ? 700 : 500 }}>
        {label}
        {hint && <span style={{ display: 'block', fontSize: 11, color: '#999', fontWeight: 400 }}>{hint}</span>}
      </span>
      <span style={{ fontWeight: strong ? 800 : 600, color: '#1a0a12', whiteSpace: 'nowrap' }}>{naira(value)}</span>
    </div>
  );
  return (
    <div
      style={{
        display: 'grid',
        gap: 7,
        fontSize: 12.5,
        background: '#fff',
        border: '1px solid #f0e3d0',
        borderRadius: 8,
        padding: '9px 11px',
        marginBottom: 9,
      }}
    >
      <div style={{ fontSize: 10.5, fontWeight: 800, color: '#a15c00', letterSpacing: 0.4 }}>
        WHERE YOUR BUDGET GOES
      </div>
      {row(
        'Your ads',
        ads,
        own
          ? 'Billed by Google to your Google Ads account. This is the figure in the plan above.'
          : 'What the ads themselves get to spend. This is the figure in the plan above.'
      )}
      {row('URI service', fee, 'Jane’s planning, the ad itself, and running and tracking it for you.')}
      <div style={{ borderTop: '1px dashed #eadfcd' }} />
      {row('Your budget', total, '', true)}
    </div>
  );
}

function walletTxnLabel(t: { type: string; campaign_id: string }): string {
  switch (t.type) {
    case 'topup':
      return 'Wallet top-up';
    case 'ad_spend':
      return 'Ad spend';
    case 'conversation_charge':
      return 'WhatsApp conversation';
    case 'refund':
      return 'Refund';
    default:
      return 'Adjustment';
  }
}

function fmtTxnDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function WalletTab({
  wallet,
  loading,
  onFunded,
}: {
  wallet: WalletInfo | null;
  loading: boolean;
  onFunded: () => void;
}) {
  const min = wallet?.min_topup_ngn ?? 5000;
  const [amount, setAmount] = useState<number>(min);
  const [funding, setFunding] = useState(false);
  const [error, setError] = useState('');
  const isMobile = useIsMobile();

  const presets = [5000, 10000, 20000, 50000];

  const topUp = async () => {
    if (funding) return;
    if (!amount || amount < min) {
      setError(`Minimum top-up is ${naira(min)}.`);
      return;
    }
    setError('');
    setFunding(true);
    try {
      const { checkout_url, reference } = await CampaignService.fundWallet(amount);
      if (checkout_url) {
        // Remember the reference BEFORE leaving. Squad's checkout can charge the card
        // and still show its own failure screen (their ValidateOTP 504'd on a real,
        // successful payment on 2026-09-09), in which case the customer closes it and
        // never returns with ?reference= — this is the only record that lets us settle
        // it from the truth instead of from their popup.
        writePendingTopup(reference, amount);
        window.location.href = checkout_url;
      } else {
        setError('Could not start the payment. Please try again.');
        setFunding(false);
      }
    } catch (e) {
      setError(extractErrorMessage(e, 'Could not start the payment. Please try again.'));
      setFunding(false);
    }
  };

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '14px 12px' : '18px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
        <p style={{ margin: 0, color: '#7a7270', fontSize: 12.5, minWidth: 0, flex: '1 1 200px' }}>
          Your prepaid wallet. Campaigns spend from this balance — top up before you launch.
        </p>
        <button
          onClick={onFunded}
          style={{
            marginLeft: isMobile ? 0 : 'auto',
            flexShrink: 0,
            background: '#fff',
            border: '1px solid #ece8e6',
            borderRadius: 10,
            padding: '7px 14px',
            fontSize: 12,
            fontWeight: 700,
            cursor: 'pointer',
            color: '#1a0a12',
          }}
        >
          <RotateCw size={12} strokeWidth={2} style={{ verticalAlign: '-2px', marginRight: 5 }} />
          Refresh
        </button>
      </div>

      {/* Balance */}
      <div
        style={{
          background: `linear-gradient(135deg,${PINK},#8E1545)`,
          borderRadius: 16,
          padding: isMobile ? '18px 16px' : '22px 24px',
          color: '#fff',
          marginBottom: 16,
        }}
      >
        <div style={{ fontSize: 12, opacity: 0.85, fontWeight: 700, letterSpacing: 0.3 }}>CURRENT BALANCE</div>
        <div style={{ fontSize: 32, fontWeight: 800, marginTop: 4 }}>
          {loading && !wallet ? '…' : naira(wallet?.balance_ngn ?? 0)}
        </div>
      </div>

      {/* Top up */}
      <div
        style={{
          border: '1px solid #ece8e6',
          borderRadius: 16,
          padding: 18,
          marginBottom: 16,
          background: '#fff',
        }}
      >
        <p style={{ margin: '0 0 12px', fontWeight: 800, fontSize: 13.5, color: '#1a0a12' }}>Add money</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {presets.map((p) => (
            <button
              key={p}
              onClick={() => {
                setAmount(p);
                setError('');
              }}
              style={{
                background: amount === p ? PINK : '#fff',
                color: amount === p ? '#fff' : PINK,
                border: `1.5px solid ${PINK}`,
                borderRadius: 20,
                padding: '6px 14px',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {naira(p)}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flex: '1 1 160px',
              border: '1px solid #ece8e6',
              borderRadius: 10,
              padding: '0 12px',
            }}
          >
            <span style={{ color: '#7a7270', fontSize: 15, fontWeight: 700 }}>₦</span>
            <input
              type="number"
              min={min}
              value={amount || ''}
              onChange={(e) => {
                setAmount(Number(e.target.value));
                setError('');
              }}
              style={{
                border: 'none',
                outline: 'none',
                padding: '11px 8px',
                fontSize: 15,
                width: '100%',
                color: '#1a0a12',
                fontFamily: 'inherit',
              }}
            />
          </div>
          <button
            onClick={topUp}
            disabled={funding}
            style={{
              padding: '11px 22px',
              border: 'none',
              borderRadius: 10,
              whiteSpace: 'nowrap',
              background: funding ? '#f0c6d6' : PINK,
              color: '#fff',
              fontWeight: 800,
              fontSize: 13.5,
              cursor: funding ? 'default' : 'pointer',
            }}
          >
            {funding ? 'Starting…' : 'Top up'}
          </button>
        </div>
        <p style={{ margin: '8px 0 0', fontSize: 11.5, color: error ? '#b91c1c' : '#9a9090' }}>
          {error || `Minimum ${naira(min)}. Secured by Squad — you'll be taken to a payment page.`}
        </p>
      </div>

      {/* Ledger */}
      <p style={{ margin: '0 0 10px', fontWeight: 800, fontSize: 13.5, color: '#1a0a12' }}>Recent activity</p>
      {loading && !wallet ? (
        <p style={{ color: '#9a9090', fontSize: 13 }}>Loading…</p>
      ) : !wallet?.transactions?.length ? (
        <EmptyState
          compact
          emoji="👛"
          notes={[`${naira(min)} minimum`, '🔒 Secured by Squad']}
          title="Top up once,"
          highlight="Jane spends wisely"
          body="Your wallet funds ads on Meta, TikTok and Google. Every naira shows here, spent or unspent."
          action={{ label: 'Top up wallet', onClick: topUp }}
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gap: 1,
            background: '#ece8e6',
            border: '1px solid #ece8e6',
            borderRadius: 16,
            overflow: 'hidden',
          }}
        >
          {wallet.transactions.map((t) => {
            const credit = t.amount_ngn >= 0;
            return (
              <div
                key={t.transaction_id}
                style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 14px', background: '#fff' }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1a0a12' }}>{walletTxnLabel(t)}</div>
                  <div style={{ fontSize: 11.5, color: '#9a9090' }}>{fmtTxnDate(t.created_at)}</div>
                </div>
                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: 800,
                    color: credit ? '#15803d' : '#b91c1c',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {credit ? '+' : '−'}
                  {naira(Math.abs(t.amount_ngn))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function BillingTab() {
  const [data, setData] = useState<BillingSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await CampaignService.billingSummary(from || undefined, to || undefined));
    } catch (e) {
      setError(extractErrorMessage(e, 'Could not load the billing report.'));
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    load();
    // load once on mount; re-runs are driven by the Apply button
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const download = async () => {
    setDownloading(true);
    try {
      await CampaignService.downloadBillingCsv(from || undefined, to || undefined);
    } catch (e) {
      setError(extractErrorMessage(e, 'Could not download the CSV.'));
    } finally {
      setDownloading(false);
    }
  };

  const t = data?.totals;
  const dateInput: React.CSSProperties = {
    border: '1px solid #ece8e6',
    borderRadius: 10,
    padding: '8px 10px',
    fontSize: 13,
    fontFamily: 'inherit',
    color: '#1a0a12',
  };

  const isMobile = useIsMobile();

  return (
    <div className="camp-pane" style={{ flex: 1, overflowY: 'auto', padding: isMobile ? '14px 12px' : '18px 24px' }}>
      <p style={{ margin: '0 0 14px', color: '#7a7270', fontSize: 12.5 }}>
        What each customer has spent on ads, what we billed them, and our margin. Numbers fill in as campaigns deliver.
      </p>

      {/* Filters */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end', marginBottom: 18 }}>
        <label style={{ fontSize: 11.5, color: '#7a7270' }}>
          From
          <br />
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={dateInput} />
        </label>
        <label style={{ fontSize: 11.5, color: '#7a7270' }}>
          To
          <br />
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={dateInput} />
        </label>
        <button
          onClick={load}
          disabled={loading}
          style={{
            border: 'none',
            borderRadius: 10,
            padding: '9px 18px',
            fontWeight: 800,
            fontSize: 13,
            cursor: 'pointer',
            background: PINK,
            color: '#fff',
          }}
        >
          {loading ? 'Loading…' : 'Apply'}
        </button>
        <button
          onClick={download}
          disabled={downloading || !data}
          style={{
            border: `1.5px solid ${PINK}`,
            borderRadius: 10,
            padding: '9px 16px',
            fontWeight: 700,
            fontSize: 13,
            cursor: 'pointer',
            background: '#fff',
            color: PINK,
            marginLeft: 'auto',
          }}
        >
          {downloading ? 'Preparing…' : '⤓ Download CSV'}
        </button>
      </div>

      {/* Totals */}
      {t && (
        <div
          style={
            isMobile
              ? { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, marginBottom: 18 }
              : { display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 18 }
          }
        >
          <TotalCard label="Customers" value={String(t.users)} />
          <TotalCard label="Real ad spend" value={naira(t.real_spend_ngn)} />
          <TotalCard label="Billed" value={naira(t.billed_ngn)} />
          <TotalCard label="Margin" value={naira(t.margin_ngn)} accent />
        </div>
      )}

      {error && <p style={{ fontSize: 12.5, color: '#b91c1c' }}>{error}</p>}

      {/* Table */}
      {loading && !data ? (
        <p style={{ color: '#9a9090', fontSize: 13 }}>Loading…</p>
      ) : !data?.per_user?.length ? (
        <p style={{ color: '#9a9090', fontSize: 13 }}>No ad spend recorded yet for this period.</p>
      ) : isMobile ? (
        // Phones: one card per customer instead of a 640px-wide table.
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 10 }}>
          {data.per_user.map((r) => (
            <div
              key={r.business_id}
              style={{ border: '1px solid #ece8e6', borderRadius: 14, padding: '12px 14px', background: '#fff' }}
            >
              <div style={{ fontSize: 13, fontWeight: 700, color: '#1a0a12', overflowWrap: 'anywhere' }}>
                {r.label || r.business_id}
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: '8px 12px',
                  marginTop: 10,
                  fontSize: 12.5,
                }}
              >
                {(
                  [
                    ['Campaigns', String(r.campaigns), '#1a0a12'],
                    ['Real ad spend', naira(r.real_spend_ngn), '#1a0a12'],
                    ['Billed', naira(r.billed_ngn), '#1a0a12'],
                    ['Margin', naira(r.margin_ngn), '#15803d'],
                  ] as const
                ).map(([label, value, color]) => (
                  <div key={label}>
                    <div style={{ fontSize: 10.5, color: '#9a9090', textTransform: 'uppercase', letterSpacing: 0.3 }}>
                      {label}
                    </div>
                    <div style={{ fontWeight: 800, color }}>{value}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid #ece8e6', borderRadius: 16 }}>
          <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 640, fontSize: 12.5 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: '#7a7270', borderBottom: '1px solid #ece8e6' }}>
                <th style={{ padding: '10px 14px' }}>Customer</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Campaigns</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Real ad spend</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Billed</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Margin</th>
              </tr>
            </thead>
            <tbody>
              {data.per_user.map((r) => (
                <tr key={r.business_id} style={{ borderBottom: '1px solid #f4f2f0' }}>
                  <td style={{ padding: '10px 14px', color: '#1a0a12', fontWeight: 700 }}>
                    {r.label || r.business_id}
                  </td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', color: '#7a7270' }}>{r.campaigns}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', color: '#1a0a12' }}>
                    {naira(r.real_spend_ngn)}
                  </td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', color: '#1a0a12' }}>{naira(r.billed_ngn)}</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 800, color: '#15803d' }}>
                    {naira(r.margin_ngn)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function TotalCard({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      style={{
        border: `1px solid ${accent ? '#bbf0cf' : '#ece8e6'}`,
        borderRadius: 12,
        padding: '12px 16px',
        minWidth: 0,
        background: accent ? '#ecfdf5' : '#fff',
      }}
    >
      <div style={{ fontSize: 10.5, color: '#9a9090', textTransform: 'uppercase', letterSpacing: 0.3 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800, color: accent ? '#15803d' : '#1a0a12', marginTop: 2 }}>{value}</div>
    </div>
  );
}

export type PlatformChoice = {
  value: '' | 'meta' | 'tiktok' | 'google';
  label: string;
  hint: string;
  placeholder: string;
};

// What TikTok will take as a budget. TikTok's own ad group needs ₦31,000 a day and URI takes
// no fee on it, so the stated budget is the ad spend: ₦31,000 buys about a day, each further
// ₦31,000 adds a day up to 7 (₦217,000), and anything bigger is simply spent faster each day.
// Mirrors the backend's HARD_FLOOR_DAILY_NGN["tiktok"] and MAX_CAMPAIGN_DAYS — change together.
export const TIKTOK_DAILY_FLOOR_NGN = 31_000;
export const TIKTOK_MAX_DAYS = 7;
const TIKTOK_BUDGET_HINT =
  `Budget: at least ${naira(TIKTOK_DAILY_FLOOR_NGN)} (about 1 day). Each extra ${naira(TIKTOK_DAILY_FLOOR_NGN)} ` +
  `adds a day, up to ${TIKTOK_MAX_DAYS} days (${naira(TIKTOK_DAILY_FLOOR_NGN * TIKTOK_MAX_DAYS)}).`;

export const PLATFORM_CHOICES: PlatformChoice[] = [
  {
    value: '',
    label: 'Jane picks',
    hint: 'Jane chooses between Instagram & Facebook and TikTok for you. The plan shows which before anything launches.',
    placeholder: 'Tell Jane what you want to promote…',
  },
  {
    value: 'meta',
    label: 'Instagram & Facebook',
    hint: 'This campaign will run on Instagram and Facebook (Meta). A photo or a video works, and people can message you on WhatsApp, Instagram or Messenger.',
    placeholder: 'Tell Jane what to promote on Instagram & Facebook…',
  },
  {
    value: 'tiktok',
    label: 'TikTok',
    hint: `This campaign will run on TikTok. It needs a video, or 2+ photos as a carousel. ${TIKTOK_BUDGET_HINT}`,
    placeholder: 'Tell Jane what to promote on TikTok…',
  },
  {
    value: 'google',
    label: 'Google',
    hint: 'This campaign will run on Google.',
    placeholder: 'Tell Jane what to promote on Google…',
  },
];

export const platformChoice = (v: string) => PLATFORM_CHOICES.find((c) => c.value === v) ?? PLATFORM_CHOICES[0];

/** Where a planned or launched campaign actually runs, in plain words. */
function runsOnLabel(platform?: string, googlePlacement?: string): string {
  if (platform === 'google') return placementLabel(googlePlacement);
  if (platform === 'tiktok') return 'TikTok';
  // Only an explicit meta plan reads as Instagram & Facebook — a plan with no platform
  // must not be mistaken for a Meta one (it showed on TikTok plans before).
  if (platform === 'meta') return 'Instagram & Facebook';
  return 'your chosen platform';
}

const _STATUS_STYLES: Record<string, { bg: string; color: string }> = {
  active: { bg: '#e6f7ec', color: '#1e7e34' },
  paused: { bg: '#fff3e0', color: '#e65100' },
  'ad paused': { bg: '#fff3e0', color: '#e65100' },
  'in review': { bg: '#e8f0fe', color: '#1a56db' },
  processing: { bg: '#e8f0fe', color: '#1a56db' },
  scheduled: { bg: '#e8f0fe', color: '#1a56db' },
  'needs changes': { bg: '#fdecea', color: '#c62828' },
  'needs attention': { bg: '#fdecea', color: '#c62828' },
  'needs billing info': { bg: '#fdecea', color: '#c62828' },
  ended: { bg: '#f0eded', color: '#666' },
  'budget used': { bg: '#f0eded', color: '#666' },
  archived: { bg: '#f0eded', color: '#666' },
  deleted: { bg: '#f0eded', color: '#666' },
  'not managed by uri': { bg: '#f0eded', color: '#666' },
  'status unavailable': { bg: '#f0eded', color: '#666' },
};

function statusStyle(status: string) {
  return _STATUS_STYLES[status.toLowerCase()] || { bg: '#fff3e0', color: '#e65100' };
}

function formatEnds(endsAt: string | null | undefined) {
  if (!endsAt) return 'Ongoing';
  const d = new Date(endsAt);
  return Number.isNaN(d.getTime())
    ? 'Ongoing'
    : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

// 'ad paused' = the campaign is on but its ads are off; resuming turns them back on.
const _TOGGLABLE_STATUSES = new Set(['active', 'paused', 'ad paused']);

export function CampaignCard({
  c,
  onChanged,
  onDuplicate,
}: {
  c: CampaignRow;
  onChanged: () => void;
  // The chat flow's own "duplicate a launched campaign into a fresh draft" (its
  // ThreadRail's duplicateThread) needs a thread_id CampaignRow doesn't carry, so it
  // can't be reused as-is here — undefined (the chat page's own usage) keeps this
  // button off entirely there, unchanged from before. The Campaign Builder passes a
  // real handler that seeds a fresh wizard run from this row's own fields instead.
  onDuplicate?: (c: CampaignRow) => void;
}) {
  const [working, setWorking] = useState(false);
  // Phones: stack the card (no right-hand action column, stats in a 2-column grid,
  // smaller thumbnail) so nothing ever runs past the screen edge.
  const isMobile = useIsMobile();
  const thumb = isMobile ? 56 : 84;
  // Campaign Management PRD §19 "Audience or geography edit" — the only post-launch
  // change Uri can make itself. Everything else there is still Ads Manager's job.
  const [editingTargeting, setEditingTargeting] = useState(false);
  // Users top up and keep a working ad running rather than starting over. Extending
  // preserves everything Meta has learned; a replacement campaign does not.
  const [keepingRunning, setKeepingRunning] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  // Live-caught 2026-09-24: a successful activate/pause gave no feedback beyond the
  // button itself changing — a client who'd just watched an earlier attempt 404
  // silently had no way to tell THIS one actually worked short of reopening DevTools.
  // A toast plus this inline confirmation line both fire on success, and neither
  // depends on the client noticing a subtle colour change on a round button.
  const [confirmingStart, setConfirmingStart] = useState(false);
  const [justToggled, setJustToggled] = useState<'active' | 'paused' | null>(null);
  // The on/off state drives the pause/play button and what can be done to the campaign.
  // What the BADGE says can differ: a TikTok campaign that is switched on but waiting in
  // ad review or out of balance is "Active" to the button and "In review" to the client.
  const baseStatus = c.metrics?.delivery || c.status;
  const displayStatus = c.metrics?.delivery_display || baseStatus;
  const { bg, color } = statusStyle(displayStatus);
  const isActive = baseStatus.toLowerCase() === 'active';
  const canToggle = _TOGGLABLE_STATUSES.has(baseStatus.toLowerCase()) && !!c.campaign_id;
  const canDelete = baseStatus.toLowerCase() !== 'deleted' && !!c.campaign_id;
  const busy = working || deleting;

  useEffect(() => {
    if (!justToggled) return;
    const t = setTimeout(() => setJustToggled(null), 5000);
    return () => clearTimeout(t);
  }, [justToggled]);

  const doToggle = async () => {
    setError('');
    setWorking(true);
    try {
      await CampaignService.setCampaignStatus(c.campaign_id, !isActive);
      const nowActive = !isActive;
      setJustToggled(nowActive ? 'active' : 'paused');
      ToastService.showToast(
        nowActive ? `"${c.name}" is now running.` : `"${c.name}" is paused.`,
        ToastTypeEnum.Success
      );
      onChanged();
    } catch (e) {
      const message = extractErrorMessage(e, 'Could not update the campaign, please try again.');
      setError(message);
      ToastService.showToast(message, ToastTypeEnum.Error);
    } finally {
      setWorking(false);
    }
  };

  const toggle = () => {
    if (busy) return;
    if (!isActive) {
      setConfirmingStart(true);
      return;
    }
    void doToggle();
  };

  const remove = async () => {
    if (busy) return;
    const ok = window.confirm(
      c.detached
        ? `Remove "${c.name}" from this list? It stays in your Google Ads account — URI no longer has access to it.`
        : c.platform === 'google'
          ? `Delete "${c.name}"? This can't be undone.`
          : `Delete "${c.name}"? This can't be undone. Any budget it hasn't spent goes back to your ad wallet.`
    );
    if (!ok) return;
    setError('');
    setDeleting(true);
    try {
      await CampaignService.deleteCampaign(c.campaign_id);
      // A delete can refund unspent budget, so the header badge may now be stale.
      window.dispatchEvent(new Event('ad-wallet-changed'));
      onChanged();
    } catch (e) {
      setError(extractErrorMessage(e, 'Could not delete the campaign, please try again.'));
      setDeleting(false);
    }
  };

  // TikTok gained real live-targeting-edit support 2026-09-25 (location/gender/
  // age — see live_edit.py's TikTok-native functions), so this is no longer
  // Meta-only. Only campaigns that exist on the provider can be edited either way.
  // Not for Google Search campaigns yet: changing the audience or the end date isn't supported there.
  const canEditTargeting = c.platform !== 'google' && !!c.campaign_id && baseStatus.toLowerCase() !== 'deleted';
  const detachedNote = c.detached
    ? 'This brand disconnected that Google Ads account, so URI can no longer pause or track this campaign. Manage it in Google Ads.'
    : '';

  return (
    <div>
      <div
        style={{
          display: 'flex',
          flexWrap: isMobile ? 'wrap' : undefined,
          gap: isMobile ? 12 : 14,
          border: '1px solid #eee',
          borderRadius: 12,
          padding: isMobile ? 14 : 12,
          background: '#fff',
          minWidth: 0,
        }}
      >
        {c.image_url ? (
          <div style={{ width: thumb, height: thumb, flexShrink: 0 }}>
            <ZoomableImage
              src={c.image_url}
              alt={c.name}
              style={{ width: thumb, height: thumb, borderRadius: 8, objectFit: 'cover' }}
            />
          </div>
        ) : c.platform === 'google' ? (
          <div
            title={`${placementLabel(c.placement)} ad`}
            style={{
              width: thumb,
              height: thumb,
              borderRadius: 8,
              background: '#f1f6ff',
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#4285F4',
              fontWeight: 800,
            }}
          >
            <span style={{ fontSize: isMobile ? 20 : 26, lineHeight: 1 }}>G</span>
            <span style={{ fontSize: isMobile ? 7.5 : 9.5, fontWeight: 700, marginTop: 4, textAlign: 'center' }}>
              {c.placement && c.placement !== 'search' ? placementLabel(c.placement).toUpperCase() : 'SEARCH AD'}
            </span>
          </div>
        ) : (
          <div style={{ width: thumb, height: thumb, borderRadius: 8, background: '#f4f2f0', flexShrink: 0 }} />
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', rowGap: 6 }}>
            <p
              style={{
                margin: 0,
                fontWeight: 700,
                fontSize: 14,
                color: '#1a0a12',
                overflowWrap: 'anywhere',
                ...(isMobile ? { flexBasis: '100%', lineHeight: 1.35 } : {}),
              }}
            >
              {c.name}
            </p>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 20,
                background: bg,
                color,
                textTransform: 'uppercase',
              }}
            >
              {displayStatus}
            </span>
            <span
              title={
                c.platform === 'tiktok'
                  ? 'Running on TikTok'
                  : c.platform === 'google'
                    ? `Running on ${placementLabel(c.placement)}`
                    : c.platform === 'meta'
                      ? 'Running on Meta (Facebook/Instagram)'
                      : 'Running on your chosen platform'
              }
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: 20,
                background:
                  c.platform === 'tiktok'
                    ? 'rgba(0,0,0,.06)'
                    : c.platform === 'google'
                      ? 'rgba(66,133,244,.12)'
                      : 'rgba(24,119,242,.1)',
                color: c.platform === 'tiktok' ? '#111' : c.platform === 'google' ? '#4285F4' : '#1877F2',
              }}
            >
              {c.platform === 'tiktok' ? (
                <>
                  <Music2 size={11} strokeWidth={2.5} style={{ verticalAlign: '-2px', marginRight: 3 }} />
                  TikTok
                </>
              ) : c.platform === 'google' ? (
                'Google'
              ) : c.platform === 'meta' ? (
                'Meta'
              ) : (
                'Ads'
              )}
            </span>
          </div>
          <p
            style={
              isMobile
                ? {
                    margin: '6px 0 0',
                    fontSize: 12.5,
                    color: '#666',
                    lineHeight: 1.4,
                    overflowWrap: 'anywhere',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }
                : {
                    margin: '3px 0 0',
                    fontSize: 12.5,
                    color: '#666',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }
            }
          >
            {c.headline}
          </p>
          <div
            style={
              isMobile
                ? {
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: '10px 14px',
                    marginTop: 12,
                    paddingTop: 12,
                    borderTop: '1px solid #f1eeec',
                    fontSize: 12,
                  }
                : { display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 8, fontSize: 12 }
            }
          >
            <Metric label="Budget" value={naira(c.budget_ngn)} />
            <Metric label="Amount spent" value={naira(c.metrics?.spend_ngn)} />
            <Metric
              label="Views"
              value={c.metrics?.impressions != null ? c.metrics.impressions.toLocaleString() : 'N/A'}
            />
            <Metric
              label="People reached"
              value={
                c.metrics?.reach == null ||
                // A TikTok campaign that was seen cannot have reached nobody: a zero beside real
                // views means TikTok did not give us the figure, so say that instead of "0".
                (c.platform === 'tiktok' && c.metrics.reach === 0 && (c.metrics.impressions ?? 0) > 0)
                  ? 'N/A'
                  : c.metrics.reach.toLocaleString()
              }
            />
            {/* A TikTok ad opens a plain WhatsApp link, so there are no conversations to count.
                Its real numbers are clicks and what each cost. */}
            {c.platform === 'tiktok' ? (
              <>
                <Metric label="Clicks" value={c.metrics?.clicks != null ? c.metrics.clicks.toLocaleString() : 'N/A'} />
                <Metric
                  label="Cost per click"
                  value={c.metrics?.cost_per_click_ngn != null ? naira(c.metrics.cost_per_click_ngn) : 'N/A'}
                />
              </>
            ) : (
              <>
                <Metric
                  label="WhatsApp conversations"
                  value={c.metrics?.conversations != null ? String(c.metrics.conversations) : 'N/A'}
                />
                <Metric
                  label="Cost per conversation"
                  value={
                    c.metrics?.cost_per_conversation_ngn != null ? naira(c.metrics.cost_per_conversation_ngn) : 'N/A'
                  }
                />
              </>
            )}
            <Metric label="Ends" value={formatEnds(c.metrics?.ends_at)} />
            {c.city && <Metric label="Area" value={c.city} />}
          </div>
          {/* Where this campaign's taps land — so there's never "no way to tell where the
            conversations went". Keyed off the campaign's REAL destination, not off
            whatsapp_number: a website/Instagram/custom ad legitimately has no number,
            and treating that as missing showed "leads went to a shared WhatsApp inbox"
            on ads that never touched WhatsApp. Live-reported. Only a WhatsApp campaign
            with no number on file is actually the legacy shared-inbox case. */}
          {(() => {
            const dest = c.destination_type || 'whatsapp';
            const good = {
              margin: '8px 0 0',
              fontSize: 12,
              color: '#1a7f37',
              lineHeight: 1.45,
              overflowWrap: 'anywhere',
            } as React.CSSProperties;
            if (dest === 'whatsapp') {
              return c.whatsapp_number ? (
                <p style={good}>
                  💬 Leads message{' '}
                  <strong>{c.whatsapp_number.startsWith('+') ? c.whatsapp_number : `+${c.whatsapp_number}`}</strong> on
                  WhatsApp — open that chat to see them
                </p>
              ) : (
                <p style={{ margin: '8px 0 0', fontSize: 12, color: '#a15c00' }}>
                  ⚠ Older campaign — leads went to a shared WhatsApp inbox, not your own number. Duplicate it from a
                  chat thread to relaunch with your number.
                </p>
              );
            }
            const label =
              dest === 'website'
                ? '🌐 Taps open your website'
                : dest === 'instagram_dm' && c.platform !== 'tiktok'
                  ? '📩 Taps land in your Instagram DMs'
                  : '🔗 Taps open your link';
            return (
              <p style={good}>
                {label}
                {c.destination_link ? (
                  <>
                    {' '}
                    — <strong>{c.destination_link}</strong>
                  </>
                ) : null}
              </p>
            );
          })()}
          {c.serving_note && (
            <p
              role="status"
              style={{
                margin: '8px 0 0',
                padding: '7px 10px',
                borderRadius: 8,
                background: '#FFF8EB',
                border: '1px solid #F2D9A8',
                fontSize: 12,
                color: '#7a4a00',
                lineHeight: 1.45,
              }}
            >
              {c.serving_note}
            </p>
          )}
          {detachedNote && (
            <p style={{ margin: '8px 0 0', fontSize: 11.5, color: '#666', lineHeight: 1.45 }}>{detachedNote}</p>
          )}
          {refundNote(c) && (
            <p
              role="status"
              style={{
                margin: '8px 0 0',
                padding: '7px 10px',
                borderRadius: 8,
                background: '#EEF7F0',
                border: '1px solid #CBE6D2',
                fontSize: 12,
                color: '#1f5f33',
                lineHeight: 1.45,
              }}
            >
              {refundNote(c)}
            </p>
          )}
          {justToggled && (
            <p
              style={{
                margin: '8px 0 0',
                fontSize: 11.5,
                color: '#1a7f37',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <Check size={13} strokeWidth={2.5} style={{ flexShrink: 0 }} />
              {justToggled === 'active'
                ? `Now running — spending its ₦${(c.budget_ngn ?? 0).toLocaleString()} budget.`
                : 'Paused — no longer spending.'}
            </p>
          )}
          {error && <p style={{ margin: '8px 0 0', fontSize: 11.5, color: '#c62828' }}>{error}</p>}
          {c.ads_manager_url && (
            <a
              href={c.ads_manager_url}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-block', marginTop: 8, fontSize: 11.5, color: PINK, fontWeight: 600 }}
            >
              {c.platform === 'google'
                ? 'View in Google Ads →'
                : `View in ${c.platform === 'tiktok' ? 'TikTok' : c.platform === 'meta' ? 'Meta' : 'your'} Ads Manager →`}
            </a>
          )}
        </div>
        {(canToggle || canDelete || canEditTargeting || onDuplicate) && (
          <div
            style={
              isMobile
                ? {
                    display: 'flex',
                    gap: 10,
                    flexWrap: 'wrap',
                    width: '100%',
                    paddingTop: 12,
                    borderTop: '1px solid #f1eeec',
                  }
                : { display: 'flex', gap: 8, alignSelf: 'center', flexShrink: 0 }
            }
          >
            {onDuplicate && (
              <button
                onClick={() => onDuplicate(c)}
                title="Duplicate — start a new campaign prefilled from this one"
                aria-label="Duplicate this campaign"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: '1px solid #e0dcd9',
                  background: '#fff',
                  cursor: 'pointer',
                  lineHeight: 1,
                  color: '#555',
                }}
              >
                <Copy size={14} strokeWidth={2} />
              </button>
            )}
            {canEditTargeting && (
              <button
                onClick={() => {
                  setKeepingRunning((v) => !v);
                  setEditingTargeting(false);
                }}
                aria-expanded={keepingRunning}
                aria-label="Keep this campaign running"
                title="Keep this campaign running past its end date"
                data-testid="keep-running-open"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: '1px solid #e0dcd9',
                  background: keepingRunning ? '#f4f2f0' : '#fff',
                  cursor: 'pointer',
                  lineHeight: 1,
                  color: '#555',
                }}
              >
                <CalendarPlus size={14} strokeWidth={2} />
              </button>
            )}
            {canEditTargeting && (
              <button
                onClick={() => {
                  setEditingTargeting((v) => !v);
                  setKeepingRunning(false);
                }}
                aria-expanded={editingTargeting}
                aria-label="Edit who this campaign targets"
                title="Edit who this campaign targets — interests, age, gender, places"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: '1px solid #e0dcd9',
                  background: editingTargeting ? '#f4f2f0' : '#fff',
                  cursor: 'pointer',
                  lineHeight: 1,
                  color: '#555',
                }}
              >
                <Pencil size={14} strokeWidth={2} />
              </button>
            )}
            {canToggle && (
              <button
                onClick={toggle}
                disabled={busy}
                title={working ? 'Working…' : isActive ? 'Pause' : 'Activate'}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: 'none',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 13,
                  cursor: busy ? 'default' : 'pointer',
                  background: working ? '#eee' : isActive ? '#fdecea' : `linear-gradient(135deg,${PINK},#8E1545)`,
                  color: working ? '#999' : isActive ? '#c62828' : '#fff',
                }}
              >
                {working ? (
                  <Loader2 size={15} strokeWidth={2.5} className="animate-spin" />
                ) : isActive ? (
                  <Pause size={14} strokeWidth={2.5} fill="currentColor" />
                ) : (
                  <Play size={14} strokeWidth={2.5} fill="currentColor" style={{ marginLeft: 1 }} />
                )}
              </button>
            )}
            {canDelete && (
              <button
                onClick={remove}
                disabled={busy}
                title="Delete"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: '1px solid #f0d8dc',
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 13,
                  cursor: busy ? 'default' : 'pointer',
                  background: deleting ? '#eee' : '#fff',
                  color: deleting ? '#999' : '#c62828',
                }}
              >
                🗑
              </button>
            )}
          </div>
        )}
      </div>
      {editingTargeting && (
        <LiveTargetingEditor
          campaignId={c.campaign_id}
          campaignName={c.name}
          platform={c.platform === 'google' ? undefined : c.platform}
          onClose={() => setEditingTargeting(false)}
          onSaved={onChanged}
        />
      )}
      {keepingRunning && (
        <KeepRunningPanel
          campaignId={c.campaign_id}
          platform={c.platform === 'google' ? undefined : c.platform}
          onClose={() => setKeepingRunning(false)}
          onExtended={onChanged}
        />
      )}
      {/* Was a native window.confirm() — replaced so the one genuinely consequential
          action here (real money starts spending) gets a dialog that actually looks
          like it belongs to the app, not an OS-styled popup a client might reflexively
          dismiss. */}
      <ConfirmDialog
        isOpen={confirmingStart}
        title="Start running this campaign?"
        message={`"${c.name}" will begin spending its ₦${(c.budget_ngn ?? 0).toLocaleString()} budget${
          c.platform === 'tiktok' ? ' on TikTok' : c.platform === 'google' ? ` on ${placementLabel(c.placement)}` : ''
        }.`}
        confirmText="Start running"
        cancelText="Not yet"
        confirmColor={PINK}
        onConfirm={() => void doToggle()}
        onCancel={() => setConfirmingStart(false)}
      />
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div style={{ color: '#aaa', fontSize: 10.5, textTransform: 'uppercase', letterSpacing: 0.3 }}>{label}</div>
      <div style={{ color: '#333', fontWeight: 700, overflowWrap: 'anywhere' }}>{value}</div>
    </div>
  );
}

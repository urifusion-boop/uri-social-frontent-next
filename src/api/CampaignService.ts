import { UriHttpClient } from '@/src/configs/http.config';

// The jane-ads endpoints return plain JSON (not the UriResponse envelope), so these
// methods return the raw response bodies. Auth + X-Brand-Id are attached automatically
// by the UriHttpClient request interceptor.

const MAX_VIDEO_UPLOAD_BYTES = 100 * 1024 * 1024;

interface S3SignedUpload {
  put_url: string;
  public_url: string;
}

export type AssetAttestation = 'product_photo' | 'real_customer_photo' | 'owner_photo';

export type CreativePath = 'static' | 'upload' | 'ai_video' | 'ugc';
export type UgcKind = 'real_customer' | 'paid_creator' | 'creator_style' | 'staff_demo';
export type AdsViewMode = 'guided' | 'advanced';

/** What a creative IS, beyond its media: the AI-video or UGC path, sent with a plan request. */
export interface CreativeProvenanceInput {
  creative_path: 'ai_video' | 'ugc';
  video_job_id?: string;
  ugc_kind?: UgcKind;
  ugc_rights_confirmed?: boolean;
}

export interface CreativePathsInfo {
  primary: CreativePath;
  why: string;
  ugc: { suggested: boolean; why: string } | null;
  paths: Record<CreativePath, { open: boolean; why_closed: string | null; note?: string }>;
  ai_video_note: string | null;
  ugc_kinds: Record<UgcKind, string>;
}

export interface AiVideoChoice {
  video_job_id: string;
  clips: number;
  seconds: number;
  preview_url: string;
  has_people: boolean;
  about: string;
}

// grouped: the ads spread across a few ad sets (PRD WS5 budget table, e.g. 4 ads in 2 ad sets).
export type PlanAdLayout = 'single_ad_set' | 'abo' | 'grouped';
/** What the PRD's budget table recommends for a plan's daily budget. */
export interface BudgetStructure {
  ads: number;
  ad_sets: number;
  band: string;
  why: string;
}

export interface AdsPlanAd {
  image_url: string;
  headline: string;
  primary_text: string;
  concept?: string;
  is_video?: boolean;
  vsg01_format_id?: string;
}

export interface PlanAdsState {
  concepts: AdsPlanAd[];
  ad_layout: PlanAdLayout;
  ad_set_count?: number;
  recommended?: BudgetStructure;
  can_split: boolean;
  concepts_wanted?: number;
}

export interface CreatorBrief {
  for: string;
  message: string;
  proof: string;
  shots: { shot: string; direction: string }[];
  talking_points?: string[];
  length: string;
  honesty: string;
  disclosure: string;
  usage_rights: string;
}

export interface UnderstoodFields {
  business_name?: string;
  category?: string;
  goal?: string;
  offer_type?: string;
  budget_ngn?: number | null;
  city?: string;
  stated_behaviour?: string | null;
  missing?: string[];
  clarify?: string;
}

export interface CampaignPlatform {
  platform: string;
  budget_ngn: number;
  days: number;
  variants: number;
  test_scope: string;
}

export interface ReasonedValue {
  value: string;
  reason: string;
}

export interface CampaignEstimates {
  audience_size_low?: number | null;
  audience_size_high?: number | null;
  estimated_clicks?: number | null;
  // What to call estimated_clicks, e.g. "Est. website clicks" — the server owns it so
  // the label always matches where the ad actually sends people.
  clicks_label?: string;
  estimated_leads?: number | null;
  cost_per_result_ngn?: number | null;
  note: string;
}

export interface CampaignSummary {
  objective: ReasonedValue;
  audience: ReasonedValue;
  platforms: ReasonedValue;
  budget_allocation: ReasonedValue;
  duration: ReasonedValue;
  optimization: ReasonedValue;
  estimates: CampaignEstimates;
}

// Multi-Plan Audience Variants — a candidate STRATEGY, not yet a plan (no platform/
// budget decision made). Same shape as backend PlanVariant (models.py).
export interface PlanVariant {
  rank: number;
  recommended: boolean;
  who_its_for: string; // customer's own words — never a segment label
  audience_segment: string; // internal targeting label — never shown as-is
  geo_pockets: string[];
  trigger: string; // the buying-moment hypothesis
  why_this_could_work: string;
  trade_off: string; // always present
  needs_video: boolean;
  budget_alone_ngn: number;
  budget_shared_ngn?: number | null;
}

export interface PlanVariantSet {
  variants: PlanVariant[];
  recommendation_reason: string;
  max_selectable: number; // computed from the real budget floors, never guessed
  selection_rule_reason: string;
}

/** One option on the choose_destination card. The backend owns the copy AND the
 * validation for each, so the picker never drifts from what the server will accept.
 * `field` is which stored value the single answer belongs to — the UI needs only one
 * input box whatever the user picks. `takes_cta` says whether that option offers a
 * button picker — true for every destination now that WhatsApp ships a plain link ad
 * rather than Meta's native WhatsApp button. */
export interface DestinationOption {
  value: 'whatsapp' | 'website' | 'instagram_dm' | 'custom';
  label: string;
  hint: string;
  field: string;
  input_label: string;
  input_note?: string; // extra requirement shown under the box (e.g. WhatsApp must be
  // the number linked to the Facebook Page, or the ad can't report conversations)
  placeholder: string;
  takes_cta: boolean;
  current: string; // what this brand already has on file — prefills the input
}

/** A button the ad can show ("Shop Now", "Book Now"). Closed set: Meta rejects an
 * unknown call_to_action type outright, so this is never free text. */
export interface CtaChoice {
  value: string;
  label: string;
}

/** One editable line of a plan, as the review step renders it. `editable: false`
 * lines (daily spend, destination) are shown for context but carry no pencil — they
 * are derived from other fields, and offering an edit we would ignore is its own lie. */
export interface PlanField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'list' | 'select' | 'number' | 'derived';
  value: string | number | string[] | null;
  editable: boolean;
  help?: string;
  options?: string[];
  /** Human labels for `options`, keyed by option value — a select whose values are
   * wire-format keys ('instagram_only') must still read as English in the UI. */
  option_labels?: Record<string, string>;
  max_length?: number;
  max_items?: number;
  min?: number;
  max?: number;
  prefix?: string;
}

export interface PlanFieldsSaveResult {
  plan_id: string;
  applied: string[];
  rejected: string[];
  fields: PlanField[];
  /** True when something actually changed. Jane's plan card above the panel renders
   * from the planning payload, so it must be told the plan no longer matches what
   * she originally proposed — otherwise the two disagree about what will launch. */
  plan_edited?: boolean;
  plan?: { platforms?: unknown[]; geo?: unknown };
  creative?: unknown;
  /** Jane's reasoning re-derived from the edited plan — reach and cost per result
   * re-fetched, every sentence rebuilt. Null when it could not be rebuilt, in which
   * case the caller keeps the summary it already had. */
  summary?: CampaignSummary | null;
}

/** A live campaign's current targeting. Only the settings that can be changed after
 * launch — budget, schedule, objective and bid strategy are separate action families
 * and are refused by the API. */
export interface LiveTargeting {
  campaign_id: string;
  adset_id: string;
  effective_status?: string;
  fields: PlanField[];
  baseline: string;
  /** True when the ad set is actually delivering, which is when a targeting change
   * costs a learning reset. */
  delivering: boolean;
  learning_warning: string;
}

export interface LiveTargetingSaveResult {
  campaign_id: string;
  applied: string[];
  rejected: string[];
  fields: PlanField[];
  baseline: string;
  /** Set only when the change was read back from Meta and confirmed. */
  verified?: boolean;
}

/** What keeping a campaign running would cost, priced before anything changes. */
export interface ExtendQuote {
  campaign_id: string;
  days: number;
  daily_ngn: number;
  ad_spend_ngn: number;
  total_due_ngn: number;
  current_end_time?: string | null;
  new_end_time: string;
  has_ended: boolean;
  wallet_balance_ngn: number;
  affordable: boolean;
}

export interface ExtendResult {
  campaign_id: string;
  extended_by_days: number;
  charged_ngn: number;
  end_time?: string | null;
  wallet_balance_ngn: number;
  note: string;
}

/** One of Meta's campaign objectives, offered in Meta's own words so that what the
 * client picks is what Ads Manager shows them later. `caveat` is the limit worth
 * stating before they choose — Sales without a pixel optimises for taps, not
 * purchases — and is empty for the objectives Uri honours fully. */
export interface CampaignObjectiveChoice {
  value: string;
  label: string;
  blurb: string;
  caveat: string;
}

export interface LaunchFromMessageResult {
  stage:
    | 'need_more'
    | 'advise'
    | 'need_whatsapp'
    | 'need_facebook_page'
    | 'choose_creative_source'
    | 'choose_plan_variant'
    // Where a tap on this ad lands. Asked just BEFORE choose_creative_source, because
    // the answer changes the ad itself — the button, and the CTA baked into the
    // generated image — so choosing afterwards would mean regenerating it.
    | 'choose_destination'
    | 'planned'
    | 'launched'
    // Per-Brand Page Connection plan — checked before a campaign is even built, so a
    // client never designs a whole campaign only to hit a wall. Six explicit states,
    // never inferred from one boolean; each maps to its own prompt below.
    | 'meta_connection_none'
    | 'meta_connection_content_only'
    | 'meta_connection_ads_no_whatsapp'
    | 'meta_connection_expired'
    // Meta refused URI's Business Manager ADVERTISE access to the Page. Distinct from
    // 'expired' on purpose: the token and scopes are fine, so reconnecting re-runs the
    // same refused call — the fix is on Meta's side, usually by the Page's owner.
    | 'meta_connection_page_not_shared'
    | 'meta_connection_no_page'
    // Explicit "put this on TikTok" request (preferred_platform: 'tiktok') that
    // couldn't be honoured right now — see MetaLaunchFromMessageBody.preferred_platform.
    | 'tiktok_needs_video'
    | 'tiktok_not_configured'
    // TikTok's own ad account has no Facebook Page concept — this is TikTok's
    // counterpart to meta_connection_ads_no_whatsapp, not routed through Meta at all.
    | 'tiktok_connection_no_whatsapp'
    // Google Search asked for (or the only platform connected) but it can't run as
    // asked — each carries a plain-words `question` saying what to do.
    | 'google_not_connected'
    | 'google_budget_too_low'
    | 'google_connection_no_whatsapp';
  plan_id?: string; // present when stage === 'planned' — pass to launchPlan()
  /** Set once the client edits the plan in the review panel. */
  plan_edited?: boolean;
  /** Set only when a save could NOT rebuild Jane's reasoning, so the block on screen
   * is still her original proposal and has to say so. */
  summary_stale?: boolean;
  understood?: UnderstoodFields;
  question?: string;
  page_name?: string; // present on meta_connection_* stages, when a Page is already known
  // present when stage === 'choose_creative_source' — the image-source options Jane offers
  creative_options?: { can_generate: boolean; drafts: DraftSummary[]; max_concepts?: number };
  // present when stage === 'choose_creative_source' — Jane's geography/audience call,
  // confirmed back to the client (never silently decided) before image selection
  explanation?: string;
  advice?: { reason: string; suggested_min_ngn?: number };
  jane_recommended_platforms?: string[];
  forced_to_meta?: boolean;
  // present when stage === 'choose_plan_variant' — the ranked audience strategies to
  // pick from, plus the group id to echo back on every follow-up selection call
  plan_variants?: PlanVariantSet;
  variant_group_id?: string;
  // present when stage === 'choose_destination' — where the ad can send people, the
  // buttons it can show, and what's already selected/saved for this brand
  destination_options?: DestinationOption[];
  cta_choices?: CtaChoice[];
  selected?: { destination_type: string; destination_cta: string };
  // set when an answer came back unusable (a handle that isn't one, a link that isn't
  // a link) — the picker reopens showing this rather than the request failing
  error?: string;
  // present on 'planned'/'launched' — which audience this specific build used, if any
  selected_plan_variant?: PlanVariant | null;
  plan?: {
    goal: string;
    behaviour: string;
    explanation: string;
    platforms: CampaignPlatform[];
    geo?: { pins?: { name: string; reason?: string }[]; explanation?: string; fallback_area?: string } | null;
    trace?: string[];
    /** Google only: where it runs (placement) and the business name the ad shows. */
    google_keyword_context?: { placement?: string; business_name?: string } | null;
  };
  creative?: {
    image_url: string;
    headline: string;
    primary_text: string;
    cta: string;
    is_video?: boolean;
    // Set only when a VSG-01 corpus format actually rendered this creative
    // (JANE_ADS_VSG01_ENABLED, currently off by default) — matches an entry's
    // format_id from CampaignService.getAdFormats(). Empty/absent means a
    // plain generic generation, no format was used.
    vsg01_format_id?: string;
    vsg01_format_attributes?: Record<string, unknown>;
    /** Google video ads: a video already on YouTube, and the picture shown beside a video. */
    youtube_video_id?: string;
    video_still_url?: string;
    concept?: string;
  };
  /** The other ads tested beside `creative` in the same campaign. */
  concepts?: AdsPlanAd[];
  ad_layout?: PlanAdLayout;
  ad_set_count?: number;
  recommended_structure?: BudgetStructure | null;
  can_split?: boolean;
  concepts_wanted?: number;
  whatsapp_number?: string; // where ad leads route (wa.me/<this>); shown on the plan card
  destination_type?: string; // whatsapp | website | instagram_dm | custom
  destination_link?: string; // the actual link the ad carries — shown on the plan card
  destination_cta?: string; // which button was chosen (a CtaChoice value)
  summary?: CampaignSummary; // Tier C — each choice + its why, plus estimates
  warnings?: string[]; // heads-ups Meta would otherwise act on silently (no WhatsApp linked, a video it can't run)
  wallet?: {
    balance_ngn: number;
    budget_ngn: number; // the ad spend that goes to Meta
    // service_fee_ngn is gone: URI's fee now comes OUT of the budget the client
    // states rather than being added on top, so total_due_ngn === that budget and
    // there is no separate fee to show. Kept optional for older cached payloads.
    service_fee_ngn?: number;
    total_due_ngn?: number; // budget + fee — what the wallet must cover
    sufficient: boolean;
    /** Google only: 'uri' = wallet pays everything; 'own' = wallet pays URI's fee and
     * Google bills the brand's own Google Ads account for ad_spend_ngn. */
    google_billing?: '' | 'uri' | 'own';
    ad_spend_ngn?: number;
  };
  launch?: {
    campaign_id: string;
    status: string;
    note: string;
    ads_manager_url: string;
    platform?: 'tiktok' | 'meta' | 'google'; // which platform this campaign actually launched on
  };
}

// VSG-01-PROMPTS v2's ad format library, served from GET /jane-ads/ad-formats —
// read directly off each format's own AdFormatDef + corpus record on the backend,
// not a hand-duplicated copy (see WorkspaceDashboard's organic Visual Style section,
// which does duplicate its 147-entry library into styleLibrary.ts — deliberately not
// repeating that here since this list is small and already has a real endpoint).
export interface AdFormat {
  format_id: string;
  name: string;
  claim: string; // one-line "use this when…" — the gallery card's front face
  mechanism: string; // the "see more" detail
  business_types: string[];
  modification_required: string;
  brand_mark: 'required' | 'optional' | 'prohibited';
  asset_source: string | null;
  layers_used: string | null;
  requires: string[];
  status: 'live' | 'built' | 'planned';
}

export interface BudgetOption {
  amount_ngn: number;
  label: string;
  days: number;
  ads: number;
  what: string;
  detail: string;
  recommended: boolean;
}

export interface BudgetSuggestions {
  platform: string;
  days: number;
  options: BudgetOption[];
  note: string;
}

export interface PlanAskResult {
  // 'edit_ad': Jane changed an ad's words on request — the new words come back in
  // `creative` (the first ad) or `concepts` (the others).
  kind: 'question' | 'challenge' | 'edit_ad' | 'new_campaign';
  ad_number?: number;
  concepts?: AdsPlanAd[];
  answer?: string;
  what_if?: { changed: string; original: CampaignSummary; hypothetical: CampaignSummary };
  // present when kind === 'challenge' — the re-derived plan, shown as a preview until
  // confirmed (askAboutPlan(planId, question, true)) replaces the stored one
  stage?: 'challenge_preview' | 'planned';
  plan_id?: string;
  note?: string;
  plan?: LaunchFromMessageResult['plan'];
  creative?: LaunchFromMessageResult['creative'];
  summary?: CampaignSummary;
}

export interface CampaignMetrics {
  spend_ngn: number;
  conversations: number; // real Click-to-WhatsApp conversations started
  cost_per_conversation_ngn: number | null;
  impressions: number;
  reach: number;
  /** TikTok only: the platform's own click count and what each click cost. A link ad has no
   * countable WhatsApp conversations, so the card shows these for TikTok instead. */
  clicks?: number | null;
  cost_per_click_ngn?: number | null;
  delivery: string;
  /** What the status badge says when it differs from the on/off `delivery` — e.g. "In
   * review" while `delivery` is "Active". Empty or absent means "same as delivery". */
  delivery_display?: string;
  ends_at: string | null;
}

export interface CampaignRow {
  campaign_id: string;
  platform: 'tiktok' | 'meta' | 'google';
  name: string;
  headline: string;
  primary_text: string;
  image_url: string;
  budget_ngn: number | null; // the budget the CLIENT typed — the fee is taken out of it
  ad_spend_ngn?: number | null; // what actually went to Meta (budget minus URI's fee)
  goal: string;
  city: string;
  whatsapp_number?: string; // where WhatsApp leads land; empty for every non-WhatsApp
  // destination too, so it alone can't tell a legacy campaign from a website one
  destination_type?: string; // whatsapp | website | instagram_dm | custom
  destination_link?: string; // the actual link the ad carries
  status: string;
  created_at: string | null;
  ads_manager_url: string;
  metrics: CampaignMetrics | null;
  /** Google only: the brand let go of that Google Ads account — URI can't reach it any more. */
  detached?: boolean;
  /** Google only: Google's own reason a campaign isn't showing, in plain words. */
  serving_note?: string;
  /** The budget a prepaid campaign didn't spend: back in the wallet, on its way, or due when it ends. */
  refund?: { state: 'done' | 'pending' | 'on_end'; amount_ngn: number; ends_at?: string } | null;
  /** Google only: search | display | demand_gen | pmax. */
  placement?: string;
}

export interface DraftSummary {
  draft_id: string;
  platform: string;
  content: string;
  image_url: string;
  created_at: string;
}

export type CreativeSource = 'generate' | 'upload' | 'draft' | 'ask' | 'recomposite' | 'existing_post' | 'preview';

/** One ad Jane made on the campaign wizard's Ads step, before the plan. */
export interface PreviewAd {
  image_url: string;
  headline: string;
  primary_text: string;
  cta: string;
  /** The way in this ad takes when several are tested ('' for a single ad). */
  angle: string;
  draft_id: string;
  /** Being made again right now. */
  redoing: boolean;
  /** The ad style it was drawn in (an ad format id); '' when no style was used. */
  style?: string;
}

/** One line about a video, for the person choosing it: fine, fine with a limit, or can't run. */
export interface AdVideoFact {
  tone: 'ok' | 'warn' | 'block';
  text: string;
}

/** What Google will make of a video (POST /jane-ads/video/check). */
export interface AdVideoCheck {
  ok: boolean;
  facts: AdVideoFact[];
  upright: boolean;
  duration: number;
  /** Pictures taken from the video, for placements that show one beside it. */
  stills: string[];
  /** A video already on YouTube. */
  video_id?: string;
  title?: string;
  thumbnail_url?: string;
}

/** One of several ads on the Style step: what it says (an angle) and its style ('' = Jane picks). */
export interface PlannedAd {
  angle: string;
  vsg01_format_id: string;
}

/** The ads Jane is making (or made) for the wizard's Ads step. */
export interface AdPreview {
  id: string;
  count: number;
  status: 'running' | 'done' | 'failed';
  error: string;
  results: PreviewAd[];
  /** Several ads: what each says and its style, in order. Empty for a single ad. */
  ads?: PlannedAd[];
}

export interface ExistingPost {
  platform: 'instagram' | 'facebook';
  post_id: string;
  text: string;
  image_url: string;
  is_video: boolean;
  permalink: string;
  created_at: string;
  account?: string;
}

/** A post URI published for the brand (Content Library), handed to the campaign wizard so
 *  its video or photos run as a TikTok ad. Unlike ExistingPost, this is a file we host. */
export interface PublishedPostCreative {
  draft_id: string;
  caption: string;
  video_url?: string;
  /** Carousel photos, in order — at least 2 when there is no video. */
  photo_urls?: string[];
}

export interface BillingRow {
  business_id: string;
  label?: string; // owning account email, best-effort
  campaigns: number;
  charges: number;
  real_spend_ngn: number; // what Meta actually charged us
  billed_ngn: number; // what we charged the customer's wallet
  margin_ngn: number; // our service fee earned
}

export interface BillingSummary {
  from_date: string | null;
  to_date: string | null;
  per_user: BillingRow[];
  totals: { real_spend_ngn: number; billed_ngn: number; margin_ngn: number; charges: number; users: number };
}

export interface WalletTransaction {
  transaction_id: string;
  type: 'topup' | 'ad_spend' | 'conversation_charge' | 'refund' | 'adjustment';
  amount_ngn: number; // signed: + credit, − debit
  balance_after_ngn: number;
  reference: string;
  campaign_id: string;
  created_at: string;
}

export interface WalletInfo {
  balance_ngn: number;
  currency: string;
  min_topup_ngn: number;
  transactions: WalletTransaction[];
}

export interface SavedChatMessage {
  message_id: string;
  role: 'user' | 'jane';
  kind: 'text' | 'result';
  text: string;
  result: LaunchFromMessageResult | null;
  thread_id?: string;
  created_at: string;
  updated_at: string;
}

export interface ThreadSummary {
  thread_id: string;
  title: string;
  status: 'draft' | 'planned' | 'launched';
  preview: string;
  created_at: string;
  updated_at: string;
}

/** The Home surface (DASH-PRD-01 §4) — the four questions in one payload.
 *
 * `people_messaged` and a card's `people_messaged` are `null`, never 0, where the
 * campaign cannot report conversations: Meta only counts them for native
 * Click-to-WhatsApp, so a wa.me link ad reads 0 for its whole life. Rendering that
 * as "0 people messaged you" tells a client their ad failed when we simply can't
 * see it — always branch on the null. */
export interface DashboardHome {
  since_you_last_looked: {
    since: string | null; // null on a first visit — there is no delta to show yet
    people_messaged: number | null; // null = nothing measurable, NOT zero
    countable_campaigns: number;
    uncountable_campaigns: number; // running WhatsApp ads we genuinely can't measure
  };
  live_campaigns: {
    campaign_id: string;
    name: string;
    status: string;
    budget_ngn: number | null; // what the CLIENT stated, not the ad spend
    spent_ngn: number | null;
    ends_at: string | null;
    people_messaged: number | null; // null = suppressed, omit the line entirely
    conversations_reportable: boolean;
    image_url: string;
  }[];
  money: { wallet_ngn: number; credits: number | null; low: boolean; min_topup_ngn: number };
  suggestions: {
    kind: string;
    text: string;
    detail: string;
    action_label: string;
    action: string;
    campaign_id: string;
  }[];
  is_first_run: boolean;
}

/** A campaign's decision record (CI-SPEC-01 Part 1) — what Jane decided and why.
 *  Admin-only: it carries other businesses' reasoning and is never client-facing. */
export interface CampaignRecord {
  campaign_id: string;
  created_at: string | null;
  exploration: boolean;
  generated_count: number;
  context: {
    business_category: string;
    city: string;
    budget_tier: string;
    platform: string;
    area: string[];
    conversion_location: string;
    purchase_behaviour: string;
    geo_strategy: string;
  };
  strategy: {
    geo_pockets: string[];
    platform_chosen: string[];
    purchase_behaviour: string;
    behaviour_source: string;
    plans_generated: { rank: number; recommended: boolean; who_its_for: string; trigger: string }[];
    plan_selected: { rank?: number; who_its_for?: string } | null;
    plan_recommended: { rank?: number; who_its_for?: string } | null;
    recommendation_diverged: boolean;
    corpus_coverage: string;
    corpus_records_cited: { strategy_id?: string; version?: number }[];
  };
  creative: { format_id: string; asset_source: string; media_type: string; headline: string };
  budget: {
    stated_ngn: number;
    effective_spend_ngn: number;
    service_fee_ngn: number;
    duration_days: number;
    budget_tier: string;
    budget_source: string;
  };
  modifications: { field: string; from: unknown; to: unknown; changed_at: string }[];
  results: Record<string, unknown> | null;
}

export interface BucketView {
  bucket: Record<string, string>;
  headline: {
    campaigns: number;
    threshold_state: string;
    median_cost_per_conversation_ngn: number | null;
    repeat_rate: number | null;
    plan_acceptance_rate: number | null;
    recommendation_divergence_rate: number | null;
    exploration_share: number | null;
  };
  comparison: {
    dimension: string;
    campaigns: number;
    threshold_state: string;
    thresholds: { observe: number; bias: number; claim: number };
    message?: string;
    rows: {
      value: string;
      campaigns: number;
      median_cost_per_conversation_ngn: number | null;
      with_results: number;
      sufficient: boolean;
    }[];
  };
}

export interface DigestView {
  window_days: number;
  campaigns: number;
  items: { kind: string; text: string }[];
}

/** What to do with URI campaigns still in the Google Ads account being let go of. */
export type GoogleReleaseOptions = { pauseCampaigns?: boolean; keepRunning?: boolean };

export type GoogleReleaseResult = {
  released: boolean;
  removed: boolean;
  google_note: string;
  campaigns_paused?: number;
  campaigns_left_running?: number;
};

/** The 409 detail when URI campaigns are still in that account. */
export type GoogleCampaignsInAccount = {
  code: 'google_campaigns_in_account';
  message: string;
  running: number;
  campaigns: { campaign_id: string; name: string; delivery: string }[];
};

const googleReleaseParams = (o: GoogleReleaseOptions) => ({
  ...(o.pauseCampaigns ? { pause_campaigns: true } : {}),
  ...(o.keepRunning ? { keep_running: true } : {}),
});

/** One of URI's own Google Ads accounts ("Run by URI"), as the admin screen lists it. */
export type GoogleUriAccount = {
  customer_id: string;
  name: string;
  currency_code: string;
  billing_ready: boolean;
  brand_id: string | null;
  brand_name?: string;
  added_at?: string;
};

export interface AdsBrief {
  service_area: string[];
  excluded_locations: string[];
  constraints: string[];
  tracking: 'none' | 'messages_only' | 'website_pixel' | 'website_purchases';
  success_definition: string;
  qualified_lead_definition: string;
  customer_data: string;
  assets_available: string;
  previous_results: string;
}

export interface AdsBriefResponse {
  brief: AdsBrief;
  constraint_options: Record<string, string>;
  tracking_options: string[];
}

export interface PlanCheckIssue {
  code: string;
  level: 'block' | 'warning';
  message: string;
  overridable?: boolean;
}

export interface PlanChecks {
  issues: PlanCheckIssue[];
  blocking: PlanCheckIssue[];
  structure: {
    campaigns: number;
    ad_sets: number;
    ads_per_ad_set: number;
    /** "ad set" on Meta, "ad group" on Google and TikTok. */
    group_word?: string;
    per_ad_set_daily_ngn?: number;
    budget_type: string;
    daily_ngn: number;
    days: number;
    total_ngn: number;
    why: string;
    recommended?: { concepts: number; ad_sets?: number; structure: 'single' | 'abo' | 'grouped' | 'cbo'; why: string };
  };
  brief_missing: string[];
  confidence: 'normal' | 'lower';
  can_launch: boolean;
}

export class CampaignService {
  /** Conversational planning: Jane parses a plain-English message and returns her plan
   * (or asks a follow-up). Does NOT create anything — used for the chat preview. */
  static async understand(message: string, businessName = '', category = '') {
    const res = await UriHttpClient.getClient().post('/jane-ads/understand', {
      message,
      business_name: businessName,
      category,
    });
    return res.data as {
      decision?: string;
      understood?: UnderstoodFields;
      question?: string;
      explanation?: string;
      behaviour?: string;
      platforms?: CampaignPlatform[];
      geo?: { pins?: { name: string }[] } | null;
    };
  }

  /** The full one-shot: message -> plan -> creative (generated, uploaded, or drafted) -> real (PAUSED) campaign,
   * all in a single call. Superseded by planFromMessage()+launchPlan() below for the chat UI (plan-then-launch,
   * reviewable before anything touches Meta) — kept for any caller that genuinely wants one-shot behavior. */
  static async launchFromMessage(payload: {
    message: string;
    business_name?: string;
    category?: string;
    creative_source?: CreativeSource;
    reference_image_url?: string;
    is_video?: boolean;
    draft_id?: string;
    whatsapp_number?: string; // where leads route; sent when answering need_whatsapp
  }): Promise<LaunchFromMessageResult> {
    // NL parse + geo lookup + creative generation + the real Meta API calls have been
    // observed taking 90-130s end to end — past the client's global 120s default,
    // which was cutting off successful requests mid-flight. Give this one call room.
    const res = await UriHttpClient.getClient().post('/jane-ads/meta/launch-from-message', payload, {
      timeout: 240000,
    });
    return res.data as LaunchFromMessageResult;
  }

  /** The brand's own recent posts on a connected account, to run as an ad. */
  static async listExistingPosts(platform: 'instagram' | 'facebook'): Promise<ExistingPost[]> {
    const res = await UriHttpClient.getClient().get('/jane-ads/existing-posts', { params: { platform } });
    return res.data?.posts ?? [];
  }

  /** Plan-before-launch, step 1: Jane understands the message, decides the platform,
   * and generates the creative — nothing touches Meta yet. Returns a reviewable plan
   * (plan_id) that can be launched later via launchPlan(), or just left alone —
   * nothing is lost if the user never confirms it. */
  static async planFromMessage(payload: {
    message: string;
    /** The client's Meta campaign objective, picked at the start of the conversation.
     * Omitted means they have not chosen and Jane falls back to the one her goal
     * implies — which is what she always did, and got wrong often enough to matter. */
    objective?: string;
    /** What the client wants people to DO under that objective (objectives.ACTIONS). */
    desired_action?: string;
    business_name?: string;
    category?: string;
    creative_source?: CreativeSource;
    reference_image_url?: string;
    is_video?: boolean;
    /** Google video ads: a video already on YouTube, and the picture shown beside a video. */
    youtube_video_id?: string;
    video_still_url?: string;
    draft_id?: string;
    /** creative_source: 'preview' — the ads already made and approved on the wizard's Ads step. */
    preview_id?: string;
    // creative_source: 'existing_post' — a post already published on the brand's own account.
    // reference_image_url is its picture (preview only).
    existing_post_platform?: 'instagram' | 'facebook';
    existing_post_id?: string;
    existing_post_caption?: string;
    // "Make several ads" — Jane generates this many distinct concepts instead of
    // one, each its own credit. Only meaningful with creative_source: 'generate'.
    concepts?: number;
    // VSG-01 v3 (§1.2/§6) — what reference_image_url actually shows, per the user's own
    // confirmation collected right after upload/recomposite. Undefined ("Skip") means
    // exactly what it always meant: use the photo as-is, no format-selection attempt.
    asset_attestation?: AssetAttestation;
    // The user's own pick from suggestAdFormat()'s alternatives (the "change" link
    // on the Style row). Undefined means "use whatever ranks best" (unchanged default).
    vsg01_format_id?: string;
    creative_path?: CreativeProvenanceInput['creative_path'];
    video_job_id?: string;
    ugc_kind?: UgcKind;
    ugc_rights_confirmed?: boolean;
    reuse_image_url?: string; // refinement — keep the prior plan's image (no regen/credit)
    whatsapp_number?: string; // where leads route; sent when answering need_whatsapp
    thread_id?: string; // which campaign thread this plan belongs to (Tier E)
    selected_plan_variant?: PlanVariant; // echo back the exact variant shown in
    // choose_plan_variant to confirm a selection
    variant_group_id?: string; // echo back the id from choose_plan_variant so
    // multiple selected variants' builds are tied together
    // Answering choose_destination. 'ask' opens the picker; a concrete type uses it for
    // this campaign AND saves it as the brand's default, so a returning brand is never
    // re-asked. destination_value is read per type — the number, the domain, the handle,
    // or the pasted URL; blank keeps whatever the brand already has for that type.
    destination_type?: 'ask' | 'whatsapp' | 'website' | 'instagram_dm' | 'custom';
    destination_value?: string;
    destination_cta?: string;
    // The client's OWN audience, in their words — the "none of these" answer to the
    // plan picker. Outranks selected_plan_variant and the brand profile, and counts
    // as having chosen, so the picker isn't presented again.
    target_audience?: string;
    // Explicit user platform choice, additive on top of Jane's own silent pick —
    // "" (default/omitted) keeps today's behaviour exactly as-is. "tiktok" asks for
    // TikTok specifically; the backend returns a tiktok_not_configured or
    // tiktok_needs_video early_return if that can't be honoured right now.
    preferred_platform?: '' | 'meta' | 'tiktok' | 'google';
    // Where on Google: search | display | demand_gen (YouTube & Discover) | pmax (everywhere).
    google_placement?: 'search' | 'display' | 'demand_gen' | 'pmax';
    // TikTok Carousel Ads (2+ photos, no video) — additive, TikTok-only. TikTok has
    // no single-static-image ad unit at all (video or Carousel Ads only), so this is
    // how a photo-only business reaches TikTok without shooting a video. Ignored
    // entirely for a Meta-bound plan, and ignored here too unless there are 2+ URLs.
    carousel_image_urls?: string[];
    // Meta: the client's other photos, each run as another ad in the same campaign.
    extra_image_urls?: string[];
    // Multi-platform campaigns: an explicit real number instead of folding it into
    // `message` for the NL layer to re-parse — safer for a money-critical field.
    // Applied deterministically server-side, overriding whatever the brief text says.
    budget_ngn_override?: number;
    days_override?: number;
    // Ties this plan to its sibling plans launched for the SAME brief on other
    // platforms (one id generated client-side per multi-platform submission).
    campaign_group_id?: string;
  }): Promise<LaunchFromMessageResult> {
    const res = await UriHttpClient.getClient().post('/jane-ads/meta/plan-from-message', payload, { timeout: 240000 });
    return res.data as LaunchFromMessageResult;
  }

  /** Plan-before-launch, step 2 — the only call that actually creates a real (paused) Meta campaign. */
  /** The review step: the plan as individually editable lines.
   *
   * Sits between the plan card and the launch button so a client changes the ad
   * before their wallet moves, rather than discovering it afterwards in Ads Manager.
   */
  static async getPlanFields(planId: string): Promise<{ plan_id: string; fields: PlanField[] }> {
    const res = await UriHttpClient.getClient().get(`/jane-ads/meta/plan/${planId}/fields`);
    return res.data as { plan_id: string; fields: PlanField[] };
  }

  /** Save edits. The backend validates each one against the same machinery the launch
   * uses (Meta's location and interest catalogues, the policy scan, the brand's spend
   * cap), so anything it accepts here cannot fail at launch. Rejections come back per
   * field and do NOT discard the edits that were fine — never drop typed work. */
  static async savePlanFields(planId: string, edits: Record<string, unknown>): Promise<PlanFieldsSaveResult> {
    // Location and interest edits each cost a round trip to Meta's search, so this is
    // slower than a normal PATCH.
    const res = await UriHttpClient.getClient().patch(
      `/jane-ads/meta/plan/${planId}/fields`,
      { edits },
      { timeout: 90000 }
    );
    return res.data as PlanFieldsSaveResult;
  }

  /** Who a LIVE campaign currently targets, read fresh from Meta.
   *
   * `baseline` is a fingerprint of that targeting. Send it back with the save: if it
   * no longer matches, somebody changed the ad set in Ads Manager since this screen
   * was drawn and the save is refused rather than overwriting their work. */
  static async getLiveTargeting(campaignId: string): Promise<LiveTargeting> {
    const res = await UriHttpClient.getClient().get(`/jane-ads/meta/campaigns/${campaignId}/targeting`, {
      timeout: 60000,
    });
    return res.data as LiveTargeting;
  }

  /** Change who a live campaign targets. Validated with Meta, written, then READ BACK
   * — the result describes what Meta actually holds, not what we sent. */
  static async saveLiveTargeting(
    campaignId: string,
    edits: Record<string, unknown>,
    baseline: string
  ): Promise<LiveTargetingSaveResult> {
    const res = await UriHttpClient.getClient().patch(
      `/jane-ads/meta/campaigns/${campaignId}/targeting`,
      { edits, baseline },
      { timeout: 120000 }
    );
    return res.data as LiveTargetingSaveResult;
  }

  /** Price an extension before anything is charged or changed. */
  static async getExtendQuote(campaignId: string, days: number): Promise<ExtendQuote> {
    const res = await UriHttpClient.getClient().get(`/jane-ads/meta/campaigns/${campaignId}/extend-quote`, {
      params: { days },
      timeout: 60000,
    });
    return res.data as ExtendQuote;
  }

  /** Keep a campaign running past its end date. Keeps the campaign, the creative and
   * everything Meta has learned — only the end date moves. `confirm` is required
   * because this restarts spending on a campaign that had stopped. */
  static async extendCampaign(campaignId: string, days: number): Promise<ExtendResult> {
    const res = await UriHttpClient.getClient().post(
      `/jane-ads/meta/campaigns/${campaignId}/extend`,
      { days, confirm: true },
      { timeout: 120000 }
    );
    return res.data as ExtendResult;
  }

  /** Campaign objectives, for the picker Jane opens with — platform "tiktok" gets
   *  TikTok-accurate blurbs instead of Meta's (same five choices either way). */
  static async getObjectives(platform: 'meta' | 'tiktok' = 'meta'): Promise<CampaignObjectiveChoice[]> {
    const res = await UriHttpClient.getClient().get('/jane-ads/objectives', { params: { platform } });
    return (res.data as { objectives: CampaignObjectiveChoice[] }).objectives;
  }

  /** The brand's standing ads brief — saved once, every plan is checked against it. */
  static async getAdsBrief(): Promise<AdsBriefResponse> {
    return (await UriHttpClient.getClient().get('/jane-ads/brief')).data as AdsBriefResponse;
  }

  static async saveAdsBrief(brief: Partial<AdsBrief>): Promise<AdsBrief> {
    const saved = ((await UriHttpClient.getClient().put('/jane-ads/brief', brief)).data as { brief: AdsBrief }).brief;
    // What the brief rules out decides which creative options are open.
    window.dispatchEvent(new Event('ads-brief-changed'));
    return saved;
  }

  static async getAdsMode(): Promise<AdsViewMode> {
    return ((await UriHttpClient.getClient().get('/jane-ads/mode')).data as { mode: AdsViewMode }).mode;
  }

  static async setAdsMode(mode: AdsViewMode): Promise<AdsViewMode> {
    return ((await UriHttpClient.getClient().put('/jane-ads/mode', { mode })).data as { mode: AdsViewMode }).mode;
  }

  static async creativePaths(params: {
    category?: string;
    description?: string;
    has_own_media?: boolean;
  }): Promise<CreativePathsInfo> {
    return (await UriHttpClient.getClient().get('/jane-ads/creative/paths', { params })).data as CreativePathsInfo;
  }

  static async aiVideos(): Promise<AiVideoChoice[]> {
    return ((await UriHttpClient.getClient().get('/jane-ads/creative/ai-videos')).data as { videos: AiVideoChoice[] })
      .videos;
  }

  static async creatorBrief(body: { ugc_kind: UgcKind; description?: string; offer?: string }): Promise<CreatorBrief> {
    return (
      (await UriHttpClient.getClient().post('/jane-ads/creative/creator-brief', body, { timeout: 90000 })).data as {
        brief: CreatorBrief;
      }
    ).brief;
  }

  /** What a plan launches as, and anything in it that conflicts with the brief. */
  static async planChecks(planId: string): Promise<PlanChecks> {
    return (await UriHttpClient.getClient().get(`/jane-ads/meta/plan/${planId}/checks`)).data as PlanChecks;
  }

  static async addPlanAd(
    planId: string,
    body: {
      source: 'generate' | 'upload';
      auto?: boolean;
      reference_image_url?: string;
      is_video?: boolean;
      asset_attestation?: AssetAttestation;
    } & Partial<CreativeProvenanceInput>
  ): Promise<PlanAdsState> {
    const { job_id } = (await UriHttpClient.getClient().post(`/jane-ads/meta/plan/${planId}/ad-jobs`, body)).data as {
      job_id: string;
    };
    return CampaignService.waitForAdJob<PlanAdsState>(job_id);
  }

  /** Ads are made in the background: a long request would be cut at 120 seconds. */
  static async waitForAdJob<T>(jobId: string): Promise<T> {
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, 3000));
      const job = (await UriHttpClient.getClient().get(`/jane-ads/ad-jobs/${jobId}`)).data as {
        status: 'running' | 'done' | 'failed';
        result?: T;
        detail?: string;
      };
      if (job.status === 'done') return job.result as T;
      if (job.status === 'failed') {
        // The same shape a refused request has, so callers read the reason the same way.
        throw { response: { data: { detail: job.detail } } };
      }
    }
  }

  static async editPlanAd(planId: string, index: number, headline: string, primaryText: string): Promise<PlanAdsState> {
    return (
      await UriHttpClient.getClient().patch(`/jane-ads/meta/plan/${planId}/ads/${index}`, {
        headline,
        primary_text: primaryText,
      })
    ).data as PlanAdsState;
  }

  static async removePlanAd(planId: string, index: number): Promise<PlanAdsState> {
    return (await UriHttpClient.getClient().delete(`/jane-ads/meta/plan/${planId}/ads/${index}`)).data as PlanAdsState;
  }

  /** 'auto' hands the layout back to the budget table. */
  static async setPlanAdLayout(planId: string, layout: PlanAdLayout | 'auto'): Promise<PlanAdsState> {
    return (await UriHttpClient.getClient().post(`/jane-ads/meta/plan/${planId}/layout`, { layout }))
      .data as PlanAdsState;
  }

  /** Where a plan's launch actually stands — the launch request can outlast the
   *  connection (a TikTok video is re-encoded first), so its own answer isn't final. */
  static async getPlanStatus(planId: string): Promise<{
    status: 'pending' | 'launching' | 'launched' | 'expired' | string;
    campaign_id: string;
    platform: string;
    last_launch_error: string;
    /** Anything the client should know about how it launched (e.g. a post run as a new ad). */
    launch_note?: string;
  }> {
    return (await UriHttpClient.getClient().get(`/jane-ads/meta/plan/${planId}/status`)).data;
  }

  static async launchPlan(planId: string, allowOutOfArea = false): Promise<LaunchFromMessageResult> {
    // 4 minutes, matching planFromMessage. A launch does real work on Meta's side
    // (creative upload, then campaign -> ad set -> creative -> ad) and 2 minutes was
    // not always enough: the request timed out client-side and showed a network error
    // while the server went on to publish the campaign successfully — so the user was
    // told it failed when it hadn't. Live-reported.
    const res = await UriHttpClient.getClient().post(
      `/jane-ads/meta/plan/${planId}/launch`,
      { allow_out_of_area: allowOutOfArea },
      { timeout: 240000 }
    );
    return res.data as LaunchFromMessageResult;
  }

  /** Ask Jane about an existing plan — "why this budget?", "what if I spent half?", or
   * a correction ("students aren't my main buyers"). Never fabricates a number: answers
   * come from the plan's own persisted derivation, or a real re-run of the decision
   * engine for a what-if. A correction ("challenge") comes back as a preview first —
   * resend with confirmCorrection=true to actually replace the stored plan. */
  static async askAboutPlan(planId: string, question: string, confirmCorrection = false): Promise<PlanAskResult> {
    const res = await UriHttpClient.getClient().post(
      `/jane-ads/meta/plan/${planId}/ask`,
      { question, confirm_correction: confirmCorrection },
      { timeout: 30000 }
    );
    return res.data as PlanAskResult;
  }

  /** The active brand's campaigns + live metrics, for the management view. */
  static async listCampaigns(): Promise<{ campaigns: CampaignRow[] }> {
    const res = await UriHttpClient.getClient().get('/jane-ads/meta/campaigns');
    return res.data as { campaigns: CampaignRow[] };
  }

  /** Upload the user's own photo or video to use as the campaign media. */
  static async uploadMedia(file: File): Promise<{ url: string; is_video: boolean }> {
    if (file.type.startsWith('video/')) {
      try {
        return { url: await CampaignService.uploadVideoDirect(file), is_video: true };
      } catch (direct) {
        // The browser can be barred from uploading straight to storage (e.g. the page is
        // on www.urisocial.com and storage only lists urisocial.com) — that shows up as a
        // network error, never reaching storage at all. Our own API takes the same video.
        if ((direct as Error)?.message?.startsWith('Video must be under')) throw direct;
        console.warn('[uploadMedia] direct video upload failed, sending through API', direct);
        return CampaignService.uploadViaApi(file, 600000);
      }
    }
    return CampaignService.uploadViaApi(file);
  }

  private static async uploadViaApi(file: File, timeout?: number): Promise<{ url: string; is_video: boolean }> {
    const form = new FormData();
    form.append('file', file);
    const res = await UriHttpClient.getClient().post('/jane-ads/creative/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      ...(timeout ? { timeout } : {}),
    });
    return res.data as { url: string; is_video: boolean };
  }

  /** A phone video relayed through our API on a slow connection outlasts the request
   *  timeout, so it goes straight to S3 via a presigned PUT URL we sign server-side —
   *  our backend never sits in the transfer path. */
  private static async uploadVideoDirect(file: File): Promise<string> {
    if (file.size > MAX_VIDEO_UPLOAD_BYTES) {
      throw new Error(`Video must be under ${MAX_VIDEO_UPLOAD_BYTES / (1024 * 1024)} MB.`);
    }
    const contentType = file.type || 'video/mp4';
    // One retry with a fresh link: a phone/office connection dropping mid-upload is the
    // usual failure, and the second try often goes through.
    let lastError: Error | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await UriHttpClient.getClient().post('/jane-ads/creative/upload-signature', null, {
        params: { content_type: contentType },
      });
      const signed = res.data as S3SignedUpload;
      let put: Response;
      try {
        put = await fetch(signed.put_url, { method: 'PUT', body: file, headers: { 'Content-Type': contentType } });
      } catch {
        lastError = new Error('The upload was interrupted — check your connection and try again.');
        continue;
      }
      if (put.ok) return signed.public_url;
      lastError = new Error(
        `The video upload was refused (${put.status}). Try again, or contact support if it keeps happening.`
      );
      if (put.status < 500) break;
    }
    throw lastError ?? new Error("Couldn't upload that video — try again.");
  }

  /** Recent drafts (with images) the user already created, to reuse as campaign media. */
  static async listDrafts(limit = 10): Promise<{ drafts: DraftSummary[] }> {
    const res = await UriHttpClient.getClient().get('/jane-ads/creative/drafts', { params: { limit } });
    return res.data as { drafts: DraftSummary[] };
  }

  /** The Visual Styles — Ads library (Brand Playbook section + the "Style: {name}"
   *  chip on a generated ad). Not brand-scoped — same list for everyone. */
  /** Suggested budgets for the builder's budget step, worked out from the same rules the planner
   *  enforces (daily floors, the fee, the longest run), each saying what it buys. */
  /** How many ads, in how many ad sets, a Meta budget should test (PRD WS5 budget table). */
  static async getBudgetStructure(
    budgetNgn: number,
    days: number
  ): Promise<{ ads: number; ad_sets: number; band: string; why: string; days: number }> {
    const res = await UriHttpClient.getClient().get('/jane-ads/budget-structure', {
      params: { budget_ngn: budgetNgn, days },
    });
    return res.data;
  }

  static async getBudgetSuggestions(platform: string, days: number): Promise<BudgetSuggestions> {
    const res = await UriHttpClient.getClient().get('/jane-ads/budget-suggestions', { params: { platform, days } });
    return res.data as BudgetSuggestions;
  }

  // ── The wizard's Ads step: the ads before the plan ──────────────────────────
  /** Jane starts making the campaign's ads; poll getAdPreview to see each as it arrives. */
  static async startAdPreview(body: {
    count: number;
    description: string;
    city?: string;
    objective?: string;
    destination_type?: string;
    budget_ngn?: number;
    vsg01_format_id?: string;
    platform?: 'meta' | 'tiktok';
    /** Several ads: what each says and its style. Sets the count. */
    ads?: PlannedAd[];
  }): Promise<AdPreview> {
    return (await UriHttpClient.getClient().post('/jane-ads/ad-previews', body)).data as AdPreview;
  }

  static async getAdPreview(previewId: string): Promise<AdPreview> {
    return (await UriHttpClient.getClient().get(`/jane-ads/ad-previews/${previewId}`)).data as AdPreview;
  }

  static async editPreviewAd(
    previewId: string,
    index: number,
    headline: string,
    primaryText: string
  ): Promise<PreviewAd> {
    return (
      await UriHttpClient.getClient().patch(`/jane-ads/ad-previews/${previewId}/ads/${index}`, {
        headline,
        primary_text: primaryText,
      })
    ).data as PreviewAd;
  }

  static async removePreviewAd(previewId: string, index: number): Promise<AdPreview> {
    return (await UriHttpClient.getClient().delete(`/jane-ads/ad-previews/${previewId}/ads/${index}`))
      .data as AdPreview;
  }

  /** Make one ad again; with a style, in that style ("Change style"). */
  static async redoPreviewAd(previewId: string, index: number, vsg01FormatId?: string): Promise<AdPreview> {
    return (
      await UriHttpClient.getClient().post(
        `/jane-ads/ad-previews/${previewId}/ads/${index}/redo`,
        vsg01FormatId ? { vsg01_format_id: vsg01FormatId } : {}
      )
    ).data as AdPreview;
  }

  /** What Google will make of a video before it's used: an uploaded/saved video (video_url) or a
   *  video already on YouTube (youtube_link). Throws with a plain message when it can't run. */
  static async checkAdVideo(body: {
    video_url?: string;
    youtube_link?: string;
    placement: string;
  }): Promise<AdVideoCheck> {
    return (await UriHttpClient.getClient().post('/jane-ads/video/check', body, { timeout: 90000 }))
      .data as AdVideoCheck;
  }

  static async getAdFormats(): Promise<{ formats: AdFormat[] }> {
    const res = await UriHttpClient.getClient().get('/jane-ads/ad-formats');
    return res.data as { formats: AdFormat[] };
  }

  /** The pre-generation "Style — {name} · change" moment — the same ranking a real
   *  generation call would use, computed before generating so it can be shown and
   *  overridden (pass the pick back as vsg01_format_id on planFromMessage/
   *  continueWithSource). suggested/alternatives are both empty when nothing is
   *  eligible (a plain video, no eligible format, or VSG-01 has nothing approved). */
  static async suggestAdFormat(params: {
    asset_attestation?: AssetAttestation;
    recomposite?: boolean;
    is_video?: boolean;
    /** The user's own ad brief so far — lets the backend favor a format whose
     *  content shape actually matches what's being said (a stated price, a
     *  quoted testimonial, a comparison), on top of plain photo/eligibility
     *  ranking. Optional — omitted just means eligibility-only ranking. */
    description?: string;
  }): Promise<{
    suggested: AdFormat | null;
    alternatives: AdFormat[];
    needs_in_brief?: Record<string, string>;
    credits?: Record<string, number>;
    billing_mode?: 'off' | 'shadow' | 'on';
    /** Several ads: for each angle, the styles that carry it best, best first (only ones this brief supports). */
    for_angles?: Record<string, string[]>;
  }> {
    const res = await UriHttpClient.getClient().post('/jane-ads/creative/suggest-format', params);
    // needs_in_brief: the fact-led styles this brief can't support, with why ("Needs an event with a date
    // in your brief") — shown greyed, never suggested.
    return res.data as {
      suggested: AdFormat | null;
      alternatives: AdFormat[];
      needs_in_brief?: Record<string, string>;
      credits?: Record<string, number>;
      billing_mode?: 'off' | 'shadow' | 'on';
      for_angles?: Record<string, string[]>;
    };
  }

  /** Turn a campaign on (starts spending its budget) or off. */
  static async setCampaignStatus(campaignId: string, active: boolean): Promise<{ status: string }> {
    const res = await UriHttpClient.getClient().post(`/jane-ads/meta/campaigns/${campaignId}/status`, { active });
    return res.data as { status: string };
  }

  /** Permanently delete a campaign. */
  static async deleteCampaign(campaignId: string): Promise<void> {
    await UriHttpClient.getClient().delete(`/jane-ads/meta/campaigns/${campaignId}`);
  }

  /** The active brand's ad-wallet balance + recent ledger (brand-scoped; no id to pass). */
  static async getWallet(): Promise<WalletInfo> {
    const res = await UriHttpClient.getClient().get('/jane-ads/wallet');
    return res.data as WalletInfo;
  }

  /** The Home surface — one call, because §11 requires the delta to answer before
   *  anything heavy renders on a mid-range phone. */
  static async getDashboardHome(): Promise<DashboardHome> {
    const res = await UriHttpClient.getClient().get('/jane-ads/dashboard/home');
    return res.data as DashboardHome;
  }

  /** Admin-only intelligence surfaces (CI-SPEC-01 §4). Never reachable from a
   *  client-facing screen — they hold other businesses' performance data. */
  static async listCampaignRecords(limit = 50): Promise<{ records: CampaignRecord[] }> {
    const res = await UriHttpClient.getClient().get('/jane-ads/admin/intelligence/records', {
      params: { limit },
    });
    return res.data as { records: CampaignRecord[] };
  }

  static async getCampaignRecord(campaignId: string): Promise<CampaignRecord> {
    const res = await UriHttpClient.getClient().get(`/jane-ads/admin/intelligence/campaign/${campaignId}`);
    return res.data as CampaignRecord;
  }

  static async getBucket(params: {
    business_category?: string;
    city?: string;
    budget_tier?: string;
    dimension?: string;
  }): Promise<BucketView> {
    const res = await UriHttpClient.getClient().get('/jane-ads/admin/intelligence/bucket', {
      params,
    });
    return res.data as BucketView;
  }

  static async getDigest(): Promise<DigestView> {
    const res = await UriHttpClient.getClient().get('/jane-ads/admin/intelligence/digest');
    return res.data as DigestView;
  }

  static async backfillRecordResults(): Promise<{ filled: number; failed: number }> {
    const res = await UriHttpClient.getClient().post('/jane-ads/admin/intelligence/backfill-results', {});
    return res.data as { filled: number; failed: number };
  }

  /** Start a Squad checkout to fund the active brand's ad wallet. Returns the checkout
   * URL to open; nothing is credited until the payment is confirmed on return. */
  static async fundWallet(amountNgn: number): Promise<{ checkout_url: string; reference: string; amount_ngn: number }> {
    const res = await UriHttpClient.getClient().post('/jane-ads/wallet/fund', { amount_ngn: amountNgn });
    return res.data as { checkout_url: string; reference: string; amount_ngn: number };
  }

  /** Verify a top-up on return from Squad and credit the wallet (idempotent). */
  static async verifyTopup(reference: string): Promise<{ status: string; balance_ngn?: number }> {
    const res = await UriHttpClient.getClient().get(`/jane-ads/wallet/topup/${reference}/verify`);
    return res.data as { status: string; balance_ngn?: number };
  }

  /** Whether the logged-in user may see the admin billing report. */
  static async billingAccess(): Promise<boolean> {
    try {
      const res = await UriHttpClient.getClient().get('/jane-ads/admin/access');
      return !!(res.data as { allowed?: boolean }).allowed;
    } catch {
      return false;
    }
  }

  /** Admin: per-customer ad spend / billed / margin, plus grand totals. */
  static async billingSummary(fromDate?: string, toDate?: string): Promise<BillingSummary> {
    const params: Record<string, string> = {};
    if (fromDate) params.from_date = fromDate;
    if (toDate) params.to_date = toDate;
    const res = await UriHttpClient.getClient().get('/jane-ads/admin/billing-summary', { params });
    return res.data as BillingSummary;
  }

  /** Admin: download the billing report as a CSV file (triggers a browser download). */
  static async downloadBillingCsv(fromDate?: string, toDate?: string): Promise<void> {
    const params: Record<string, string> = { format: 'csv' };
    if (fromDate) params.from_date = fromDate;
    if (toDate) params.to_date = toDate;
    const res = await UriHttpClient.getClient().get('/jane-ads/admin/billing-summary', {
      params,
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data as BlobPart], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jane-ads-billing.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  }

  /** The active brand's saved Campaigns chat transcript, oldest first. */
  static async getChatHistory(): Promise<SavedChatMessage[]> {
    const res = await UriHttpClient.getClient().get('/jane-ads/chat/history');
    return (res.data as { messages: SavedChatMessage[] }).messages || [];
  }

  /** Save (or update in place, by the same message_id) one chat message. Fire-and-forget
   * from the caller's side — a save failing shouldn't block the chat itself working. */
  static async saveChatMessage(msg: {
    message_id: string;
    role: 'user' | 'jane';
    kind: 'text' | 'result';
    text?: string;
    result?: LaunchFromMessageResult | null;
    thread_id?: string;
  }): Promise<void> {
    await UriHttpClient.getClient().put(`/jane-ads/chat/history/${msg.message_id}`, msg);
  }

  /** The active brand's campaign threads (the rail), most-recently-active first. */
  static async listThreads(): Promise<ThreadSummary[]> {
    try {
      const res = await UriHttpClient.getClient().get('/jane-ads/threads');
      return (res.data as { threads: ThreadSummary[] }).threads || [];
    } catch {
      return [];
    }
  }

  /** Start a fresh campaign thread ('+ New'). */
  static async createThread(title = 'New campaign'): Promise<ThreadSummary> {
    const res = await UriHttpClient.getClient().post('/jane-ads/threads', { title });
    return res.data as ThreadSummary;
  }

  /** One thread's saved messages, oldest first. */
  static async getThreadHistory(threadId: string): Promise<SavedChatMessage[]> {
    const res = await UriHttpClient.getClient().get(`/jane-ads/threads/${threadId}/history`);
    return (res.data as { messages: SavedChatMessage[] }).messages || [];
  }

  /** Clone a launched campaign into a new draft thread; returns the new thread + the
   * seed message the caller sends to rebuild the plan. */
  static async duplicateThread(threadId: string): Promise<{ thread: ThreadSummary; seed_message: string }> {
    const res = await UriHttpClient.getClient().post(`/jane-ads/threads/${threadId}/duplicate`, {});
    return res.data as { thread: ThreadSummary; seed_message: string };
  }

  /** Remove a conversation from the thread rail. Never touches the brand's actual
   * launched campaigns — those keep running in 'Campaign Manager' regardless. */
  static async deleteThread(threadId: string): Promise<void> {
    await UriHttpClient.getClient().delete(`/jane-ads/threads/${threadId}`);
  }

  /** Backstop for the Campaign Builder wizard's autosave (campaign-wizard/
   *  wizardDraft.ts) — every in-progress run, each its own slot by draft_id,
   *  behind the wizard's own (faster, free) localStorage copy. Never typed on
   *  this side either: the backend stores and returns each payload exactly as
   *  sent. */
  static async saveWizardDraft(draftId: string, payload: Record<string, unknown>): Promise<void> {
    await UriHttpClient.getClient().post(`/jane-ads/wizard-draft/${draftId}`, { payload });
  }

  static async listWizardDrafts(): Promise<{
    drafts: { draft_id: string; payload: Record<string, unknown> | null; updated_at: string | null }[];
  }> {
    const res = await UriHttpClient.getClient().get('/jane-ads/wizard-drafts');
    return res.data as {
      drafts: { draft_id: string; payload: Record<string, unknown> | null; updated_at: string | null }[];
    };
  }

  static async deleteWizardDraftRemote(draftId: string): Promise<void> {
    await UriHttpClient.getClient().delete(`/jane-ads/wizard-draft/${draftId}`);
  }

  /** The active brand's saved WhatsApp number (where ad leads route), or '' if unset. */
  static async getWhatsapp(): Promise<string> {
    try {
      const res = await UriHttpClient.getClient().get('/jane-ads/whatsapp');
      return (res.data as { whatsapp_number?: string }).whatsapp_number || '';
    } catch {
      return '';
    }
  }

  /** Set the brand's WhatsApp number. Returns the normalized number the backend stored. */
  static async setWhatsapp(whatsappNumber: string): Promise<string> {
    const res = await UriHttpClient.getClient().put('/jane-ads/whatsapp', { whatsapp_number: whatsappNumber });
    return (res.data as { whatsapp_number: string }).whatsapp_number;
  }

  /** The active brand's per-brand Meta ads connection state (Per-Brand Page
   * Connection plan) — used by the connections settings tab to show the same
   * six states Jane's campaign flow gates on, outside of a chat. */
  static async getMetaConnectionStatus(): Promise<{
    state: string;
    page_name: string;
    whatsapp_number: string;
    connect_url: string;
  }> {
    const res = await UriHttpClient.getClient().get('/jane-ads/meta-connection/status');
    return res.data as { state: string; page_name: string; whatsapp_number: string; connect_url: string };
  }

  /** Link the brand's WhatsApp number to their ads connection — moves
   * ADS_NO_WHATSAPP to READY. Returns the normalized number the backend stored. */
  static async setMetaConnectionWhatsapp(whatsappNumber: string): Promise<string> {
    const res = await UriHttpClient.getClient().put('/jane-ads/meta-connection/whatsapp', {
      whatsapp_number: whatsappNumber,
    });
    return (res.data as { whatsapp_number: string }).whatsapp_number;
  }

  /** The active brand's Google Ads connection state — mirrors getMetaConnectionStatus's
   * shape, but Google's state machine has an extra step Meta's doesn't (choosing/linking
   * an actual Ads account), reflected in `state` and `customer_id`. */
  static async getGoogleConnectionStatus(refresh = false): Promise<{
    /** How this brand's Google ads run: 'uri' or 'own'. */
    mode?: 'uri' | 'own';
    /** A URI Google Ads account is ready for this brand. */
    uri_managed?: boolean;
    state: string;
    account_name: string;
    customer_id: string;
    whatsapp_number: string;
    /** null/undefined = eligibility not yet known (never attempted or not checked);
     * true = URI's Manager Account can create new client accounts; false = it can't
     * (needs a spend-qualified account linked first) — gates whether "Create one for
     * me" should be offered at all. */
    can_create_account?: boolean | null;
    currency_code?: string;
    /** Why Google refused the link, when it did. */
    detail?: string;
    /** URI created this account for the brand (it can't be swapped out). */
    created_by_uri?: boolean;
    /** URI's manager account ID as Google Ads shows it. */
    manager_customer_id?: string;
    /** Set when Google couldn't be asked just now; the state is then our last known one. */
    sync_error?: string;
    /** false while Google hasn't verified URI's sign-in app (it shows a warning screen first). */
    signin_verified?: boolean;
    /** We approved the link with the owner's sign-in; Google is still catching up. Nothing to do. */
    finishing?: boolean;
  }> {
    // refresh=true ("Check again") asks Google for the link's real status now.
    const res = await UriHttpClient.getClient().get('/jane-ads/google/connection/status', {
      params: refresh ? { refresh: true } : undefined,
    });
    return res.data;
  }

  /** Let go of the chosen account and go back to choosing one (also withdraws the
   * request / removes the link on Google's side). */
  static async googleChangeAccount(opts: GoogleReleaseOptions = {}): Promise<GoogleReleaseResult> {
    const res = await UriHttpClient.getClient().post('/jane-ads/google/connection/change-account', null, {
      params: googleReleaseParams(opts),
    });
    return res.data as GoogleReleaseResult;
  }

  /** "Continue with Google": the Google sign-in URL. The browser comes back to
   * Connected Accounts with ?google=linked|pending|choose|no_accounts|error. */
  static async googleSigninStart(returnTo: string): Promise<{ auth_url: string }> {
    const res = await UriHttpClient.getClient().post('/jane-ads/google/connect/signin/start', {
      return_to: returnTo,
    });
    return res.data as { auth_url: string };
  }

  /** The Google Ads accounts the owner's sign-in found, by name. */
  static async googleSigninAccounts(): Promise<{
    signed_in: boolean;
    accounts: { customer_id: string; name: string; currency_code: string }[];
    other_accounts: number;
  }> {
    const res = await UriHttpClient.getClient().get('/jane-ads/google/connect/signin/accounts');
    return res.data;
  }

  /** Link the picked account — URI sends the request and accepts it for the owner. */
  static async googleSigninSelect(
    customerId: string
  ): Promise<{ state: string; auto_accepted: boolean; account_name: string; detail: string }> {
    const res = await UriHttpClient.getClient().post('/jane-ads/google/connect/signin/select', {
      customer_id: customerId,
    });
    return res.data;
  }

  /** Admin: URI's own Google Ads accounts and which business uses each. */
  static async adminGoogleUriAccounts(): Promise<{ accounts: GoogleUriAccount[]; free: number }> {
    const res = await UriHttpClient.getClient().get('/jane-ads/admin/google/uri-accounts');
    return res.data as { accounts: GoogleUriAccount[]; free: number };
  }

  /** Admin: add an account created in Google Ads (checked with Google first). */
  static async adminAddGoogleUriAccount(customerId: string): Promise<{ account: GoogleUriAccount }> {
    const res = await UriHttpClient.getClient().post('/jane-ads/admin/google/uri-accounts', {
      customer_id: customerId,
    });
    return res.data as { account: GoogleUriAccount };
  }

  /** Admin: ask Google to create a blank account (works once Google allows it). */
  static async adminCreateGoogleUriAccount(name: string): Promise<{ account: GoogleUriAccount }> {
    const res = await UriHttpClient.getClient().post('/jane-ads/admin/google/uri-accounts/create', { name });
    return res.data as { account: GoogleUriAccount };
  }

  /** How this brand's Google ads run: 'uri' (URI's account, wallet pays all) or
   * 'own' (their account, Google bills them, wallet pays URI's fee). */
  static async googleSetMode(mode: 'uri' | 'own'): Promise<{ mode: string; ready: boolean; detail: string }> {
    const res = await UriHttpClient.getClient().post('/jane-ads/google/mode', { mode });
    return res.data as { mode: string; ready: boolean; detail: string };
  }

  /** Disconnect Google Ads for this brand altogether. */
  static async googleDisconnect(opts: GoogleReleaseOptions = {}): Promise<GoogleReleaseResult> {
    const res = await UriHttpClient.getClient().delete('/jane-ads/google/connection', {
      params: googleReleaseParams(opts),
    });
    return res.data as GoogleReleaseResult;
  }

  /** Marks the brand as wanting Google Ads. No OAuth redirect — Google Ads API calls
   * authenticate as URI's own admin identity, never the brand's own Google login, so
   * there's nothing for the brand to personally authorize. Synchronous: the card can
   * move straight to the account-selection state on success. */
  static async connectGoogleAds(): Promise<{ status: string }> {
    const res = await UriHttpClient.getClient().post('/jane-ads/google/connect');
    return res.data as { status: string };
  }

  /** Path (a): the brand already has a Google Ads account — sends a manager-link
   * invitation from URI's MCC. `detail` carries a specific, actionable message on the
   * known "already linked to another manager" refusal — never a generic error. */
  static async googleLinkExistingAccount(
    customerId: string
  ): Promise<{ manager_link_status: string; detail?: string }> {
    const res = await UriHttpClient.getClient().post('/jane-ads/google/connect/link-existing-account', {
      customer_id: customerId,
    });
    return res.data as { manager_link_status: string; detail?: string };
  }

  /** Path (b): the brand has no Google Ads account — creates one fresh under URI's MCC
   * (auto-linked, no accept step needed). */
  static async googleCreateAccount(accountName: string): Promise<{ customer_id: string }> {
    const res = await UriHttpClient.getClient().post('/jane-ads/google/connect/create-account', {
      account_name: accountName,
    });
    return res.data as { customer_id: string };
  }
}

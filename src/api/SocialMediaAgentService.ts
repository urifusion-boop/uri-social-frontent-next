import { UriHttpClient } from '@/src/configs/http.config';
import { socialMediaAgentRoutes } from '@/src/constants/routes/socialMediaAgentRoutes';
import { UriResponse } from '@/src/models/responses/UriResponse';
import { AxiosProgressEvent, AxiosResponse } from 'axios';

export interface BrandContext {
  brand_name?: string;
  industry?: string;
  business_description?: string;
  tagline?: string;
  brand_voice?: string;
  target_audience?: string;
  key_products_services?: string[];
  brand_colors?: string[];
}

export interface ConnectFacebookPayload {
  platform: string;
  page_access_token: string;
}

export interface GenerateContentPayload {
  seed_content: string;
  platforms: string[];
  seed_type?: string;
  include_images?: boolean;
  image_model?: string;
  brand_context?: BrandContext;
  /** @deprecated use reference_images */
  reference_image?: string;
  reference_images?: string[];
  /** Parallel to reference_images (same length/order). More than one entry in
   * reference_images switches the backend to combining them into one image —
   * this is where each one's optional role label and background-removal
   * override live. */
  reference_image_meta?: Array<{ label?: string; remove_background?: boolean }>;
  /** Carousel only: per-slide index into reference_images (or null for no image). Omit to cycle images across slides (image 1 -> slide 1, image 2 -> slide 2, ...). */
  slide_image_map?: (number | null)[];
  post_type?: 'feed' | 'carousel' | 'story';
  num_slides?: number;
  acknowledged_incomplete_profile?: boolean; // OPTION 1: User acknowledged incomplete profile warning
  override_cta?: string; // One-time CTA for this generation only (not saved to brand playbook)
  /** One-time visual style slug(s) for this generation only (not saved to brand playbook). Carousel: cycles per slide. Single post: uses the first slug. */
  style_override?: string[];
}

export interface UploadUserContentPayload {
  uploaded_media: string[]; // Base64 data URLs
  context_text?: string;
  platforms: string[];
  post_type?: 'feed' | 'carousel' | 'story';
  add_logo?: boolean;
  add_cta?: boolean;
  custom_cta?: string;
  logo_position_override?: string;
  // Carousel only: slide count (2-10) and which uploaded image (index) each slide shows.
  num_slides?: number;
  slide_image_map?: number[];
}

export interface StoryboardScene {
  scene_number: number;
  duration_seconds: number;
  shot_type: string;
  motion: string;
  video_prompt: string;
  reference_image_index: number;
  text_overlay: string | null;
  frame_image_url?: string;
  // How this scene follows directly from the previous one — the model is
  // instructed to write the whole storyboard as one connected narrative,
  // not independent moments.
  continuity_note?: string | null;
  // Populated only for talking-head/testimonial content: the exact words
  // spoken on camera this scene, one continuous script split across scenes.
  // Consumed by the "Talking / Dialogue" outcome's avatar model.
  dialogue?: string | null;
}

export interface Storyboard {
  total_duration_seconds: number;
  target_platform: string;
  aspect_ratio: string;
  scenes: StoryboardScene[];
  // Only present from the "describe it" flow (generateCreativeStoryboard) —
  // the overall concept the scenes exist to serve, written before the scenes.
  creative_direction?: string;
  // Only present from the "describe it" flow when no style was forced — the
  // model's own pick from VIDEO_STYLES, echoed back so the choice is visible
  // rather than a silent internal decision.
  video_style?: string;
  // Only present from the "describe it" flow — the video type the script writer judged to fit the creative
  // direction best (the cheapest that does), and why, in a sentence for the customer. Only a suggestion:
  // the customer can pick another type before generating.
  suggested_outcome?: string;
  outcome_reason?: string;
}

export interface StoryboardPayload {
  brand_images: string[];
  optional_text?: string;
  target_platform: string;
  target_duration_seconds: number;
  video_style?: string;
}

export interface CreativeStoryboardPayload {
  brief: string;
  reference_images?: string[];
  target_platform: string;
  target_duration_seconds: number;
  video_style?: string;
  // Set when regenerating from a hand-edited creative_direction — the model
  // uses this text verbatim instead of writing its own from the brief.
  creative_direction_override?: string;
}

export interface VideoClip {
  scene_number: number;
  shot_type: string;
  duration_seconds: number;
  motion: string;
  text_overlay: string | null;
  video_prompt: string;
  video_url: string | null;
  // Estimated cost in USD for this clip — duration actually sent to the model
  // × fal.ai's own published per-second rate, not a real-time billed figure
  // (fal.ai's response carries no live cost field). null until the clip
  // finishes (or if generation failed — see `error`).
  cost_usd: number | null;
  // Engineering-brief routing (§2/§4): the outcome resolves to a primary
  // model server-side, with its own paired fallback used automatically if
  // the primary fails — routed_model is whichever one actually ran this
  // clip, which can differ from the outcome's usual primary.
  outcome?: string;
  routed_model?: string | null;
  fallback_used?: boolean;
  // Set only when fallback_used is true: why the primary model failed, even
  // though the fallback itself succeeded — e.g. talking_dialogue's fallback
  // (Veo) has no scripted-speech guarantee, so a "Done" clip routed there can
  // still be materially different from what was asked for.
  warning?: string | null;
  // True while fal.ai is still rendering this clip after the usual wait: it will arrive on its own, the customer
  // is notified, and `late` is set once it has.
  pending?: boolean;
  late?: boolean;
  latency_seconds?: number;
  error?: string;
  /** Set when the scene wasn't made because video generation is down on our side (not because of the scene). */
  error_code?: string;
}

/** `error_code` on a video job / clip when video generation is temporarily unavailable on our side. */
export const VIDEO_SERVICE_UNAVAILABLE = 'video_service_unavailable';

/** What was charged for a generated video, and what came back. Present only when the job was really charged. */
export interface VideoJobBilling {
  mode?: string;
  status?: string; // charged | settled | refund_failed ...
  credits_charged: number;
  credits_refunded: number;
}

/** The server's price for rendering a storyboard. `billing: 'off'` means video is not charged and nothing is shown. */
export interface VideoQuote {
  billing: 'off' | 'shadow' | 'on';
  video_type?: string;
  scenes?: number;
  seconds?: number;
  credits_required?: number;
  balance?: number | null; // null = an account with no wallet, which is unmetered
  balance_after?: number | null;
  sufficient?: boolean;
  is_trial?: boolean;
}

export interface VideoQuotePayload {
  storyboard: { scenes: { scene_number: number; duration_seconds: number }[] };
  outcome: string;
  avatar_voice?: string;
}

/** A video job's background merge, as GET /merge-video-job/{id} reports it. */
export interface VideoMergeState {
  status: 'none' | 'running' | 'done' | 'failed';
  merged_video_url: string | null;
  error: string | null;
  use_logo: boolean;
}

const MERGE_POLL_MS = 3000;
// Longer than any real merge; the server reports a merge cut off by a restart as failed after 15 minutes.
const MERGE_WAIT_MS = 16 * 60 * 1000;
const MERGE_MISSED_POLLS = 5;

/** The HTTP status and server message of a failed request, as the shared client hands it over. */
function errorStatus(error: unknown): { status?: number; detail?: unknown } {
  const e = error as {
    status?: number;
    data?: { detail?: unknown };
    response?: { status?: number; data?: { detail?: unknown } };
  };
  return { status: e?.status ?? e?.response?.status, detail: e?.data?.detail ?? e?.response?.data?.detail };
}

export interface VideoJob {
  job_id: string;
  status: 'queued' | 'generating' | 'complete' | 'failed';
  outcome: string;
  model: string; // the outcome's primary model at job-creation time — see each clip's own routed_model for what actually ran
  total_scenes: number;
  current_scene: number;
  clips: VideoClip[];
  error: string | null;
  /** VIDEO_SERVICE_UNAVAILABLE when `error` is a plain "try again later" message, not a failure of the video itself. */
  error_code?: string | null;
  billing?: VideoJobBilling | null;
  // Live fal.ai queue status for whichever scene is generating right now —
  // only present while a fal.ai call is actually in flight (unset on
  // completion/timeout). Lets the UI show real progress (queued/position,
  // processing, elapsed time) instead of a static spinner for however long
  // the model actually takes — the talking-avatar model routinely runs
  // 3-12+ minutes.
  current_scene_status?: {
    scene_number: number;
    model_label: string;
    state: 'Queued' | 'InProgress';
    position: number | null;
    elapsed_seconds: number;
  };
}

export interface VideoFromStoryboardPayload {
  storyboard: Storyboard;
  brand_images: string[];
  outcome?: string;
  // Only used when outcome routes to the talking-avatar model (currently
  // "talking_dialogue") — one of AVATAR_VOICES in VideoStoryboardGenerator.tsx.
  avatar_voice?: string;
}

/** A music track from Instagram's licensed catalogue (Instagram Audio API) — Reels only. */
export interface InstagramAudioTrack {
  audio_id: string;
  title: string;
  artist: string;
  duration_seconds: number;
  cover_url?: string | null;
  /** A temporary link (about 1.5 days) to an audio file for the track; many tracks have none. */
  preview_url?: string | null;
  /** The track's page on instagram.com. A web page, not audio: it can be opened but not played in place. */
  instagram_url?: string | null;
}

/** The track saved on a Reel draft, with its mix: both volumes are 1-100 (Instagram's own range). */
export interface InstagramAudioChoice {
  audio_id: string;
  title: string;
  artist: string;
  /** The music. */
  audio_volume: number;
  /** The Reel's own sound. */
  video_volume: number;
}

export interface VideoDraft {
  id: string;
  user_id: string;
  media_type: 'video';
  video_url: string;
  content: string;
  platforms: string[];
  status: string;
  created_at: string;
  instagram_audio?: InstagramAudioChoice | null;
}

export interface VideoEditJob {
  job_id: string;
  status: 'processing' | 'complete' | 'failed';
  progress?: number;
  edited_video_url?: string;
  draft?: ContentDraft;
  edits_applied?: string[];
  error?: string;
}

export interface VideoPolishClip {
  clip_url: string;
  captioned_clip_url?: string;
  duration: number;
  caption_text: string; // Reap social media caption
  transcript?: string; // actual spoken words from transcription
  title?: string;
  topic?: string;
  hook?: string;
  virality_score?: number;
  start_time?: number;
  end_time?: number;
}

export interface VideoPolishJob {
  job_id: string;
  user_id: string;
  style_preset: string;
  language_setting: string;
  status: 'ingesting' | 'processing' | 'ready' | 'failed';
  status_message: string;
  progress: number;
  source_video_url: string;
  source_duration_seconds: number;
  source_quality_flags: { dark?: boolean; noisy?: boolean; short?: boolean };
  output_clips: VideoPolishClip[];
  credits_charged: number;
  user_action: 'pending' | 'approved' | 'restyled' | 'skipped';
  created_at: string;
  completed_at?: string;
}

export interface VideoPolishStyle {
  name: string;
  display_name: string;
  description: string;
  best_for: string;
  energy_level: number;
  good_for_intents: string[];
}

export interface MultiClipClip {
  clip_id: string;
  filename: string;
  cloudinary_url: string;
  order_index: number;
  duration_seconds: number;
  clip_type: 'speech' | 'silent' | 'still';
  has_face: boolean;
  quality_flags: string[];
  recommended_drop: boolean;
  drop_reason: string | null;
  transcript: string;
  dropped?: boolean;
  // Audio leveling
  volume_boost?: number;
  // Subject-aware crop
  subject_position?: 'left' | 'center' | 'right';
  // Product Story fields
  vision_description?: string;
  shot_type?: string;
  vision_role?: string;
}

export interface MultiClipJob {
  job_id: string;
  user_id: string;
  story_type: 'founder' | 'product';
  status: 'analyzing' | 'awaiting_script' | 'awaiting_order' | 'stitching' | 'ready' | 'failed';
  status_message: string;
  progress: number;
  clips: MultiClipClip[];
  suggested_order: string[];
  target_duration_seconds: number;
  orientation: '9:16' | '1:1' | '16:9';
  enable_music: boolean;
  music_mood: string;
  output_url: string | null;
  created_at: string;
  completed_at: string | null;
  // Product Story script fields
  story_description?: string;
  script_draft?: string;
  script_lines_draft?: string[];
  script?: string;
  script_lines?: string[];
  // Phase 3: mismatch detection
  mismatch_info?: { type: string; message: string } | null;
  // Phase 4: length budget
  length_budget_info?: {
    total_footage_seconds: number;
    target_seconds: number;
    ratio: number;
    recommendation: 'ok' | 'trim_light' | 'trim_heavy' | 'short';
    message: string;
  } | null;
}

export interface VideoPublishJob {
  job_id: string;
  draft_id: string;
  platform: string;
  status: 'queued' | 'uploading' | 'processing' | 'published' | 'failed';
  platform_post_id: string | null;
  post_url: string | null;
  error: string | null;
  // Set when the failure or wait is a rate limit. All optional: older jobs don't carry them.
  // 'rate_limited' = temporary, will resume; 'daily_cap' / 'app_cap' = retrying won't help.
  error_code?: 'rate_limited' | 'daily_cap' | 'app_cap' | 'interrupted' | string | null;
  retryable?: boolean | null;
  // A queued job waiting its turn (busy account or rate limit): it starts at/after this time.
  next_attempt_at?: string | null;
  resume_at?: string | null;
  wait_reason?: 'rate_limited' | 'account_busy' | string | null;
  updated_at?: string | null;
}

// What the TikTok Post screen shows and enforces. Fetched fresh each time that
// screen opens (TikTok Content Sharing Guidelines).
export interface TikTokCreatorInfo {
  // How the account is connected (TikTok login).
  connection_type?: 'direct';
  creator_nickname: string;
  creator_username: string;
  creator_avatar_url: string;
  privacy_level_options: string[];
  comment_disabled: boolean;
  duet_disabled: boolean;
  stitch_disabled: boolean;
  max_video_post_duration_sec: number | null;
}

// The user's own choices on the Post to TikTok screen — nothing is defaulted for them.
export interface TikTokPostSettings {
  title: string;
  privacy_level: string;
  allow_comment: boolean;
  allow_duet: boolean;
  allow_stitch: boolean;
  brand_organic: boolean; // "Your brand" → labelled Promotional content
  brand_content: boolean; // "Branded content" → labelled Paid partnership
  description?: string; // photo posts only — the caption under the photo(s)
}

export interface RefinePayload {
  draft_id: string;
  refinements: {
    content?: string;
    hashtags?: string[];
  };
}

export interface ApprovePayload {
  draft_ids: string[];
  schedule_option: 'immediate' | 'schedule' | 'save_draft';
  scheduled_datetime?: string;
  // Required to schedule a TikTok image / carousel post: the Post to TikTok screen's choices.
  tiktok?: TikTokPostSettings;
}

export interface ApprovePublishResult {
  success: boolean;
  error?: string;
  post_id?: string;
  // 'confirming': the network accepted it; whether it's live is confirmed shortly after.
  status?: string;
  // Held back by the platform's rate limit or a post already going out for this account.
  // Not a failure: the scheduler posts it at resume_at.
  queued?: boolean;
  publish_status?: string;
  resume_at?: string | null;
  message?: string;
}

export interface ApprovedDraft {
  draft_id: string;
  platform: string;
  status: string;
  scheduled_date?: string | null;
  publish_result?: ApprovePublishResult;
}

export interface ApproveError {
  draft_id: string;
  error: string;
}

// Distinct from ApproveError: the draft IS genuinely scheduled (status
// stays "scheduled", the backend cron will still retry at send time) but
// the initial dispatch attempt hit an issue worth flagging now — e.g. the
// platform connection may actually be expired even though Connected
// Accounts still shows it as active. Unlike an error, this should NOT
// block the normal "Scheduled!" success handling.
export interface ApproveWarning {
  draft_id: string;
  warning: string;
}

export interface ApproveResult {
  approved_drafts: ApprovedDraft[];
  errors: ApproveError[];
  warnings?: ApproveWarning[];
  schedule_option: string;
  scheduled_datetime: string | null;
  approved_at: string;
}

export interface DenyPayload {
  draft_ids: string[];
  denial_reason: string;
  request_regeneration?: boolean;
}

export interface SocialConnection {
  platform: string;
  page_name?: string;
  account_name?: string;
  username?: string;
  fan_count?: number;
  status?: 'active' | 'expired';
  page_id?: string;
  id?: string;
  ig_user_id?: string;
  connected_via?: string;
  needs_reconnect?: boolean;
  reconnect_reason?: string;
}

export interface LogoPlacement {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CarouselSlide {
  headline: string;
  body: string;
  image_url?: string;
  image_specs?: { width: number; height: number };
  // Set while this slide's image is still generating in the background
  // (confirmed via the real generate-content response: slides come back
  // with image_url: null and this false, then fill in moments later) and
  // flipped true if that generation ultimately fails.
  image_failed?: boolean;
  image_retry_count?: number;
  // Set once this slide's image has been edited via the Edit Image panel —
  // mirrors the top-level image_version/content_edit_count a regular
  // single-image draft carries, but scoped to this one slide.
  image_version?: number;
  content_edit_count?: number;
  // Logo-free background + exactly where the logo landed on it, saved at
  // generation time — present only for content generated after manual
  // logo reposition shipped. Both absent means this slide can't be
  // repositioned this way (nothing to re-paste the logo onto).
  background_image_url?: string;
  logo_placement?: LogoPlacement;
}

export interface ExpandPromptPayload {
  idea: string;
  platforms: string[];
  post_type: string;
  num_slides?: number;
  include_images: boolean;
  style_override?: string[];
  override_cta?: string;
  // one entry per uploaded photo that will be used ("" when unlabelled)
  reference_image_labels?: string[];
}

export interface ExpandedPrompt {
  expanded_prompt: string;
  used: string[];
}

export interface ExpandVideoPromptPayload {
  idea: string;
  platform?: string;
  duration_seconds?: number;
}

export interface ContentDraft {
  id?: string;
  draft_id?: string;
  platform: string;
  content: string;
  hashtags?: string[];
  status?:
    | 'draft'
    | 'pending_approval'
    | 'approved'
    | 'published'
    | 'denied'
    | 'scheduled'
    // What "scheduled" is called outside APP_ENV=production, so the
    // production cron (which only queries status="scheduled") can never
    // claim and double-publish a staging draft — staging has its own cron
    // querying this status instead. Same real "scheduled" state everywhere
    // else in the UI; see approval_workflow_service.py's schedule branch.
    | 'staging_scheduled'
    | 'ready_to_publish'
    | 'replaced'
    | 'publish_failed'
    | 'refined'
    // Sent to the network, waiting for it to confirm the post is live.
    | 'confirming';
  // Still confirming more than 30 minutes after it was sent.
  publish_slow?: boolean;
  publish_submitted_at?: string;
  approval_status?: 'pending' | 'approved' | 'denied';
  image_url?: string;
  image_version?: number;
  has_image?: boolean;
  image_failed?: boolean;
  image_retry_count?: number; // PRD 4.2: Track image retry count for credit deduction
  video_url?: string;
  created_at?: string;
  // The field a draft actually carries once scheduled (approval_workflow_service.py
  // writes scheduled_date, a real datetime with time-of-day — scheduled_datetime below
  // is only ever a request field sent when scheduling, never present on a GET response).
  scheduled_date?: string | null;
  scheduled_datetime?: string;
  auto_generated?: boolean;
  post_type?: 'feed' | 'carousel' | 'story' | 'reel';
  slides?: CarouselSlide[];
  image_specs?: { width: number; height: number };
  error_message?: string;
  // Held back by the platform's rate limit or a post already going out for this account. Still
  // scheduled, not failed: the backend posts it once resume_at passes.
  publish_wait?: {
    reason?: 'rate_limited' | 'account_busy' | string;
    code?: string | null;
    resume_at?: string | null;
    message?: string;
  } | null;
  // Set when the last publish failed on a daily / app-wide cap (retrying cannot help).
  publish_error_kind?: 'daily_cap' | 'app_cap' | string | null;
  content_source?: 'ai_generated' | 'user_uploaded'; // NEW: Distinguish AI vs user content
  uploaded_media_urls?: string[]; // NEW: User-uploaded media URLs (images/videos)
  // TikTok single-image/carousel only (Music PRD MUS-PRD-01 §2.2/§8) — TikTok's
  // Content Posting API has no track-selection field for photo posts, just this
  // boolean, which triggers TikTok's own automatic background-music pick.
  // Ignored for video/reel drafts (both by TikTok and by our own publish code).
  tiktok_auto_add_music?: boolean;
  // Instagram Reel drafts only: the licensed music track picked for the Reel (Instagram's API has no audio
  // option for images, carousels or Stories). Posted with the Reel, whether now or scheduled.
  instagram_audio?: InstagramAudioChoice | null;
  // Logo-free background + exactly where the logo landed on it, saved at
  // generation time — present only for content generated after manual
  // logo reposition shipped. Both absent means this draft can't be
  // repositioned this way (nothing to re-paste the logo onto).
  background_image_url?: string;
  logo_placement?: LogoPlacement;
}

// The real shape of generateContent()'s success responseData — confirmed
// against a live /social-media/generate-content response. The drafts live
// under `drafts`, not as the top-level array (nothing read this field until
// the Create Content wizard's Review & Schedule step did, so this was never
// exercised/caught before).
export interface GenerateContentResponseData {
  request_id?: string;
  seed_content?: string;
  seed_type?: string;
  requested_platforms?: string[];
  successful_platforms?: string[];
  drafts: ContentDraft[];
}

export interface ContentCalendarResponse {
  drafts: ContentDraft[];
}

export interface ScheduledContentResponse {
  scheduled_drafts: ContentDraft[];
}

export interface ConnectInsightsPayload {
  influencer_id: string;
  platform: string;
  social_user_id?: string;
  insights: Record<string, unknown>;
}

export interface AnalyticsContext {
  connected: boolean;
  connected_platforms: string[];
  accounts_analysed: number;
  industries_detected: string[];
  last_synced_at?: string;
}

export interface AutoGenerateSettings {
  enabled: boolean;
  platforms: string[];
  frequency: 'daily' | 'weekly';
  include_images: boolean;
  brand_context?: BrandContext;
  last_run_at?: string;
  last_run_draft_count?: number;
  next_run_at?: string;
  analytics_context?: AnalyticsContext;
}

export class SocialMediaAgentService {
  static async connectFacebookToken(payload: ConnectFacebookPayload): Promise<UriResponse<SocialConnection>> {
    const response: Awaited<AxiosResponse<UriResponse<SocialConnection>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.connectFacebookToken,
      payload
    );
    return response.data;
  }

  static async getConnections(): Promise<
    UriResponse<{
      connections: Record<string, SocialConnection[]>;
      connected_platforms: string[];
      total_connections: number;
    }>
  > {
    const response = await UriHttpClient.getClient().get(socialMediaAgentRoutes.getConnections);
    return response.data;
  }

  /** A presigned, short-lived URL for `url` that makes the browser save the
   *  download as `filename` — the S3-native replacement for Cloudinary's
   *  fl_attachment delivery-URL flag. Falls back to the original url if the
   *  backend can't sign it (e.g. it isn't one of our own S3 objects). */
  static async getDownloadUrl(url: string, filename: string): Promise<string> {
    try {
      const response = await UriHttpClient.getClient().get(socialMediaAgentRoutes.downloadUrl, {
        params: { url, filename },
      });
      return (response.data as UriResponse<{ url: string }>)?.responseData?.url || url;
    } catch {
      return url;
    }
  }

  static async disconnectPlatform(platform: string): Promise<UriResponse<string>> {
    const response: Awaited<AxiosResponse<UriResponse<string>>> = await UriHttpClient.getClient().delete(
      `${socialMediaAgentRoutes.disconnectPlatform}/${platform}`
    );
    return response.data;
  }

  // Disconnects every connected account for one platform in a single call —
  // the "Disconnect All" action when more than one page/account is connected.
  static async disconnectAllForPlatform(platform: string): Promise<UriResponse<string>> {
    const response: Awaited<AxiosResponse<UriResponse<string>>> = await UriHttpClient.getClient().delete(
      `${socialMediaAgentRoutes.disconnectAllForPlatform}/${platform}`
    );
    return response.data;
  }

  static async getInstagramDirectPending(token: string): Promise<
    UriResponse<{
      token: string;
      candidates: Array<{
        ig_user_id: string;
        page_name?: string;
        username?: string;
        profile_picture_url?: string;
      }>;
    }>
  > {
    const response = await UriHttpClient.getClient().get(`${socialMediaAgentRoutes.instagramDirectPending}/${token}`);
    return response.data;
  }

  /** Facebook Pages awaiting the owner's pick after a Meta login that manages several Pages. */
  static async getFacebookDirectPending(
    token: string
  ): Promise<
    UriResponse<{ token: string; pages: Array<{ page_id: string; page_name?: string; profile_picture_url?: string }> }>
  > {
    const response = await UriHttpClient.getClient().get(`/social-media/connect/facebook-direct/pending/${token}`);
    return response.data;
  }

  /** Connect the Facebook Page(s) the owner picked. */
  static async finalizeFacebookDirectPending(
    token: string,
    pageIds: string[]
  ): Promise<UriResponse<{ connected: Array<{ page_id: string; page_name?: string }>; total: number }>> {
    const response = await UriHttpClient.getClient().post('/social-media/connect/facebook-direct/finalize-pending', {
      token,
      page_ids: pageIds,
    });
    return response.data;
  }

  static async finalizeInstagramDirectPending(
    token: string,
    igUserIds: string[]
  ): Promise<UriResponse<{ connected: Array<{ ig_user_id: string; username?: string }>; total: number }>> {
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.instagramDirectFinalizePending, {
      token,
      ig_user_ids: igUserIds,
    });
    return response.data;
  }

  static async disconnectInstagramDirect(igUserId: string): Promise<UriResponse<string>> {
    const response: Awaited<AxiosResponse<UriResponse<string>>> = await UriHttpClient.getClient().delete(
      `/social-media/connections/instagram-direct/${igUserId}`
    );
    return response.data;
  }

  static async disconnectFacebookDirect(): Promise<UriResponse<string>> {
    const response: Awaited<AxiosResponse<UriResponse<string>>> = await UriHttpClient.getClient().delete(
      `/social-media/connections/facebook-direct`
    );
    return response.data;
  }

  static async disconnectTikTokDirect(): Promise<UriResponse<string>> {
    const response: Awaited<AxiosResponse<UriResponse<string>>> = await UriHttpClient.getClient().delete(
      `/social-media/connections/tiktok-direct`
    );
    return response.data;
  }

  // Turn a short idea into a fuller, brand-guided brief for the owner to review before generating.
  static async expandPrompt(payload: ExpandPromptPayload): Promise<UriResponse<ExpandedPrompt>> {
    const response: Awaited<AxiosResponse<UriResponse<ExpandedPrompt>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.expandPrompt,
      payload,
      { timeout: 60000 }
    );
    return response.data;
  }

  // Same job as expandPrompt above, for the "Describe it" video flow's own brief box.
  static async expandVideoPrompt(payload: ExpandVideoPromptPayload): Promise<UriResponse<ExpandedPrompt>> {
    const response: Awaited<AxiosResponse<UriResponse<ExpandedPrompt>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.expandVideoPrompt,
      payload,
      { timeout: 60000 }
    );
    return response.data;
  }

  static async generateContent(payload: GenerateContentPayload): Promise<UriResponse<GenerateContentResponseData>> {
    const response: Awaited<AxiosResponse<UriResponse<GenerateContentResponseData>>> =
      await UriHttpClient.getClient().post(socialMediaAgentRoutes.generateContent, payload, { timeout: 300000 });
    return response.data;
  }

  // Returns the same shape as generateContent (responseData.drafts), not a
  // bare array — the old type annotation here was never exercised because
  // UploadContentForm only checked response.status and never read the body.
  static async uploadUserContent(payload: UploadUserContentPayload): Promise<UriResponse<GenerateContentResponseData>> {
    const response: Awaited<AxiosResponse<UriResponse<GenerateContentResponseData>>> =
      await UriHttpClient.getClient().post(socialMediaAgentRoutes.uploadUserContent, payload, { timeout: 300000 });
    return response.data;
  }

  static async refineContent(payload: RefinePayload): Promise<UriResponse<ContentDraft>> {
    const response: Awaited<AxiosResponse<UriResponse<ContentDraft>>> = await UriHttpClient.getClient().put(
      socialMediaAgentRoutes.refineContent,
      payload
    );
    return response.data;
  }

  static async approveContent(payload: ApprovePayload): Promise<UriResponse<ApproveResult>> {
    const response: Awaited<AxiosResponse<UriResponse<ApproveResult>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.approveContent,
      payload
    );
    return response.data;
  }

  /** Makes the image for a post that was created without one. Free. */
  static async generateFirstImage(draftId: string): Promise<UriResponse<{ draft_id: string; status: string }>> {
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.deleteDraft}/${draftId}/generate-image`,
      {}
    );
    return response.data;
  }

  static async getDraft(draftId: string): Promise<UriResponse<ContentDraft>> {
    const response = await UriHttpClient.getClient().get(`${socialMediaAgentRoutes.deleteDraft}/${draftId}`);
    return response.data;
  }

  static async regenerateImage(
    draftId: string,
    feedback: string,
    confirmed?: boolean
  ): Promise<UriResponse<{ draft_id: string; status: string; requires_confirmation?: boolean; confirmed?: boolean }>> {
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.deleteDraft}/${draftId}/regenerate-image`,
      { feedback, confirmed: confirmed || false },
      { timeout: 15000 }
    );
    return response.data;
  }

  static async deleteDraft(draftId: string): Promise<UriResponse<string>> {
    const response = await UriHttpClient.getClient().delete(`${socialMediaAgentRoutes.deleteDraft}/${draftId}`);
    return response.data;
  }

  static async editDraftImage(
    draftId: string,
    feedback: string,
    forceCategory?: 'text_edit' | 'style_edit' | 'content_edit' | 'full_redesign',
    // 0-based slide to edit, for a carousel draft. Omitted for a regular
    // single-image draft.
    slideIndex?: number,
    // The user already saw the credit/redesign warning for this edit and
    // pressed Proceed — the backend runs it instead of warning again.
    confirmed?: boolean
  ): Promise<
    UriResponse<{
      image_url: string;
      version: number;
      edit_category: string;
      slide_index?: number | null;
      message: string;
      credit_charged: boolean;
      credits_consumed?: number;
      logo_placement?: Record<string, unknown> | null;
      // Set instead of a new picture when the edit needs the user's OK first
      // (it costs a credit) or can't run (no credits left).
      warning?: 'credit_warning' | 'confirm_redesign' | 'content_edit_warning' | 'suggest_edit_first';
      needs_confirmation?: boolean;
      credits_required?: number;
    }>
  > {
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.deleteDraft}/${draftId}/edit-image`,
      {
        feedback,
        force_category: forceCategory,
        slide_index: slideIndex,
        confirmed: confirmed || undefined,
      }
    );
    return response.data;
  }

  // Deterministic, no-AI logo move/resize — pastes the real logo fresh onto
  // the draft's saved logo-free background at the exact box given, so
  // nothing else in the image can change. Only works for a draft that has
  // a saved background_image_url/logo_placement (content generated after
  // this shipped) — see LogoPlacement on ContentDraft/CarouselSlide.
  static async repositionDraftLogo(
    draftId: string,
    placement: LogoPlacement,
    slideIndex?: number
  ): Promise<UriResponse<{ image_url: string; logo_placement: LogoPlacement }>> {
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.deleteDraft}/${draftId}/logo/reposition`,
      { ...placement, slide_index: slideIndex }
    );
    return response.data;
  }

  static async undoDraftImage(
    draftId: string,
    slideIndex?: number
  ): Promise<UriResponse<{ image_url: string; version: number; slide_index?: number | null; message: string }>> {
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.deleteDraft}/${draftId}/undo-image`,
      { slide_index: slideIndex }
    );
    return response.data;
  }

  // TikTok single-image/carousel only — see ContentDraft.tiktok_auto_add_music.
  static async setTiktokAutoAddMusic(
    draftId: string,
    enabled: boolean
  ): Promise<UriResponse<{ tiktok_auto_add_music: boolean }>> {
    const response = await UriHttpClient.getClient().patch(
      `${socialMediaAgentRoutes.deleteDraft}/${draftId}/tiktok-auto-add-music`,
      { enabled }
    );
    return response.data;
  }

  /** Music for Instagram Reels only (Instagram's API has no audio option for images, carousels or Stories). */
  static async searchInstagramAudio(query?: string): Promise<UriResponse<{ tracks: InstagramAudioTrack[] }>> {
    const response = await UriHttpClient.getClient().get(socialMediaAgentRoutes.instagramAudioSearch, {
      params: query?.trim() ? { q: query.trim() } : {},
    });
    return response.data;
  }

  /** Save (or, with null, remove) the music track on a Reel draft; it is posted with the Reel. */
  static async setInstagramAudio(
    draftId: string,
    audio: InstagramAudioChoice | null
  ): Promise<UriResponse<{ instagram_audio: InstagramAudioChoice | null }>> {
    const response = await UriHttpClient.getClient().patch(
      `${socialMediaAgentRoutes.deleteDraft}/${draftId}/instagram-audio`,
      { audio }
    );
    return response.data;
  }

  static async syncImageAcrossDrafts(
    sourceDraftId: string,
    targetDraftIds: string[]
  ): Promise<UriResponse<{ updated_count: number; source_draft_id: string }>> {
    const response = await UriHttpClient.getClient().post('/social-media/image-sync', {
      source_draft_id: sourceDraftId,
      target_draft_ids: targetDraftIds,
    });
    return response.data;
  }

  static async denyContent(payload: DenyPayload): Promise<UriResponse<string>> {
    const response: Awaited<AxiosResponse<UriResponse<string>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.denyContent,
      payload
    );
    return response.data;
  }

  static async getContentCalendar(params?: Record<string, string>): Promise<UriResponse<ContentCalendarResponse>> {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    const response: Awaited<AxiosResponse<UriResponse<ContentCalendarResponse>>> = await UriHttpClient.getClient().get(
      `${socialMediaAgentRoutes.contentCalendar}${query}`
    );
    return response.data;
  }

  static async unscheduleDraft(draftId: string): Promise<UriResponse<{ draft_id: string; status: string }>> {
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.deleteDraft}/${draftId}/unschedule`
    );
    return response.data;
  }

  static async restoreDraft(draftId: string): Promise<UriResponse<{ draft_id: string; status: string }>> {
    const response = await UriHttpClient.getClient().post(`${socialMediaAgentRoutes.deleteDraft}/${draftId}/restore`);
    return response.data;
  }

  static async getScheduled(): Promise<UriResponse<ScheduledContentResponse>> {
    const response: Awaited<AxiosResponse<UriResponse<ScheduledContentResponse>>> = await UriHttpClient.getClient().get(
      socialMediaAgentRoutes.scheduledContent
    );
    return response.data;
  }

  static async getAutoGenerateSettings(): Promise<UriResponse<AutoGenerateSettings>> {
    const response: Awaited<AxiosResponse<UriResponse<AutoGenerateSettings>>> = await UriHttpClient.getClient().get(
      socialMediaAgentRoutes.autoGenerateSettings
    );
    return response.data;
  }

  static async updateAutoGenerateSettings(
    payload: Omit<AutoGenerateSettings, 'last_run_at' | 'last_run_draft_count' | 'next_run_at'>
  ): Promise<UriResponse<AutoGenerateSettings>> {
    const response: Awaited<AxiosResponse<UriResponse<AutoGenerateSettings>>> = await UriHttpClient.getClient().put(
      socialMediaAgentRoutes.autoGenerateSettings,
      payload
    );
    return response.data;
  }

  static async connectInsights(
    payload: ConnectInsightsPayload
  ): Promise<UriResponse<{ saved: boolean; platform: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ saved: boolean; platform: string }>>> =
      await UriHttpClient.getClient().post(socialMediaAgentRoutes.autoGenerateConnectInsights, payload);
    return response.data;
  }

  static async triggerAutoGenerate(): Promise<UriResponse<{ message: string; user_id: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ message: string; user_id: string }>>> =
      await UriHttpClient.getClient().post(socialMediaAgentRoutes.autoGenerateTrigger);
    return response.data;
  }

  static async getPerformance(days = 30): Promise<UriResponse<PerformanceData>> {
    const response: Awaited<AxiosResponse<UriResponse<PerformanceData>>> = await UriHttpClient.getClient().get(
      `/social-media/performance?days=${days}`
    );
    return response.data;
  }

  static async getAccountMetrics(days = 30): Promise<UriResponse<AccountMetricsData>> {
    const response: Awaited<AxiosResponse<UriResponse<AccountMetricsData>>> = await UriHttpClient.getClient().get(
      `/social-media/account-metrics?days=${days}`
    );
    return response.data;
  }

  static async getCalendarPerformance(): Promise<UriResponse<CalendarPerformanceData>> {
    const response: Awaited<AxiosResponse<UriResponse<CalendarPerformanceData>>> = await UriHttpClient.getClient().get(
      '/social-media/content-calendar/performance'
    );
    return response.data;
  }

  static async getCalendarTrends(): Promise<UriResponse<TrendsData>> {
    const response: Awaited<AxiosResponse<UriResponse<TrendsData>>> = await UriHttpClient.getClient().get(
      '/social-media/content-calendar/trends'
    );
    return response.data;
  }

  // ── Content Calendar V2 ──────────────────────────────────────────────────

  static async getCalendarPlanV2(): Promise<UriResponse<ContentCalendarV2Plan>> {
    const response: Awaited<AxiosResponse<UriResponse<ContentCalendarV2Plan>>> = await UriHttpClient.getClient().get(
      socialMediaAgentRoutes.calendarV2Plan
    );
    return response.data;
  }

  static async generateCalendarPlanV2(platforms: string[], force = false): Promise<UriResponse<ContentCalendarV2Plan>> {
    const response: Awaited<AxiosResponse<UriResponse<ContentCalendarV2Plan>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.calendarV2PlanGenerate,
      { platforms, force_regenerate: force },
      { timeout: 300000 } // 30-day generation runs 5 chunked LLM calls — needs real headroom
    );
    return response.data;
  }

  static async regenerateCalendarItemV2(
    planId: string,
    itemIndex: number,
    reason = '',
    scope: 'full' | 'hook' | 'copy' | 'creative' | 'format' = 'full',
    newFormat?: string
  ): Promise<UriResponse<ContentCalendarV2Plan>> {
    const response: Awaited<AxiosResponse<UriResponse<ContentCalendarV2Plan>>> = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.calendarV2ItemBase}/${planId}/item/${itemIndex}/regenerate`,
      { reason, scope, new_format: newFormat },
      { timeout: 60000 }
    );
    return response.data;
  }

  static async getCalendarItemVersionsV2(
    planId: string,
    itemIndex: number
  ): Promise<UriResponse<{ versions: CalendarV2VersionEntry[] }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ versions: CalendarV2VersionEntry[] }>>> =
      await UriHttpClient.getClient().get(
        `${socialMediaAgentRoutes.calendarV2ItemBase}/${planId}/item/${itemIndex}/versions`
      );
    return response.data;
  }

  static async approveCalendarItemV2(planId: string, itemIndex: number): Promise<UriResponse<ContentCalendarV2Plan>> {
    const response: Awaited<AxiosResponse<UriResponse<ContentCalendarV2Plan>>> = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.calendarV2ItemBase}/${planId}/item/${itemIndex}/approve`
    );
    return response.data;
  }

  static async createDraftFromCalendarItemV2(
    planId: string,
    itemIndex: number,
    platforms: string[],
    includeImages = false,
    numSlides?: number
  ): Promise<UriResponse<{ drafts: ContentDraft[] }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ drafts: ContentDraft[] }>>> =
      await UriHttpClient.getClient().post(
        `${socialMediaAgentRoutes.calendarV2ItemBase}/${planId}/item/${itemIndex}/create-draft`,
        { platforms, include_images: includeImages, ...(numSlides ? { num_slides: numSlides } : {}) },
        { timeout: 300000 }
      );
    return response.data;
  }

  static async syncCalendarPerformanceV2(planId: string): Promise<UriResponse<{ synced_items: number }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ synced_items: number }>>> =
      await UriHttpClient.getClient().post(`${socialMediaAgentRoutes.calendarV2ItemBase}/${planId}/sync-performance`);
    return response.data;
  }

  // Job-based (was a plain blocking call) — returns a job_id immediately,
  // poll with getStoryboardJob below.
  static async generateStoryboard(
    payload: StoryboardPayload
  ): Promise<UriResponse<{ job_id: string; status: string }>> {
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.generateStoryboard, payload);
    return response.data;
  }

  static async getStoryboardJob(
    jobId: string
  ): Promise<UriResponse<{ job_id: string; status: string; storyboard: Storyboard | null; error: string | null }>> {
    const response = await UriHttpClient.getClient().get(`${socialMediaAgentRoutes.storyboardJob}/${jobId}`);
    return response.data;
  }

  /**
   * `idempotencyKey` makes a repeated click or retry of the SAME request return the first job instead of
   * charging again. Send a fresh one for each deliberate new generation.
   */
  static async generateVideoFromStoryboard(
    payload: VideoFromStoryboardPayload,
    idempotencyKey?: string
  ): Promise<UriResponse<VideoJob>> {
    const response: Awaited<AxiosResponse<UriResponse<VideoJob>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.generateVideoFromStoryboard,
      payload,
      {
        timeout: 180000,
        ...(idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : {}),
      }
    );
    return response.data;
  }

  /** The price of rendering this storyboard, from the same server calculation the charge uses. */
  static async getVideoQuote(payload: VideoQuotePayload): Promise<UriResponse<VideoQuote>> {
    const response: Awaited<AxiosResponse<UriResponse<VideoQuote>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.videoQuote,
      payload
    );
    return response.data;
  }

  static async getVideoJob(jobId: string): Promise<UriResponse<VideoJob>> {
    const response: Awaited<AxiosResponse<UriResponse<VideoJob>>> = await UriHttpClient.getClient().get(
      `${socialMediaAgentRoutes.videoJob}/${jobId}`
    );
    return response.data;
  }

  /**
   * Merge a finished video job's clips into one video. The server merges in the background: this starts it, then
   * asks how it is going every few seconds until it is done or has failed. (A merge inside one request could outlast
   * the load balancer on a long video, and the retry started it all again.) A failure comes back as
   * `status: false` with the server's reason in `responseMessage`.
   */
  static async mergeVideoJob(
    jobId: string,
    options: { useLogo?: boolean } = {}
  ): Promise<UriResponse<{ merged_video_url: string }>> {
    const client = UriHttpClient.getClient();
    const path = `${socialMediaAgentRoutes.mergeVideoJob}/${jobId}`;
    const useLogo = options.useLogo ?? true;
    const result = (state: VideoMergeState): UriResponse<{ merged_video_url: string }> | null => {
      if (state.status === 'done' && state.merged_video_url) {
        return {
          status: true,
          responseCode: 200,
          responseMessage: 'merged',
          responseData: { merged_video_url: state.merged_video_url },
        } as UriResponse<{ merged_video_url: string }>;
      }
      if (state.status === 'failed' || state.status === 'none') {
        return {
          status: false,
          responseCode: 502,
          responseMessage: state.error || 'The video could not be merged. Please try again.',
        } as UriResponse<{ merged_video_url: string }>;
      }
      return null;
    };

    let state: VideoMergeState;
    try {
      const started: AxiosResponse<UriResponse<VideoMergeState>> = await client.post(
        `${path}/start`,
        { use_logo: useLogo },
        { timeout: 30000 }
      );
      state = started.data.responseData as VideoMergeState;
    } catch (error) {
      // A server from before the background merge has no /start route: merge the old way, inside the request.
      const { status, detail } = errorStatus(error);
      if (status === 404 && detail === 'Not Found')
        return SocialMediaAgentService.mergeVideoJobInRequest(path, useLogo);
      throw error;
    }

    const deadline = Date.now() + MERGE_WAIT_MS;
    let missed = 0;
    for (;;) {
      const done = result(state);
      if (done) return done;
      if (Date.now() > deadline) {
        return {
          status: false,
          responseCode: 504,
          responseMessage: 'The merge is taking much longer than it should. Please try again.',
        } as UriResponse<{ merged_video_url: string }>;
      }
      await new Promise((resolve) => setTimeout(resolve, MERGE_POLL_MS));
      try {
        const polled: AxiosResponse<UriResponse<VideoMergeState>> = await client.get(path, { timeout: 20000 });
        state = polled.data.responseData as VideoMergeState;
        missed = 0;
      } catch (error) {
        // A dropped connection or a server restart is not the merge failing: it carries on on the server.
        const { status } = errorStatus(error);
        if ((status !== undefined && status < 500) || ++missed >= MERGE_MISSED_POLLS) throw error;
      }
    }
  }

  /** The merge inside one request, for a server from before the background merge. */
  private static async mergeVideoJobInRequest(
    path: string,
    useLogo: boolean
  ): Promise<UriResponse<{ merged_video_url: string }>> {
    const response: AxiosResponse<UriResponse<{ merged_video_url: string }>> = await UriHttpClient.getClient().post(
      path,
      { use_logo: useLogo },
      { timeout: 180000 }
    );
    return response.data;
  }

  static async saveVideoDraft(payload: {
    merged_video_url: string;
    caption: string;
    platforms: string[];
  }): Promise<UriResponse<VideoDraft>> {
    const response: Awaited<AxiosResponse<UriResponse<VideoDraft>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.videoDrafts,
      payload
    );
    return response.data;
  }

  static async listVideoDrafts(): Promise<UriResponse<VideoDraft[]>> {
    const response: Awaited<AxiosResponse<UriResponse<VideoDraft[]>>> = await UriHttpClient.getClient().get(
      socialMediaAgentRoutes.videoDrafts
    );
    return response.data;
  }

  static async submitVideoEdit(formData: FormData): Promise<UriResponse<{ job_id: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ job_id: string }>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.editVideo,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 }
    );
    return response.data;
  }

  static async getVideoEditJob(jobId: string): Promise<UriResponse<VideoEditJob>> {
    const response: Awaited<AxiosResponse<UriResponse<VideoEditJob>>> = await UriHttpClient.getClient().get(
      `${socialMediaAgentRoutes.editVideoJob}/${jobId}`
    );
    return response.data;
  }

  static async getVideoPolishStyles(): Promise<UriResponse<VideoPolishStyle[]>> {
    const response = await UriHttpClient.getClient().get(socialMediaAgentRoutes.videoPolishStyles);
    return response.data;
  }

  static async getVideoCaptionPresets(): Promise<UriResponse<{ id: string; name: string; source: string }[]>> {
    const response = await UriHttpClient.getClient().get('/video-polish-caption-presets');
    return response.data;
  }

  static async submitVideoPolish(formData: FormData): Promise<UriResponse<{ job_id: string }>> {
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.polishVideo, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return response.data;
  }

  static async getVideoPolishJob(jobId: string): Promise<UriResponse<VideoPolishJob>> {
    const response = await UriHttpClient.getClient().get(`${socialMediaAgentRoutes.polishVideoJob}/${jobId}`);
    return response.data;
  }

  static async restyleVideoPolish(formData: FormData): Promise<UriResponse<{ job_id: string }>> {
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.polishVideoRestyle, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
    });
    return response.data;
  }

  static async clipAction(
    jobId: string,
    clipIdx: number,
    action: 'reframe' | 'dub',
    params: { orientation?: string; source_language?: string; target_language?: string }
  ): Promise<UriResponse<{ action_job_id: string; status: string }>> {
    const fd = new FormData();
    fd.append('job_id', jobId);
    fd.append('clip_idx', String(clipIdx));
    fd.append('action', action);
    if (params.orientation) fd.append('orientation', params.orientation);
    if (params.source_language) fd.append('source_language', params.source_language);
    if (params.target_language) fd.append('target_language', params.target_language);
    const response = await UriHttpClient.getClient().post('/polish-video-clip-action', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  }

  static async getClipActionResult(
    actionJobId: string
  ): Promise<UriResponse<{ status: string; clip_url?: string; error?: string }>> {
    const response = await UriHttpClient.getClient().get(`/polish-video-clip-action/${actionJobId}`);
    return response.data;
  }

  // ── Video Editing Billing ────────────────────────────────────────────────

  /**
   * Video Editing Billing PRD §12 NFR: the rate is admin-configurable
   * server-side, not a frontend constant — fetch it instead of hard-coding.
   */
  static async getVideoEditingPricing(): Promise<UriResponse<{ credits_per_minute: number }>> {
    const response = await UriHttpClient.getClient().get(socialMediaAgentRoutes.videoEditingPricing);
    return response.data;
  }

  // ── Video Production ──────────────────────────────────────────────────────

  static async submitVideoProduction(
    formData: FormData,
    onUploadProgress?: (percent: number) => void
  ): Promise<UriResponse<{ job_id: string }>> {
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.produceVideo, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 0, // no timeout — upload duration depends on file size + connection speed
      onUploadProgress: onUploadProgress
        ? (e: AxiosProgressEvent) => {
            if (e.total) onUploadProgress(Math.round((e.loaded / e.total) * 100));
          }
        : undefined,
    });
    return response.data;
  }

  static async getVideoProductionJob(jobId: string): Promise<
    UriResponse<{
      job_id: string;
      status: 'processing' | 'awaiting_review' | 'ready' | 'failed';
      status_message: string;
      progress: number;
      output_url: string | null;
      video_type: string;
      pacing_note: string;
      cuts: { remove_start: number; remove_end: number; reason: string }[];
      zooms: { at: number; type: string; intensity: string; reason: string }[];
      ai_decisions?: {
        cuts: { remove_start: number; remove_end: number; reason: string; confidence?: number }[];
        zooms: { at: number; type: string; intensity: string; reason: string }[];
        sound_effects: { at: number; type: string; reason: string }[];
        broll: {
          at: number;
          duration: number;
          description: string;
          concept: string;
          reason?: string;
          url?: string;
          image_prompt?: string;
        }[];
        hook_text: string;
        music_mood: string;
        pacing_note: string;
        caption_cues?: { start: number; end: number; type: 'emphasis' | 'cta' | 'metric' }[];
        topic_changes?: { at: number; confidence: number }[];
        icon_overlays?: { at: number; duration: number; category: string }[];
      };
    }>
  > {
    const response = await UriHttpClient.getClient().get(`${socialMediaAgentRoutes.produceVideoJob}/${jobId}`);
    return response.data;
  }

  static async startVideoProductionRender(
    jobId: string,
    decisions?: object
  ): Promise<UriResponse<{ job_id: string; status: string }>> {
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.produceVideoJob}/${jobId}/start-render`,
      decisions ? { decisions } : {}
    );
    return response.data;
  }

  static async regenerateBroll(
    jobId: string,
    index: number,
    imagePrompt?: string
  ): Promise<
    UriResponse<{
      index: number;
      broll: { at: number; duration: number; description: string; url?: string; image_prompt?: string };
    }>
  > {
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.produceVideoJob}/${jobId}/broll/${index}/regenerate`,
      imagePrompt ? { image_prompt: imagePrompt } : {}
    );
    return response.data;
  }

  static async adjustVideoProduction(
    jobId: string,
    opts: {
      captionColor?: string;
      captionTextEdits?: { index: number; text: string }[];
      captionFont?: string;
      hookText?: string;
      hookTextColor?: string;
      hookTextSize?: number;
    }
  ): Promise<UriResponse<{ job_id: string; status: string }>> {
    const body: Record<string, unknown> = {};
    if (opts.captionColor) body.caption_color = opts.captionColor;
    if (opts.captionTextEdits?.length) body.caption_text_edits = opts.captionTextEdits;
    if (opts.captionFont) body.caption_font = opts.captionFont;
    if (opts.hookText) body.hook_text = opts.hookText;
    if (opts.hookTextColor) body.hook_text_color = opts.hookTextColor;
    if (opts.hookTextSize) body.hook_text_size = opts.hookTextSize;
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.produceVideoJob}/${jobId}/adjust`,
      body
    );
    return response.data;
  }

  static async produceWithSubmagic(formData: FormData): Promise<UriResponse<{ job_id: string }>> {
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.submagicProduce, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300000,
    });
    return response.data;
  }

  static async getSubmagicJob(jobId: string): Promise<
    UriResponse<{
      status: string;
      output_url: string | null;
      failure_reason: string | null;
    }>
  > {
    const response = await UriHttpClient.getClient().get(`${socialMediaAgentRoutes.submagicJob}/${jobId}`);
    return response.data;
  }

  static async getZapCapTemplates(): Promise<
    UriResponse<{ templates: { id: string; name: string; previews?: { previewGif?: string; previewMp4?: string } }[] }>
  > {
    const response = await UriHttpClient.getClient().get(socialMediaAgentRoutes.zapcapTemplates);
    return response.data;
  }

  static async produceWithZapCap(formData: FormData): Promise<UriResponse<{ job_id: string }>> {
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.zapcapProduce, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300000,
    });
    return response.data;
  }

  static async getZapCapJob(jobId: string): Promise<
    UriResponse<{
      status: string;
      output_url: string | null;
      failure_reason: string | null;
    }>
  > {
    const response = await UriHttpClient.getClient().get(`${socialMediaAgentRoutes.zapcapJob}/${jobId}`);
    return response.data;
  }

  static async getZapCapTranscript(
    jobId: string
  ): Promise<UriResponse<{ words: { id: string; text: string; start_time: number; end_time: number }[] }>> {
    const response = await UriHttpClient.getClient().get(`${socialMediaAgentRoutes.zapcapJob}/${jobId}/transcript`);
    return response.data;
  }

  static async generateVoiceoverScript(payload: {
    source_url: string;
    purpose: string;
    user_note?: string;
  }): Promise<UriResponse<{ script: string }>> {
    const fd = new FormData();
    fd.append('source_url', payload.source_url);
    fd.append('purpose', payload.purpose);
    if (payload.user_note) fd.append('user_note', payload.user_note);
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.videoVoiceoverScript, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 30000,
    });
    return response.data;
  }

  static async produceVoiceover(formData: FormData): Promise<UriResponse<{ job_id: string }>> {
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.videoVoiceoverProduce, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 300000,
    });
    return response.data;
  }

  static async adjustBrandOverlay(payload: {
    job_id: string;
    logo_position: string;
    logo_timing: string;
    contact_source: string;
    custom_contact_text?: string;
    contact_position: string;
    contact_timing: string;
  }): Promise<UriResponse<{ output_url: string }>> {
    const fd = new FormData();
    Object.entries(payload).forEach(([k, v]) => {
      if (v !== undefined) fd.append(k, String(v));
    });
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.videoBrandOverlayAdjust, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    });
    return response.data;
  }

  static async getVideoFrame(videoUrl: string, seconds: number): Promise<string> {
    const response = await UriHttpClient.getClient().get(socialMediaAgentRoutes.videoFrame, {
      params: { video_url: videoUrl, t: seconds },
      responseType: 'blob',
    });
    return URL.createObjectURL(response.data);
  }

  static async rerenderZapCapJob(
    jobId: string,
    payload: { word_edits: { id: string; text: string }[]; template_id?: string; enable_broll?: boolean }
  ): Promise<UriResponse<{ job_id: string }>> {
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.zapcapJob}/${jobId}/rerender`,
      payload
    );
    return response.data;
  }

  static async customBrollZapCapJob(jobId: string, formData: FormData): Promise<UriResponse<{ job_id: string }>> {
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.zapcapJob}/${jobId}/custom-broll`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return response.data;
  }

  static async captureVideoFrame(jobId: string, seconds: number): Promise<string> {
    const response = await UriHttpClient.getClient().get(
      `${socialMediaAgentRoutes.produceVideoJob}/${jobId}/capture-frame?t=${seconds}`,
      { responseType: 'blob' }
    );
    return URL.createObjectURL(response.data);
  }

  static async generateStoryboardFrames(
    scenes: StoryboardScene[],
    brandImages: string[] = []
  ): Promise<UriResponse<{ job_id: string; status: string; total_scenes: number }>> {
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.generateStoryboardFrames, {
      scenes,
      brand_images: brandImages,
    });
    return response.data;
  }

  static async getStoryboardFrameJob(
    jobId: string
  ): Promise<
    UriResponse<{ job_id: string; status: string; frames: { scene_number: number; frame_image_url: string }[] }>
  > {
    const response = await UriHttpClient.getClient().get(`${socialMediaAgentRoutes.storyboardFrameJob}/${jobId}`);
    return response.data;
  }

  // Job-based (was a plain blocking call) — returns a job_id immediately,
  // poll with getCreativeStoryboardJob below.
  // Each run costs credits while billing is on. The Idempotency-Key makes a repeated send (a double click, a
  // retry after a dropped connection) the same run instead of a second charge.
  static async generateCreativeStoryboard(
    payload: CreativeStoryboardPayload,
    idempotencyKey?: string
  ): Promise<UriResponse<{ job_id: string; status: string; billing?: VideoJobBilling }>> {
    const response = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.generateCreativeStoryboard,
      payload,
      idempotencyKey ? { headers: { 'Idempotency-Key': idempotencyKey } } : undefined
    );
    return response.data;
  }

  /** What writing a storyboard costs, and whether the customer can afford it. `billing: 'off'` = no price shown. */
  static async getStoryboardQuote(): Promise<UriResponse<VideoQuote>> {
    const response: Awaited<AxiosResponse<UriResponse<VideoQuote>>> = await UriHttpClient.getClient().get(
      socialMediaAgentRoutes.storyboardQuote
    );
    return response.data;
  }

  static async getCreativeStoryboardJob(jobId: string): Promise<
    UriResponse<{
      job_id: string;
      status: string;
      storyboard: Storyboard | null;
      error: string | null;
      billing?: VideoJobBilling;
    }>
  > {
    const response = await UriHttpClient.getClient().get(`${socialMediaAgentRoutes.creativeStoryboardJob}/${jobId}`);
    return response.data;
  }

  // Frame job it kicks off is polled with the existing getStoryboardFrameJob
  // above — generate-creative-frames writes to the same job collection.
  static async generateCreativeFrames(
    scenes: StoryboardScene[],
    referenceImages: string[] = []
  ): Promise<UriResponse<{ job_id: string; status: string; total_scenes: number }>> {
    const response = await UriHttpClient.getClient().post(socialMediaAgentRoutes.generateCreativeFrames, {
      scenes,
      reference_images: referenceImages,
    });
    return response.data;
  }

  static async getTikTokCreatorInfo(): Promise<UriResponse<TikTokCreatorInfo>> {
    const response: Awaited<AxiosResponse<UriResponse<TikTokCreatorInfo>>> = await UriHttpClient.getClient().get(
      `/social-media/connections/tiktok/creator-info`
    );
    return response.data;
  }

  // Direct-post an image / carousel draft to TikTok. Poll the returned job with
  // getVideoPublishJob — it's the same job document the video flow uses.
  static async publishTikTokPhotoDraft(payload: {
    draft_id: string;
    tiktok: TikTokPostSettings;
  }): Promise<UriResponse<{ job_id: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ job_id: string }>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.publishTikTokPhotoDraft,
      payload
    );
    return response.data;
  }

  static async publishVideoDraft(payload: {
    draft_id: string;
    platform: string;
    caption?: string;
    tiktok?: TikTokPostSettings; // required when platform === 'tiktok'
  }): Promise<UriResponse<{ job_id: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ job_id: string }>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.publishVideoDraft,
      payload
    );
    return response.data;
  }

  static async getVideoPublishJob(jobId: string): Promise<UriResponse<VideoPublishJob>> {
    const response: Awaited<AxiosResponse<UriResponse<VideoPublishJob>>> = await UriHttpClient.getClient().get(
      `${socialMediaAgentRoutes.videoPublishJob}/${jobId}`
    );
    return response.data;
  }

  static async extractImageText(imageUrl: string): Promise<UriResponse<ImageTextResponse>> {
    const response: Awaited<AxiosResponse<UriResponse<ImageTextResponse>>> = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.extractImageText}?image_url=${encodeURIComponent(imageUrl)}`
    );
    return response.data;
  }

  static async uploadCustomFont(file: File): Promise<UriResponse<CustomFontUploadResponse>> {
    const formData = new FormData();
    formData.append('file', file);

    const response: Awaited<AxiosResponse<UriResponse<CustomFontUploadResponse>>> =
      await UriHttpClient.getClient().post(socialMediaAgentRoutes.uploadCustomFont, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
    return response.data;
  }

  static async analyzeCustomFont(fontUrl: string): Promise<UriResponse<CustomFontAnalysisResponse>> {
    const response: Awaited<AxiosResponse<UriResponse<CustomFontAnalysisResponse>>> =
      await UriHttpClient.getClient().post(
        `${socialMediaAgentRoutes.analyzeCustomFont}?font_url=${encodeURIComponent(fontUrl)}`
      );
    return response.data;
  }

  static async generateBlogContent(data: BlogGenerationRequest): Promise<UriResponse<BlogContentResponse>> {
    const response: Awaited<AxiosResponse<UriResponse<BlogContentResponse>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.generateBlog,
      data
    );
    return response.data;
  }

  static async getBlogDrafts(): Promise<UriResponse<BlogDraft[]>> {
    const response: Awaited<AxiosResponse<UriResponse<BlogDraft[]>>> = await UriHttpClient.getClient().get(
      socialMediaAgentRoutes.getBlogDrafts
    );
    return response.data;
  }

  static async getBlogDraft(draftId: string): Promise<UriResponse<BlogDraft>> {
    const response: Awaited<AxiosResponse<UriResponse<BlogDraft>>> = await UriHttpClient.getClient().get(
      socialMediaAgentRoutes.getBlogDraft.replace('{draft_id}', draftId)
    );
    return response.data;
  }

  static async agentChat(
    messages: { role: string; content: string }[],
    imageUrl?: string,
    brandContext?: BrandContext
  ): Promise<
    UriResponse<{
      reply: string;
      navigate: string | null;
    }>
  > {
    const response: Awaited<
      AxiosResponse<
        UriResponse<{
          reply: string;
          navigate: string | null;
        }>
      >
    > = await UriHttpClient.getClient().post(socialMediaAgentRoutes.agentChat, {
      messages,
      ...(imageUrl ? { image_url: imageUrl } : {}),
      ...(brandContext ? { brand_context: brandContext } : {}),
    });
    return response.data;
  }

  static async getAgentChatHistory(): Promise<UriResponse<{ role: string; content: string; created_at: string }[]>> {
    const response: Awaited<AxiosResponse<UriResponse<{ role: string; content: string; created_at: string }[]>>> =
      await UriHttpClient.getClient().get(socialMediaAgentRoutes.agentChatHistory);
    return response.data;
  }

  static async clearAgentChat(): Promise<UriResponse<{ cleared: boolean }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ cleared: boolean }>>> = await UriHttpClient.getClient().delete(
      socialMediaAgentRoutes.clearAgentChat
    );
    return response.data;
  }

  static async uploadChatImage(file: File): Promise<UriResponse<{ url: string }>> {
    const formData = new FormData();
    formData.append('file', file);
    const response: Awaited<AxiosResponse<UriResponse<{ url: string }>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.agentChatUpload,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
      }
    );
    return response.data;
  }

  static agentChatStream(
    messages: { role: string; content: string }[],
    callbacks: {
      onToken: (token: string) => void;
      onDone: (navigate: string | null) => void;
      onError: (msg: string) => void;
    },
    imageUrl?: string,
    brandContext?: BrandContext
  ): { abort: () => void } {
    const controller = new AbortController();
    const baseUrl = process.env.NEXT_PUBLIC_URI_API_BASE_URL ?? '';
    const tokens: { accessToken?: string } = (() => {
      try {
        return JSON.parse(localStorage.getItem('@URI@USER_TOKENS') ?? '{}');
      } catch {
        return {};
      }
    })();
    const url = `${baseUrl}${socialMediaAgentRoutes.agentChatStream}`;

    (async () => {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(tokens.accessToken ? { Authorization: `Bearer ${tokens.accessToken}` } : {}),
          },
          body: JSON.stringify({
            messages,
            ...(imageUrl ? { image_url: imageUrl } : {}),
            ...(brandContext ? { brand_context: brandContext } : {}),
          }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          callbacks.onError('Stream request failed.');
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buf = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split('\n');
          buf = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            try {
              const ev = JSON.parse(line.slice(6));
              if (ev.token !== undefined) callbacks.onToken(ev.token);
              else if (ev.done) callbacks.onDone(ev.navigate ?? null);
              else if (ev.error) callbacks.onError(ev.error);
            } catch {
              // ignore malformed SSE line
            }
          }
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        callbacks.onError('Connection lost. Please try again.');
      }
    })();

    return { abort: () => controller.abort() };
  }

  // ── Writing DNA Blog Generator ────────────────────────────────────────────

  static async submitWritingDNAQuiz(data: WritingDNARequest): Promise<UriResponse<WritingDNAData>> {
    const response: Awaited<AxiosResponse<UriResponse<WritingDNAData>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.writingDnaQuiz,
      data
    );
    return response.data;
  }

  static async getWritingDNA(): Promise<UriResponse<WritingDNAData>> {
    const response: Awaited<AxiosResponse<UriResponse<WritingDNAData>>> = await UriHttpClient.getClient().get(
      socialMediaAgentRoutes.writingDna
    );
    return response.data;
  }

  static async generateBlogPost(data: BlogPostGenerateRequest): Promise<UriResponse<BlogPostGenerateResult>> {
    const response: Awaited<AxiosResponse<UriResponse<BlogPostGenerateResult>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.generateBlogPost,
      data
    );
    return response.data;
  }

  static async listBlogPosts(): Promise<UriResponse<BlogPostData[]>> {
    const response: Awaited<AxiosResponse<UriResponse<BlogPostData[]>>> = await UriHttpClient.getClient().get(
      socialMediaAgentRoutes.blogPosts
    );
    return response.data;
  }

  static async getBlogPostById(blogId: string): Promise<UriResponse<BlogPostData>> {
    const response: Awaited<AxiosResponse<UriResponse<BlogPostData>>> = await UriHttpClient.getClient().get(
      socialMediaAgentRoutes.blogPostById.replace('{blog_id}', blogId)
    );
    return response.data;
  }

  static async updateBlogPost(blogId: string, content: string, title?: string): Promise<UriResponse<BlogPostData>> {
    const response: Awaited<AxiosResponse<UriResponse<BlogPostData>>> = await UriHttpClient.getClient().patch(
      socialMediaAgentRoutes.blogPostById.replace('{blog_id}', blogId),
      { content, ...(title ? { title } : {}) }
    );
    return response.data;
  }

  static async recordBlogPostFeedback(
    blogId: string,
    rating: 'up' | 'down',
    issues?: string[]
  ): Promise<UriResponse<{ blog_id: string; rating: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ blog_id: string; rating: string }>>> =
      await UriHttpClient.getClient().post(socialMediaAgentRoutes.blogPostFeedback.replace('{blog_id}', blogId), {
        rating,
        issues,
      });
    return response.data;
  }

  // ── Multi-Clip Composition ────────────────────────────────────────────────

  static async startMultiClipJob(
    formData: FormData,
    onUploadProgress?: (pct: number) => void
  ): Promise<UriResponse<{ job_id: string; status: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ job_id: string; status: string }>>> =
      await UriHttpClient.getClient().post(socialMediaAgentRoutes.multiClipStart, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 0,
        onUploadProgress: onUploadProgress
          ? (e: AxiosProgressEvent) => {
              const pct = e.total ? Math.round((e.loaded / e.total) * 100) : 0;
              onUploadProgress(pct);
            }
          : undefined,
      });
    return response.data;
  }

  static async getMultiClipJob(jobId: string): Promise<UriResponse<MultiClipJob>> {
    const response: Awaited<AxiosResponse<UriResponse<MultiClipJob>>> = await UriHttpClient.getClient().get(
      `${socialMediaAgentRoutes.multiClipJob}/${jobId}`
    );
    return response.data;
  }

  static async reorderMultiClipJob(jobId: string, clipIds: string[]): Promise<UriResponse<{ accepted: boolean }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ accepted: boolean }>>> = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.multiClipReorder}/${jobId}/reorder`,
      { clip_ids: clipIds }
    );
    return response.data;
  }

  static async dropMultiClip(
    jobId: string,
    clipId: string,
    dropped: boolean
  ): Promise<UriResponse<{ clip_id: string; dropped: boolean }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ clip_id: string; dropped: boolean }>>> =
      await UriHttpClient.getClient().post(`${socialMediaAgentRoutes.multiClipDropClip}/${jobId}/drop-clip`, {
        clip_id: clipId,
        dropped,
      });
    return response.data;
  }

  static async stitchMultiClipJob(jobId: string): Promise<UriResponse<{ job_id: string; status: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ job_id: string; status: string }>>> =
      await UriHttpClient.getClient().post(`${socialMediaAgentRoutes.multiClipStitch}/${jobId}/stitch`, {});
    return response.data;
  }

  static async draftProductScript(
    jobId: string,
    description: string
  ): Promise<UriResponse<{ draft: string; lines: string[] }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ draft: string; lines: string[] }>>> =
      await UriHttpClient.getClient().post(`${socialMediaAgentRoutes.multiClipDraftScript}/${jobId}/draft-script`, {
        description,
      });
    return response.data;
  }

  static async approveProductScript(
    jobId: string,
    script: string,
    lines: string[]
  ): Promise<UriResponse<{ job_id: string; status: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ job_id: string; status: string }>>> =
      await UriHttpClient.getClient().post(`${socialMediaAgentRoutes.multiClipApproveScript}/${jobId}/approve-script`, {
        script,
        lines,
      });
    return response.data;
  }

  static async resetMultiClipJob(jobId: string): Promise<UriResponse<{ job_id: string; status: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ job_id: string; status: string }>>> =
      await UriHttpClient.getClient().post(`${socialMediaAgentRoutes.multiClipReset}/${jobId}/reset`);
    return response.data;
  }

  static async analyzeMultiClipJob(jobId: string): Promise<
    UriResponse<{
      cuts: { at: number; end: number; reason: string }[];
      zooms: { at: number; duration: number; reason: string }[];
      transition_style: string;
      summary: string;
    }>
  > {
    const response = await UriHttpClient.getClient().post(
      `${socialMediaAgentRoutes.multiClipAnalyze}/${jobId}/analyze`,
      {},
      { timeout: 30000 }
    );
    return response.data;
  }

  static async updateClipPosition(
    jobId: string,
    clipId: string,
    position: 'left' | 'center' | 'right'
  ): Promise<UriResponse<{ clip_id: string; subject_position: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ clip_id: string; subject_position: string }>>> =
      await UriHttpClient.getClient().patch(
        `${socialMediaAgentRoutes.multiClipUpdateClip}/${jobId}/clip/${clipId}/position`,
        { subject_position: position }
      );
    return response.data;
  }

  static async generateVideoCaption(payload: {
    storyboard: Record<string, unknown>;
    platform?: string;
  }): Promise<UriResponse<{ caption: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ caption: string }>>> = await UriHttpClient.getClient().post(
      socialMediaAgentRoutes.generateVideoCaption,
      payload,
      { timeout: 60000 }
    );
    return response.data;
  }

  static async publishBlogPost(
    blogId: string,
    publishedUrl?: string
  ): Promise<UriResponse<{ blog_id: string; status: string }>> {
    const response: Awaited<AxiosResponse<UriResponse<{ blog_id: string; status: string }>>> =
      await UriHttpClient.getClient().post(socialMediaAgentRoutes.blogPostPublish.replace('{blog_id}', blogId), {
        published_url: publishedUrl,
      });
    return response.data;
  }
}

export interface PerformancePost {
  draft_id: string;
  platform_post_id: string;
  platform: string;
  content_preview: string;
  published_at: string;
  image_url?: string;
  likes: number;
  comments: number;
  shares: number;
  views: number;
  impressions: number;
  reach: number;
  engagement_rate: number;
  // Present when the platform reports them (Instagram saves, Facebook link clicks) or the post
  // could be matched to its live post (TikTok / Instagram / Facebook direct connections).
  saves?: number;
  clicks?: number;
  post_url?: string | null;
  cover_url?: string | null;
  duration?: number | null;
}

export interface PerformancePlatformSummary {
  posts: number;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  avg_engagement_rate: number;
  views?: number;
  saves?: number;
}

// One connected account's share of the range (a brand can have several Instagram accounts,
// Facebook Pages or TikTok accounts). `account_id` is null for posts whose account could not be
// told, which the backend groups as "unattributed" rather than guessing.
export interface PerformanceAccountSummary extends PerformancePlatformSummary {
  account_id: string | null;
  account_name: string;
  platform: string;
}

// Something the user can fix to get fuller numbers — e.g. a TikTok connection made before
// analytics access was requested has to be reconnected once.
export interface PerformanceNotice {
  platform: string;
  code: string;
  message: string;
}

export interface PerformanceData {
  has_data: boolean;
  total_published: number;
  date_range_days: number;
  summary: {
    total_posts: number;
    total_impressions: number;
    total_reach: number;
    total_likes: number;
    total_comments: number;
    total_shares: number;
    total_views: number;
    total_saves?: number;
    avg_engagement_rate: number;
    insights_available?: boolean;
    insights_note?: string | null;
  };
  by_platform: Record<string, PerformancePlatformSummary>;
  by_account?: PerformanceAccountSummary[];
  top_posts: PerformancePost[];
  notices?: PerformanceNotice[];
}

export interface VideoIdea {
  format: 'talking_head' | 'product_demo' | 'testimonial' | 'tutorial' | 'behind_the_scenes' | 'trend_based';
  hook: string;
  talking_points: string[];
  scenes: string[];
  cta: string;
}

export interface CalendarPerformanceData {
  avg_engagement_by_format: Record<string, number>;
  avg_engagement_by_topic: Record<string, number>;
  best_posting_hour: number;
  top_formats: string[];
  top_topics: string[];
  post_count: number;
  analytics_count: number;
  has_data: boolean;
}

export interface TrendKeyword {
  keyword: string;
  trend_score: number;
  growth_rate: number;
  source: 'google_trends' | 'fallback';
  type: 'rising' | 'top' | 'seed';
}

export interface TrendsData {
  industry: string;
  keywords: TrendKeyword[];
  count: number;
}

// ── Content Calendar V2 — a distinct, isolated 30-day engine now used in
// production instead of the v1 types above (never extended from them) so the
// two systems' shapes can never silently couple. See ContentCalendarV2Tab.tsx
// for the isolation note. ──

export interface CarouselSlideV2 {
  slide_index: number;
  headline: string;
  body: string;
  visual_note: string;
}

export interface AdCopyV2 {
  headline: string;
  primary_text: string;
  short_copy: string;
  cta: string;
  image_prompt: string;
}

export type AdAngleV2 =
  | 'problem'
  | 'outcome'
  | 'proof'
  | 'offer'
  | 'objection'
  | 'comparison'
  | 'urgency'
  | 'convenience'
  | 'transformation'
  | 'product_demonstration';

export interface AdOpportunityV2 {
  is_ad_candidate: boolean;
  score: number;
  angle: AdAngleV2 | null;
  ad_copy: AdCopyV2 | null;
  reason: string;
}

export interface SelectionScoreV2 {
  strategic_relevance: number;
  audience_relevance: number;
  creative_strength: number;
  distinctiveness: number;
  brand_fit: number;
  commercial_relevance: number;
  asset_feasibility: number;
  context_relevance: number;
  repetition_risk: number;
  diversity_gain: number;
}

export interface CreativeDeviceV2 {
  category: string; // story | visual | conversational | psychological | structural
  device: string;
  label: string;
}

export interface CalendarV2VersionEntry {
  snapshot: Record<string, unknown>;
  edited_at: string;
  reason: string;
}

export interface CalendarV2Item {
  item_id: string;
  day_index: number;
  date: string;
  title: string;
  description: string;
  hook: string;
  key_points: string[];
  caption_direction: string;
  keywords: string[];
  cta: string;
  video_idea?: VideoIdea;
  upcoming_holidays: Array<{ date: string; name: string; type: string; content_angle?: string }>;
  format: string;
  content_type: 'educational' | 'relatable' | 'promotional' | 'behind_the_scenes' | 'engagement';
  // Creative Intelligence Engine fields (Territory + Subject + Angle + Creative
  // Device -> Content Idea) — content_type above is derived from territory
  // purely so the existing badge keeps rendering; territory is the real
  // selection dimension now.
  territory: string;
  subject: string;
  creative_angle: string; // distinct from ad_opportunity.angle — this is the ORGANIC angle
  creative_device: CreativeDeviceV2;
  content_pillar: string;
  customer_journey_stage: string;
  promised_business_outcome: string;
  creative_concept_name: string;
  // Present only when this idea started life as a real Listening
  // opportunity card (Listening PRD §18) rather than autonomous ideation —
  // see _listening_candidate_concepts in content_calendar_v2_service.py.
  source?: 'listening';
  source_card_id?: string;
  carousel: { slides: CarouselSlideV2[] } | null;
  creative_direction: {
    visual_style?: string;
    mood?: string;
    color_note?: string;
    composition_note?: string;
    central_visual_idea?: string;
  };
  design_style: string;
  layout_direction: string;
  visual_metaphor: string;
  required_assets: string[];
  designer_execution_notes: string;
  ai_image_prompt: string;
  exact_copy: { headline?: string; caption?: string; hashtags?: string[] };
  reasoning: string;
  data_provenance: Record<string, 'known' | 'inferred' | 'unknown'>;
  ad_opportunity: AdOpportunityV2 | null;
  primary_kpi: 'reach' | 'engagement' | 'leads' | 'sales' | 'awareness';
  selection_score: SelectionScoreV2;
  series_id: string | null;
  series_name: string | null;
  creative_quality_review_note?: string | null;
  diversity_check: { passed: boolean; similarity_score: number; flagged_against_item_id: string | null };
  version_history: CalendarV2VersionEntry[];
  regenerated_count: number;
  last_regenerated_reason?: 'manual' | 'diversity_auto' | null;
  acted_on: boolean;
  acted_on_draft_ids: string[];
  status: 'pending' | 'approved' | 'rejected';
  performance: { draft_id: string; metrics_snapshot: Record<string, unknown>; last_synced_at: string } | null;
}

export interface ContentCalendarV2Plan {
  plan_id: string;
  // 'generating' — pipeline running as a background job; poll GET /plan.
  // 'failed' — pipeline errored; `error` holds the reason, offer Regenerate.
  status: 'active' | 'archived' | 'generating' | 'failed';
  error?: string | null;
  period_start: string;
  period_end: string;
  generation_method: string; // "framework_driven" — replaces the old data/trend-driven values
  framework_version?: string;
  pipeline_version?: string;
  platforms: string[];
  carousel_slots: number[];
  intelligence_snapshot: {
    holidays?: Array<{ date: string; name: string }>;
    cultural_moments?: unknown[];
    industry_best_practices?: unknown;
  };
  territory_mix?: Record<string, number>;
  content_mix: Record<string, number>;
  items: CalendarV2Item[];
  created_at: string;
  updated_at: string;
}

export interface AccountMetricItem {
  account_id: string;
  network: string;
  page_name?: string;
  category?: string;
  followers_count: number;
  following_count: number | null;
  posts_count: number | null;
  engagement: {
    views: number | null;
    likes: number | null;
    comments: number | null;
    shares: number | null;
    reposts: number | null;
    quotes: number | null;
    // Direct Meta / TikTok connections add these (each only where the platform reports it).
    reach?: number | null;
    profile_views?: number | null;
    saves?: number | null;
    accounts_engaged?: number | null;
    profile_link_taps?: number | null;
    post_engagements?: number | null;
    new_follows?: number | null;
    videos_in_period?: number | null;
  } | null;
  engagement_note?: string;
  // TikTok direct: the connection predates analytics access and must be reconnected once.
  needs_reconnect?: boolean;
  platform_specific: AccountPlatformSpecific;
  period: {
    since: number;
    until: number;
  };
}

export interface DailyPoint {
  date: string;
  value: number;
}

export interface TikTokRecentVideo {
  id: string;
  title: string;
  cover_url?: string | null;
  share_url?: string | null;
  created_at?: number;
  duration?: number | null;
  views: number;
  likes: number;
  comments: number;
  shares: number;
}

export interface AccountPlatformSpecific {
  profile_picture_url?: string | null;
  daily_reach?: DailyPoint[];
  daily_views?: DailyPoint[];
  total_likes_received?: number | null;
  recent_videos?: TikTokRecentVideo[];
  [key: string]: unknown;
}

export interface AccountMetricsData {
  has_data: boolean;
  accounts: AccountMetricItem[];
}

export interface ImageTextResponse {
  text: string;
  image_url: string;
}

export interface CustomFontUploadResponse {
  font_url: string;
  filename: string;
  size_mb: number;
}

export interface CustomFontAnalysisResponse {
  font_url: string;
  analysis: {
    font_category: string;
    stroke_weight: string;
    stroke_contrast: string;
    letter_shape: string;
    terminals: string;
    x_height: string;
    letter_spacing: string;
    special_features: string[];
    overall_feel: string;
  };
  prompt_directive: string;
}

export interface BlogGenerationRequest {
  topic: string;
  keywords: string[];
  tone: 'professional' | 'inspirational' | 'educational' | 'conversational';
  word_count: 1000 | 2000 | 3000;
}

export interface BlogContentResponse {
  draft_id: string;
  title: string;
  meta_description: string;
  content: string;
  reading_time: number;
  word_count: number;
  image_url: string | null;
  has_image: boolean;
  social_snippets: {
    linkedin: string;
    twitter: string;
    facebook: string;
  };
  keywords: string[];
  tone: string;
  generated_at: string;
}

export interface BlogDraft {
  id: string;
  user_id: string;
  status: string;
  title: string;
  meta_description: string;
  content: string;
  reading_time: number;
  word_count: number;
  featured_image_url: string | null;
  has_image: boolean;
  social_snippets: {
    linkedin: string;
    twitter: string;
    facebook: string;
  };
  keywords: string[];
  tone: string;
  generated_at: string;
  created_at: string;
  updated_at: string;
}

// ── Writing DNA Blog Generator types ─────────────────────────────────────

export interface WritingDNAAnswers {
  q1: string;
  q2: string;
  q3: string;
  q4: string;
  q5: string;
  q6: string;
  q7: string;
  q8: string;
  q9: string;
  q10: string;
  q11: string;
  q12: string;
  q13: string;
  q14: string;
  q15: string;
  q16: string;
}

export interface WritingDNARequest {
  quiz_answers: WritingDNAAnswers;
  writing_sample?: string;
}

export interface WritingDNAData {
  user_id: string;
  quiz_answers: WritingDNAAnswers;
  sample_text?: string;
  writing_dna_prompt: string;
  aspirational_writers: string[];
  dna_keys: Record<string, string>;
  created_at: string;
  updated_at: string;
}

export interface BlogPostGenerateRequest {
  topic: string;
  primary_keyword: string;
  secondary_keywords?: string[];
  word_count?: number;
}

export interface BlogPostGenerateResult {
  blog_id: string;
  title: string;
  meta: string;
  content: string;
  word_count: number;
  has_writing_dna: boolean;
  status: string;
  created_at: string;
}

export interface BlogPostData {
  id: string;
  user_id: string;
  topic: string;
  primary_keyword: string;
  secondary_keywords: string[];
  target_word_count: number;
  generated_content: string;
  generated_title: string;
  generated_meta: string;
  current_content: string;
  current_title: string;
  status: 'draft' | 'review' | 'published';
  has_writing_dna: boolean;
  feedback: { rating?: string; issues?: string[] };
  published_url?: string;
  created_at: string;
  updated_at: string;
}

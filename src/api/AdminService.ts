/**
 * Admin Service
 * API calls for admin-only user management
 */

import { UriHttpClient } from '@/src/configs/http.config';

export interface AdminUser {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  phone?: string;
  createdAt: string;
  subscription_tier?: string;
  trial_start?: string;
  trial_end?: string;
  credits_balance?: number;
  is_admin?: boolean;
}

export interface DeliveryConfig {
  margin_pct: number;
  default_margin_pct: number;
  is_custom: boolean;
  updated_at: string | null;
  updated_by: string;
}

/** One band of Uri's checkout commission. `up_to_naira: null` is the top band (everything above). */
export interface CheckoutFeeTier {
  up_to_naira: number | null;
  percent: number;
  cap_naira: number;
  min_naira: number;
  flat_naira: number;
}

/** A payment-company fee shape, in naira / %. Used both for the provider's own rate and for an admin override. */
export interface ProcessorShape {
  percent: number;
  flat_naira: number;
  flat_from_naira: number;
  cap_naira: number;
}

export interface CheckoutFeeConfig {
  config: {
    enabled: boolean;
    mode: string;
    basis: string;
    tiers: CheckoutFeeTier[];
    /** Admin override of the payment company's rate, or null when the provider's own rate is used. */
    processor: ProcessorShape | null;
    note: string;
    updated_by: string;
    updated_at: string | null;
  };
  /** The payment company's fee **in force** (override if set, else the provider's own rate). */
  provider: {
    name: string;
    available: boolean;
    /** True when the rate in force is a custom admin override rather than the provider's own. */
    overridden: boolean;
    percent: number;
    flat_naira: number;
    flat_from_naira: number;
    cap_naira: number;
    /** The provider's own rate from its file — for "reset to standard". */
    provider_default: ProcessorShape;
  };
  default_percent: number;
  default_cap_naira: number;
}

export interface CheckoutFeePreview {
  amount_naira: number;
  /** The Processing fee the customer is charged on top (goods only): Uri's cut + the company's % on the goods. */
  processing_fee_naira: number;
  /** processing_fee as a % of the goods. */
  fee_percent_effective: number;
  uri_fee_naira: number;
  uri_band_percent: number;
  /** The payment company's part of the fee (its % on the goods, no flat). */
  provider_fee_naira: number;
  provider_name: string;
  /** goods + processing fee (delivery is added separately, fee-free). */
  customer_pays_naira: number;
}

/** Uri's delivery and commission money across every business, in kobo. */
export interface DeliveryMoneyOverview {
  currency: string;
  /** Kobo in Uri's Chowdeck wallet (pays every rider). null when it can't be read. */
  chowdeck_wallet: number | null;
  /** Uri's 2% commission from sales, taken at the split. */
  commission: number;
  delivery: {
    /** Delivery fees customers paid that were routed to Uri. */
    collected: number;
    /** What Uri paid Chowdeck for those riders. */
    rider_cost: number;
    /** collected − rider_cost (the margin and any spread). */
    margin: number;
    deliveries: number;
    riders_booked: number;
  };
}

export type AccountDeletionMode = 'everything' | 'keep_payments';

export interface AccountDeletionCampaign {
  platform: string;
  campaign_id: string;
  name: string;
  brand_id: string;
}

export interface AccountDeletionBlocker {
  kind: 'admin' | 'live_campaigns' | 'ad_wallet';
  message: string;
  items?: (AccountDeletionCampaign | { brand_id: string; balance_ngn: number })[];
  total_ngn?: number;
}

export interface AccountDeletionPreview {
  user_id: string;
  email: string;
  brands: { brand_id: string; name?: string }[];
  agencies: { agency_id: string; name?: string; other_members: string[] }[];
  areas: { area: string; count: number }[];
  collections: { database: string; collection: string; area: string; count: number }[];
  records_total: number;
  payment_records: number;
  connected_accounts: number;
  blockers: AccountDeletionBlocker[];
}

export interface AccountDeletionReport {
  deleted?: Record<string, number>;
  scrubbed?: Record<string, number>;
  anonymised?: Record<string, number>;
  connected_accounts?: Record<string, number>;
  files?: { deleted: number; found?: number; note?: string };
  remaining?: Record<string, number>;
  errors?: string[];
}

export interface AccountDeletionJob {
  job_id: string;
  mode: AccountDeletionMode;
  status: 'running' | 'done' | 'done_with_leftovers' | 'failed';
  progress?: string;
  error?: string;
  forfeited_wallet_ngn?: number;
  report?: AccountDeletionReport;
  /** Running, but not moving: its server stopped. Safe to finish. */
  stalled?: boolean;
}

export interface AdminUserDetails extends AdminUser {
  brand_profiles: BrandProfile[];
  ad_wallets?: AdWallet[];
  content_count: number;
  workspaces: Workspace[];
}

export interface BrandProfile {
  id: string;
  brand_name?: string;
  industry?: string;
  created_at?: string;
}

export interface AdWallet {
  brand_id: string;
  name: string;
  ad_wallet_ngn: number;
}

export interface Workspace {
  id: string;
  name?: string;
  created_at?: string;
}

export interface UsersPaginationResponse {
  users: AdminUser[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    total_pages: number;
  };
}

export interface RecentUsersResponse {
  users: AdminUser[];
  count: number;
  days: number;
}

export interface AdminStats {
  total_users: number;
  new_users_7d: number;
  new_users_30d: number;
  subscription_stats: Record<string, number>;
  total_content: number;
  total_brands: number;
  total_workspaces: number;
}

export interface PlatformAlert {
  kind: string;
  title: string;
  detail: string;
  first_seen: string;
  last_seen: string;
  occurrences: number;
  last_emailed_at?: string | null;
  /** Why the last alert email reached nobody (null once one gets through). */
  last_email_error?: string | null;
  dismissed_at?: string | null;
}

export type ModelStatus = 'shut_down' | 'retiring_soon' | 'not_found' | 'deprecated' | 'ok';

export interface ModelRetirementItem {
  model: string;
  provider: 'openai' | 'google';
  status: ModelStatus;
  shutdown: string | null;
  days_left: number | null;
  replacement: string;
  available: boolean | null;
  /** service name -> where in that service the model is used */
  used_in: Record<string, string[]>;
}

export type ImageLabEngine = 'gpt' | 'seedream';
export type ImageLabVerdict = ImageLabEngine | 'same';
export interface ImageLabResult {
  url?: string;
  cost?: number | null;
  seconds?: number;
  model?: string;
  error?: string;
}
export interface ImageLabRun {
  id: string;
  at: string;
  by: string;
  prompt: string;
  size: string;
  engines: ImageLabEngine[];
  references: string[];
  results: Partial<Record<ImageLabEngine, ImageLabResult>>;
  verdict: ImageLabVerdict | null;
  /** 'app' when twin mode copied this picture from the app's own request. */
  source?: string;
  endpoint?: 'edit' | 'generate';
  /** 'finished': GPT's final picture against Seedream's with the same logo step; 'raw': both before the logo. */
  stage?: 'finished' | 'raw';
}
export interface ImageLabTwin {
  on: boolean;
  until: string | null;
  max: number;
}
// Which model makes the app's pictures (app/core/image_engine.py) and what happened to today's.
export interface ImageEngineRow {
  engine: 'seedream' | 'gpt';
  endpoint?: string;
  reason?: string;
  seconds?: number;
  seedream_seconds?: number;
  cost?: number;
  references?: number;
  at: string;
}
export interface ImageEngineInfo {
  engine: { main: 'seedream' | 'gpt'; paused: string; timeout_seconds: number };
  seedream_ready: boolean;
  today: {
    pictures: number;
    seedream: number;
    gpt: number;
    gpt_reasons: Record<string, number>;
    seedream_cost: number;
    seedream_median_seconds: number | null;
    recent: ImageEngineRow[];
  };
}
export interface ImageLabTally {
  gpt: number;
  seedream: number;
  same: number;
  judged: number;
  both_runs: number;
  gpt_cost: number;
  seedream_cost: number;
}
export interface ImageLabStatus {
  seedream_ready: boolean;
  gpt_models: { new_picture: string; with_pictures: string };
  seedream_model: string;
  used_today: number;
  daily_limit: number;
  sizes: string[];
  max_references: number;
  tally: ImageLabTally;
  twin?: ImageLabTwin;
}

export interface ModelRetirementReport {
  run_at: string;
  checked_on: string;
  warn_days: number;
  counts: Record<ModelStatus, number>;
  needs_action: number;
  items: ModelRetirementItem[];
  source_errors: string[];
  sources: string[];
}

export interface EmailExport {
  email: string;
  name: string;
  registered_at: string;
}

export interface CreditAdjustResponse {
  user_id: string;
  credits_balance: number;
  bonus_credits: number;
  total_credits: number;
}

export interface SetSubscriptionResponse {
  user_id: string;
  subscription_tier: string | null;
  end_date: string | null;
  credits_balance: number;
}

export interface AdminOneboxPlan {
  plan_id: string;
  name: string;
  price_ngn: number;
  conversations: number;
  active: boolean;
}

export interface AdminOneboxWorkspace {
  workspace_id: string;
  name: string;
  plan: {
    plan_id: string;
    plan_name: string;
    status: string;
    allowance: number;
    used: number;
    period_end: string | null;
    granted_by: string;
  } | null;
}

export interface TrialAdjustResponse {
  is_trial: boolean;
  trial_active: boolean;
  trial_start_date?: string;
  trial_end_date?: string;
  trial_credits?: number;
  credits_remaining: number;
  days_remaining?: number;
  hours_remaining?: number;
  trial_expired: boolean;
  trial_already_used: boolean;
  low_credit_warning?: boolean;
}

export interface AccessCode {
  code: string;
  plan_tier_id: string;
  duration_days: number;
  max_redemptions: number | null;
  redemption_count: number;
  is_active: boolean;
  expires_at: string | null;
  label: string;
  created_by: string;
  created_at: string;
  // Personal-invite roster: non-empty means ONLY these emails can ever
  // redeem this code (enforced server-side, checked against the redeeming
  // account's own email) — a code can be assigned to one person or many
  // (e.g. 20 partner-firm signups sharing the same code string). Empty =
  // a shared/open code, anyone who has the string can redeem it.
  assigned_emails: string[];
  assigned_count?: number;
  redeemed_count?: number;
  // 'unassigned' (open code), 'pending' (assigned, nobody on the roster has
  // redeemed yet), 'partially_redeemed' (some but not all of the roster),
  // or 'fully_redeemed' (everyone on the roster has redeemed).
  status: 'unassigned' | 'pending' | 'partially_redeemed' | 'fully_redeemed';
  // Only present in the response right after creating an assigned code —
  // how many of the roster's invite emails were actually queued (0 if
  // send_email: false was passed, or the code has no roster).
  emails_sent?: number;
  // Only meaningful on the response to a revoke (is_active: false) — how
  // many people currently redeeming this code just had their access cut
  // off immediately, not just blocked from future redemptions.
  revoked_active_users?: number;
}

export interface AccessCodeRedemption {
  code: string;
  user_id: string | null;
  email: string | null;
  plan_tier_id: string;
  access_start: string | null;
  access_end: string | null;
  previous_subscription_tier: string | null;
  redeemed_at: string | null;
  // Set the moment their credits run out — a comp grant ends whichever
  // comes first, end_date or exhausting its one-time credit allocation
  // (it never refills mid-window like a real subscription does).
  revoked_at: string | null;
  revocation_reason: string | null;
  // The one field that tells the truth about THIS redemption regardless of
  // revoked_at alone: 'active' (this is still the user's current grant),
  // 'lapsed' (access_end passed), 'revoked' (revoked_at is set),
  // 'superseded' (not revoked, not lapsed, but the wallet has since moved
  // on to something else without going through a tracked revoke — e.g. a
  // code redeemed before the no-double-redeeming guard existed), or
  // 'not_redeemed' — a synthetic row for an assigned roster member who
  // hasn't redeemed yet (no user_id, nothing to revoke/restore).
  effective_status?: 'active' | 'lapsed' | 'revoked' | 'superseded' | 'not_redeemed';
}

/** One row of the AI-usage breakdowns (by feature, model or user). */
export interface AiUsageRow {
  name: string;
  calls: number;
  cost: number;
  input_tokens: number;
  output_tokens: number;
  images: number;
}

export interface AiUsageSummary {
  days: number;
  totals: {
    calls: number;
    cost: number;
    input_tokens: number;
    output_tokens: number;
    images: number;
    errors: number;
  };
  by_model: AiUsageRow[];
  by_feature: AiUsageRow[];
  by_user: AiUsageRow[];
  by_kind: AiUsageRow[];
  by_day: { day: string; calls: number; cost: number }[];
  note: string;
}

export interface AiUsageCall {
  id: string;
  at: string;
  feature?: string;
  user_email?: string;
  workspace_id?: string;
  model?: string;
  kind?: string;
  input_tokens?: number;
  output_tokens?: number;
  image_count?: number;
  estimated_cost_usd?: number;
  latency_ms?: number;
  ok?: boolean;
  key_label?: string;
  /** A human "who" resolved by the API: user email, the business (shop) name for
   *  automated webhook-driven calls, or "Automated" for background jobs. */
  actor?: string;
  actor_kind?: 'user' | 'business' | 'system';
}

export interface OpenAiCosts {
  available: boolean;
  reason?: string;
  error?: string;
  currency?: string;
  total: number;
  by_project: { project_id: string; name: string; cost: number }[];
  by_day: { day: string; cost: number }[];
  days: number;
  cached?: boolean;
  /** When this billed snapshot was pulled from OpenAI (ISO) — so the page can show how fresh it is. */
  as_of?: string;
}

export class AdminService {
  /**
   * Get all users with pagination, search, and sorting
   */
  static async getAllUsers(params: {
    page?: number;
    limit?: number;
    search?: string;
    sort_by?: 'createdAt' | 'email' | 'name';
    sort_order?: 'asc' | 'desc';
  }): Promise<UsersPaginationResponse> {
    const queryParams = new URLSearchParams();
    if (params.page) queryParams.append('page', params.page.toString());
    if (params.limit) queryParams.append('limit', params.limit.toString());
    if (params.search) queryParams.append('search', params.search);
    if (params.sort_by) queryParams.append('sort_by', params.sort_by);
    if (params.sort_order) queryParams.append('sort_order', params.sort_order);

    const response = await UriHttpClient.getClient().get(`/api/admin/users?${queryParams.toString()}`);
    return response.data;
  }

  /**
   * Get recently signed up users
   */
  static async getRecentUsers(days: number = 7): Promise<RecentUsersResponse> {
    const response = await UriHttpClient.getClient().get(`/api/admin/users/recent?days=${days}`);
    return response.data;
  }

  /**
   * Get detailed information about a specific user
   */
  static async getUserDetails(userId: string): Promise<AdminUserDetails> {
    const response = await UriHttpClient.getClient().get(`/api/admin/users/${userId}`);
    return response.data;
  }

  /**
   * Get platform statistics
   */
  static async getStats(): Promise<AdminStats> {
    const response = await UriHttpClient.getClient().get('/api/admin/stats');
    return response.data;
  }

  /**
   * Platform-wide operational alerts (infrastructure/account failures like
   * the OpenAI account running out of credit) — active (non-dismissed) by
   * default.
   */
  static async getPlatformAlerts(includeDismissed = false): Promise<{ alerts: PlatformAlert[] }> {
    const response = await UriHttpClient.getClient().get('/api/admin/alerts', {
      params: includeDismissed ? { include_dismissed: true } : undefined,
    });
    return response.data;
  }

  static async dismissPlatformAlert(kind: string): Promise<{ alert: PlatformAlert }> {
    const response = await UriHttpClient.getClient().post(`/api/admin/alerts/${encodeURIComponent(kind)}/dismiss`);
    return response.data;
  }

  /** Admin Image test page: status, tally and the recent tests. */
  static async getImageLab(): Promise<{ status: ImageLabStatus; runs: ImageLabRun[] }> {
    const response = await UriHttpClient.getClient().get('/api/admin/image-lab');
    return response.data;
  }

  /** Send the same request to the chosen image models at once (10-60 seconds). */
  static async runImageLab(input: {
    prompt: string;
    size: string;
    engines: ImageLabEngine[];
    images: File[];
  }): Promise<{ run: ImageLabRun; status: ImageLabStatus }> {
    const form = new FormData();
    form.append('prompt', input.prompt);
    form.append('size', input.size);
    form.append('engines', input.engines.join(','));
    input.images.forEach((f) => form.append('images', f));
    const response = await UriHttpClient.getClient().post('/api/admin/image-lab/run', form, {
      // The client defaults to JSON; the pictures must go as a form, like every other upload.
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 330000,
    });
    return response.data;
  }

  /** Record which picture looked better (null clears it). */
  static async judgeImageLab(
    runId: string,
    verdict: ImageLabVerdict | null
  ): Promise<{ run: ImageLabRun; tally: ImageLabTally }> {
    const response = await UriHttpClient.getClient().post(
      `/api/admin/image-lab/runs/${encodeURIComponent(runId)}/verdict`,
      {
        verdict,
      }
    );
    return response.data;
  }

  /** Twin mode: pictures the app makes are also made by Seedream (minutes 0 turns it off). */
  static async setImageTwin(minutes: number): Promise<{ twin: ImageLabTwin }> {
    const response = await UriHttpClient.getClient().post('/api/admin/image-lab/twin', { minutes });
    return response.data;
  }

  /** Which model makes the app's pictures, and today's pictures by model. */
  static async getImageEngine(): Promise<ImageEngineInfo> {
    const response = await UriHttpClient.getClient().get('/api/admin/image-lab/engine');
    return response.data;
  }

  /** Per-call OpenAI usage audit log — totals and breakdowns over the last `days`. */
  static async getAiUsageSummary(days = 30, today = false): Promise<AiUsageSummary> {
    const response = await UriHttpClient.getClient().get('/api/admin/ai-usage/summary', {
      params: { days, ...(today ? { today: true } : {}) },
    });
    return response.data;
  }

  /** The most recent individual AI calls, for the live table. */
  static async getAiUsageRecent(params: {
    days?: number;
    today?: boolean;
    limit?: number;
    feature?: string;
    user?: string;
    kind?: string;
  } = {}): Promise<{ items: AiUsageCall[]; count: number }> {
    const response = await UriHttpClient.getClient().get('/api/admin/ai-usage/recent', {
      params: {
        days: params.days ?? 30,
        limit: params.limit ?? 100,
        ...(params.today ? { today: true } : {}),
        ...(params.feature ? { feature: params.feature } : {}),
        ...(params.user ? { user: params.user } : {}),
        ...(params.kind ? { kind: params.kind } : {}),
      },
    });
    return response.data;
  }

  /** Billed OpenAI spend across every project, from OpenAI's Costs API (needs an org admin key). */
  static async getOpenAiCosts(days = 30): Promise<OpenAiCosts> {
    const response = await UriHttpClient.getClient().get('/api/admin/ai-usage/openai-costs', {
      params: { days },
    });
    return response.data;
  }

  /** Latest monthly AI model retirement check (null before the first run). */
  static async getModelRetirements(): Promise<{ report: ModelRetirementReport | null }> {
    const response = await UriHttpClient.getClient().get('/api/admin/model-retirements');
    return response.data;
  }

  /** Run the AI model retirement check now; email=true also emails the report to the admins. */
  static async runModelRetirementCheck(email = false): Promise<{ report: ModelRetirementReport }> {
    const response = await UriHttpClient.getClient().post('/api/admin/model-retirements/run', null, {
      params: email ? { email: true } : undefined,
    });
    return response.data;
  }

  /**
   * Export all user emails
   */
  static async exportEmails(): Promise<EmailExport[]> {
    const response = await UriHttpClient.getClient().get('/api/admin/users/export/emails');
    return response.data.emails;
  }

  /**
   * Adjust a user's credit balance by a signed amount (positive grants,
   * negative claws back). Floored at 0 server-side.
   */
  static async adjustUserCredits(userId: string, amount: number, reason?: string): Promise<CreditAdjustResponse> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/credits/adjust`, {
      amount,
      reason,
    });
    return response.data;
  }

  /** Add money to one of the user's brand ad wallets (no payment; recorded in the ledger). */
  static async creditBrandAdWallet(
    userId: string,
    brandId: string,
    amountNgn: number,
    reason?: string
  ): Promise<{ brand_id: string; ad_wallet_ngn: number }> {
    const response = await UriHttpClient.getClient().post(
      `/api/admin/users/${userId}/brands/${brandId}/ad-wallet/credit`,
      { amount_ngn: amountNgn, reason }
    );
    return response.data;
  }

  /** Take money out of one of the user's brand ad wallets (a correction; refused below ₦0). */
  static async debitBrandAdWallet(
    userId: string,
    brandId: string,
    amountNgn: number,
    reason?: string
  ): Promise<{ brand_id: string; ad_wallet_ngn: number }> {
    const response = await UriHttpClient.getClient().post(
      `/api/admin/users/${userId}/brands/${brandId}/ad-wallet/debit`,
      { amount_ngn: amountNgn, reason }
    );
    return response.data;
  }

  /**
   * Adjust a user's remaining trial credits by a signed amount. Floored at 0 server-side.
   */
  static async adjustUserTrialCredits(userId: string, amount: number, reason?: string): Promise<TrialAdjustResponse> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/trial/adjust`, {
      amount,
      reason,
    });
    return response.data;
  }

  /**
   * Force-expire a user's trial (credits_remaining=0, trial_used=true).
   */
  static async expireUserTrial(userId: string): Promise<TrialAdjustResponse> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/trial/expire`);
    return response.data;
  }

  /**
   * Directly assign a user a subscription tier — distinct from
   * adjustUserCredits above, which only ever touches bonus credits and
   * never changes the subscription badge. Writes the wallet exactly like a
   * real purchase or an access-code redemption would; it auto-lapses back
   * to free after durationDays via the existing daily expiry sweep.
   */
  static async setUserSubscription(
    userId: string,
    planTierId: string,
    durationDays: number,
    reason?: string
  ): Promise<SetSubscriptionResponse> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/subscription/set`, {
      plan_tier_id: planTierId,
      duration_days: durationDays,
      reason,
    });
    return response.data;
  }

  /**
   * Revert a user to free — the undo for setUserSubscription (e.g. the
   * wrong tier was picked). Keeps bonus credits untouched.
   */
  static async clearUserSubscription(userId: string, reason?: string): Promise<SetSubscriptionResponse> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/subscription/clear`, {
      reason,
    });
    return response.data;
  }

  /** Each of the user's workspaces with its Onebox (AI inbox) plan, and the plans an admin can give. */
  static async getUserOnebox(
    userId: string
  ): Promise<{ workspaces: AdminOneboxWorkspace[]; plans: AdminOneboxPlan[] }> {
    const response = await UriHttpClient.getClient().get(`/api/admin/users/${userId}/onebox`);
    return response.data;
  }

  /** Start a Onebox plan for one of the user's workspaces with no payment. Logged with the admin's email. */
  static async grantUserOnebox(
    userId: string,
    workspaceId: string,
    planId: string,
    durationDays: number,
    reason?: string
  ): Promise<{ workspace_id: string; plan_name: string; status: string; period_end: string }> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/onebox/grant`, {
      workspace_id: workspaceId,
      plan_id: planId,
      duration_days: durationDays,
      reason,
    });
    return response.data;
  }

  /** End the workspace's running Onebox period now — the undo for grantUserOnebox. */
  static async endUserOnebox(userId: string, workspaceId: string, reason?: string): Promise<{ status: string }> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/onebox/end`, {
      workspace_id: workspaceId,
      reason,
    });
    return response.data;
  }

  /**
   * Grant admin access to a user. Caller must already be an admin — enforced
   * server-side, not just by hiding the button.
   */
  static async grantAdmin(userId: string): Promise<{ user_id: string; is_admin: boolean }> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/admin/grant`);
    return response.data;
  }

  /**
   * Revoke a user's admin access. The backend rejects revoking your own
   * access (self-lockout guard), regardless of what the UI allows.
   */
  static async revokeAdmin(userId: string): Promise<{ user_id: string; is_admin: boolean }> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/admin/revoke`);
    return response.data;
  }

  /**
   * Ask the backend whether the CURRENT logged-in user is an admin and/or has
   * support access — the source of truth for nav visibility for both. Both are
   * DB-driven (grantable via grantAdmin/revokeAdmin and grantSupport/
   * revokeSupport) plus the env-configured bootstrap admin allowlist, neither
   * of which the frontend can determine on its own — not a synchronous
   * client-side check. One call covers both flags (the backend returns both
   * from the same /api/admin/me response) rather than a second round-trip for
   * support status alone.
   */
  static async checkAdminStatus(): Promise<{ isAdmin: boolean; isSupport: boolean }> {
    try {
      const response = await UriHttpClient.getClient().get('/api/admin/me');
      return {
        isAdmin: !!response.data?.is_admin,
        isSupport: !!response.data?.is_support,
      };
    } catch {
      return { isAdmin: false, isSupport: false };
    }
  }

  /**
   * Grant support access (jane-whatsapp-reply escalation replies) to a user.
   * Admin-only — enforced server-side.
   */
  static async grantSupport(userId: string): Promise<{ user_id: string; is_support: boolean }> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/support/grant`);
    return response.data;
  }

  /**
   * Revoke a user's support access.
   */
  static async revokeSupport(userId: string): Promise<{ user_id: string; is_support: boolean }> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/support/revoke`);
    return response.data;
  }

  /**
   * Create a new redeemable access code (e.g. a partner comp like "ASA26").
   * Omit `code` to have the server auto-generate one.
   */
  static async createAccessCode(params: {
    code?: string;
    plan_tier_id: string;
    duration_days: number;
    max_redemptions?: number;
    expires_at?: string;
    label?: string;
    /** Reserve this code for these specific people — omit/empty for a shared code anyone can redeem. */
    assigned_emails?: string[];
    /** When assigned_emails is set, email each of them the code immediately. Defaults to true server-side. */
    send_email?: boolean;
  }): Promise<AccessCode> {
    const response = await UriHttpClient.getClient().post('/api/admin/access-codes', params);
    return response.data;
  }

  /** (Re)send an already-assigned code to its roster — e.g. it was created
   * with the email skipped, or someone never got/lost it. Pass `email` to
   * resend to just that one roster member; omit it to resend to everyone
   * on the roster at once. */
  static async sendAccessCodeEmail(code: string, email?: string): Promise<{ sent: boolean; to: string[] }> {
    const response = await UriHttpClient.getClient().post(`/api/admin/access-codes/${code}/send-email`, null, {
      params: email ? { email } : undefined,
    });
    return response.data;
  }

  /** Permanently remove a code — distinct from revoking (is_active: false),
   * which keeps it around for its audit trail. Use this to clean up a
   * mistake or a test code; anyone currently redeeming it is cut off first. */
  static async deleteAccessCode(
    code: string
  ): Promise<{ deleted: boolean; code: string; revoked_active_users: number }> {
    const response = await UriHttpClient.getClient().delete(`/api/admin/access-codes/${code}`);
    return response.data;
  }

  /** Undo an earlier revoke/exhaustion for ONE specific redeemer — grants a
   * fresh full-duration window of the code's plan and clears their
   * redemption's revoked_at, without needing a whole new code. */
  static async restoreAccessCodeRedemption(
    code: string,
    userId: string
  ): Promise<{ restored: boolean; user_id: string; access_end: string }> {
    const response = await UriHttpClient.getClient().post(
      `/api/admin/access-codes/${code}/redemptions/${userId}/restore`
    );
    return response.data;
  }

  /** Revoke ONE redeemer's access without touching the code itself or
   * anyone else redeemed on it — for a shared code's abuse case or an
   * assigned roster where one person needs to be pulled without disturbing
   * the rest. */
  static async revokeAccessCodeRedemption(
    code: string,
    userId: string
  ): Promise<{ revoked: boolean; user_id: string }> {
    const response = await UriHttpClient.getClient().post(
      `/api/admin/access-codes/${code}/redemptions/${userId}/revoke`
    );
    return response.data;
  }

  static async listAccessCodes(): Promise<{ codes: AccessCode[]; count: number }> {
    const response = await UriHttpClient.getClient().get('/api/admin/access-codes');
    return response.data;
  }

  static async listAccessCodeRedemptions(
    code: string
  ): Promise<{ code: string; redemptions: AccessCodeRedemption[]; count: number }> {
    const response = await UriHttpClient.getClient().get(`/api/admin/access-codes/${code}/redemptions`);
    return response.data;
  }

  /** Revoke a code early (is_active: false), edit its label, or replace its
   * whole assigned roster. Pass assigned_emails: [] to clear an existing
   * roster back to a shared/open code — distinct from omitting it, which
   * leaves the roster untouched. Removing someone from the roster only
   * blocks their FUTURE redemption — it doesn't revoke access they've
   * already redeemed; use revokeAccessCodeRedemption for that. */
  static async updateAccessCode(
    code: string,
    updates: { is_active?: boolean; label?: string; assigned_emails?: string[] }
  ): Promise<AccessCode> {
    const response = await UriHttpClient.getClient().patch(`/api/admin/access-codes/${code}`, updates);
    return response.data;
  }
  // ── Delete an account permanently ──────────────────────────────────────────
  // What would be deleted, and what has to be settled first.
  static async getDeletionPreview(userId: string): Promise<AccountDeletionPreview> {
    const response = await UriHttpClient.getClient().get(`/api/admin/users/${userId}/deletion-preview`);
    return response.data;
  }

  /** Pause every running ad campaign of the account's brands on Meta/TikTok/Google. */
  static async pauseUserCampaigns(
    userId: string
  ): Promise<{ paused: AccountDeletionCampaign[]; failed: (AccountDeletionCampaign & { error: string })[] }> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/pause-campaigns`);
    return response.data;
  }

  static async deleteUserAccount(
    userId: string,
    body: { mode: AccountDeletionMode; confirm_email: string; forfeit_wallet_ngn?: number }
  ): Promise<{ job_id: string; status: string }> {
    const response = await UriHttpClient.getClient().post(`/api/admin/users/${userId}/delete`, body);
    return response.data;
  }

  static async getAccountDeletion(jobId: string): Promise<AccountDeletionJob> {
    const response = await UriHttpClient.getClient().get(`/api/admin/account-deletions/${jobId}`);
    return response.data;
  }

  static async resumeAccountDeletion(jobId: string): Promise<{ job_id: string; status: string }> {
    const response = await UriHttpClient.getClient().post(`/api/admin/account-deletions/${jobId}/resume`);
    return response.data;
  }

  // Uri's delivery margin (its markup on Chowdeck's price). Set live, no deploy.
  static async getDeliveryConfig(): Promise<DeliveryConfig> {
    const response = await UriHttpClient.getClient().get('/api/admin/delivery/config');
    return response.data;
  }

  static async setDeliveryMargin(marginPct: number): Promise<DeliveryConfig> {
    const response = await UriHttpClient.getClient().put('/api/admin/delivery/config', { margin_pct: marginPct });
    return response.data;
  }

  // Uri's delivery and commission money across every business (kobo).
  static async getDeliveryMoneyOverview(): Promise<DeliveryMoneyOverview> {
    const response = await UriHttpClient.getClient().get('/api/admin/money/overview');
    return response.data;
  }

  // Uri's configurable checkout commission (the tiered rate Uri keeps on each sale).
  static async getCheckoutFees(): Promise<CheckoutFeeConfig> {
    const response = await UriHttpClient.getClient().get('/api/admin/checkout-fees');
    return response.data;
  }

  static async saveCheckoutFees(body: {
    enabled: boolean;
    tiers: CheckoutFeeTier[];
    /** Override of the payment company's rate; null (or omitted) keeps the provider's own rate. */
    processor?: ProcessorShape | null;
    note?: string;
  }): Promise<CheckoutFeeConfig> {
    const response = await UriHttpClient.getClient().put('/api/admin/checkout-fees', body);
    return response.data;
  }

  static async previewCheckoutFee(amountNaira: number): Promise<CheckoutFeePreview> {
    const response = await UriHttpClient.getClient().get('/api/admin/checkout-fees/preview', {
      params: { amount_naira: amountNaira },
    });
    return response.data;
  }
}

import type { InboxAttachment } from '../components/app/workspace/InboxAttachments';
import { UriHttpClient } from '@/src/configs/http.config';

// The inbox endpoints return plain JSON (not the UriResponse envelope). Auth and
// X-Brand-Id are attached automatically by the UriHttpClient request interceptor.

export interface InboxConversationDTO {
  id: string;
  platform: string;
  kind: 'dm' | 'comment';
  status: string;
  assignee_id: string;
  tags: string[];
  last_activity_at: string | null;
  contact_name: string;
  /** WhatsApp only: the customer's number. */
  contact_phone?: string;
  /** When they first wrote to the business. */
  contact_since?: string | null;
  excerpt: string;
  source_post_id: string;
  source_ad_id: string;
  /** Why Jane stays out of this chat, or null. */
  jane_off?: { code: string; label: string; text: string; auto?: boolean } | null;
  /** Jane thinks this is a Personal/Team chat and holds her reply until the owner answers. */
  label_suggestion?: { label: string; why: string } | null;
  /** The column a person moved it to, '' when Uri decides. */
  queue?: string;
  lead_stage?: string;
  lead_value?: number | null;
  lead_interest?: string;
  starred?: boolean;
  notes_count?: number;
  last_direction?: 'inbound' | 'outbound' | '';
  intent?: string;
  intent_confidence?: number | null;
  intent_rationale?: string;
  intent_corrected?: boolean;
  urgency?: string;
  sentiment?: string;
  language?: string;
  exclusions?: string[];
  priority?: string;
  needs_human?: boolean;
  handoff_reason?: string;
  /** Why Onebox stopped the AI for this conversation (no_subscription, quota, message_cap), or ''. */
  ai_blocked?: string;
  ai_suggestion?: InboxSuggestionDTO | null;
  emotion?: string;
  situation?: string;
  situation_label?: string;
  voice_name?: string;
  /** What people on the team are handling for this customer, oldest first. */
  team_topics?: InboxTeamTopic[];
}

export interface InboxTeamTopic {
  id: string;
  title: string;
  summary: string;
  /** with_team: nobody has answered it yet; team_replied: someone on the team has */
  status: 'with_team' | 'team_replied' | string;
  opened_at?: string | null;
  last_at?: string | null;
  team_said: { text: string; at?: string | null }[];
}

/** Who is answering this chat right now, by the same rules Jane's replies follow. */
export interface InboxTalking {
  by: 'jane' | 'person' | 'off';
  /** when a person is in the chat: when Jane picks it up again if nobody writes */
  until: string | null;
  why: string;
}

export interface InboxSuggestionDTO {
  id: string;
  text: string;
  confidence: number;
  sources: { id: string; label: string; approved: boolean }[];
  unverified: string[];
  unanswered: boolean;
  /** catalog photos Jane will send after this reply (main photo of each item) */
  pictures?: SuggestionPicture[];
}

/** A catalog photo Jane chose to send: the item's main photo. */
export interface SuggestionPicture {
  item_id: string;
  name: string;
  url: string;
  caption: string;
}

/** A catalog item with photos, for the reply box's Product photo picker. */
export interface CatalogPictureItem {
  item_id: string;
  name: string;
  /** "Ginger Bone Straight · ₦75,000": sent under the photo */
  caption: string;
  pictures: string[];
}

/** One photo picked to send: a catalog item and which of its photos (0 = main), or a photo
 * the team uploaded from their device (upload_id, item_id empty). */
export interface PickedPicture {
  item_id: string;
  index: number;
  url: string;
  name: string;
  upload_id?: string;
}

export type InboxAgentView = Pick<
  InboxConversationDTO,
  | 'intent'
  | 'intent_confidence'
  | 'intent_rationale'
  | 'intent_corrected'
  | 'urgency'
  | 'sentiment'
  | 'language'
  | 'exclusions'
  | 'priority'
  | 'needs_human'
  | 'handoff_reason'
  | 'ai_blocked'
  | 'ai_suggestion'
  | 'emotion'
  | 'situation'
  | 'situation_label'
  | 'voice_name'
  | 'team_topics'
>;

export interface InboxFixedReply {
  enabled: boolean;
  text: string;
}

export interface InboxAgentSettings {
  auto_reply_enabled: boolean;
  confidence_threshold: number;
  auto_reply_channels: { dm: boolean; comment: boolean };
  business_hours: {
    timezone: string;
    days: Record<string, boolean>;
    open: string;
    close: string;
    /** a day's own hours, when different from open/close */
    day_hours?: Record<string, { open: string; close: string }>;
  };
  alert_emails: string[];
  /** after someone on the team replies, how long Jane stays out of the chat (5 to 1440) */
  step_back_minutes?: number;
  /** sent once when a DM arrives outside business hours */
  away_message?: InboxFixedReply;
  /** sent once on the first message from someone who came from an ad */
  ad_lead_welcome?: InboxFixedReply;
  /** names the business uses for its own product or AI assistant (never treated as staff) */
  assistant_names?: string[];
  /** links Jane may share, by kind */
  links?: Partial<Record<InboxLinkKind, string>>;
  /** what a sales conversation should lead to */
  goal?: string;
  /** off keeps the goal's wording but Jane stops steering towards it */
  goal_enabled?: boolean;
}

export type InboxLinkKind = 'signup' | 'shop' | 'booking' | 'pricing' | 'menu' | 'whatsapp' | 'website' | 'other';

/** A question Jane couldn't answer from the business's answers, website or Playbook. */
export interface InboxKnowledgeGap {
  question: string;
  count: number;
  last_asked: string | null;
  /** what the team replied, when someone did: a ready-made answer */
  team_reply: string;
}

/** What Jane has read from the business's own website. */
export interface InboxSiteKnowledge {
  website: string;
  url: string;
  status: 'never' | 'reading' | 'ready' | 'failed';
  read_at: string | null;
  pages: number;
  passages: number;
  error: string;
}

export interface InboxKnowledgeEntry {
  id: string;
  question: string;
  answer: string;
  approved: boolean;
}

export interface InboxMessageDTO {
  id: string;
  direction: 'inbound' | 'outbound';
  text: string;
  attachments: InboxAttachment[];
  delivery: string;
  by_agent?: boolean;
  /** typed in the WhatsApp Business app on the phone */
  from_phone?: boolean;
  provider_timestamp: string | null;
  received_at: string | null;
}

export interface SendReplyResult {
  delivery: string;
  provider_message_id: string;
  failure_reason: string;
  /** what happened to each photo sent with the reply */
  pictures?: { name: string; delivery: string; failure_reason: string }[];
}

const listConversations = async (params?: {
  channel?: string;
  status?: string;
  limit?: number;
}): Promise<InboxConversationDTO[]> => {
  const r = await UriHttpClient.getClient().get('/inbox/conversations', { params });
  return r.data?.conversations ?? [];
};

const listMessages = async (conversationId: string): Promise<InboxMessageDTO[]> =>
  (await getThread(conversationId)).messages;

/** One chat's messages, and who is answering it right now. */
const getThread = async (
  conversationId: string
): Promise<{ messages: InboxMessageDTO[]; talking: InboxTalking | null }> => {
  const client = UriHttpClient.getClient();
  const r = await client.get(`/inbox/conversations/${conversationId}/messages`);
  const messages: InboxMessageDTO[] = r.data?.messages ?? [];
  const talking: InboxTalking | null = r.data?.talking ?? null;
  // A customer's file comes back as a signed link on the API itself; <img> and <video> need it in full.
  const base = (client.defaults.baseURL || '').replace(/\/$/, '');
  return {
    talking,
    messages: messages.map((m) => ({
      ...m,
      attachments: (m.attachments || []).map((a) => ({
        ...a,
        url: a.url && a.url.startsWith('/') ? base + a.url : a.url,
      })),
    })),
  };
};

// idempotencyKey is generated per composer submission, not per retry, so a
// double-clicked Send or a retried request sends once.
// suggestionId marks a reply that started from the agent's draft, so URI can tell
// a draft sent as-is from one an agent rewrote.
// Let URI auto-reply in this conversation again after a team member had taken it over.
// The owner's answer to Jane's Personal/Team suggestion: yes labels the chat, no means a customer.
const answerLabelSuggestion = async (conversationId: string, accept: boolean): Promise<{ tags: string[] }> => {
  const res = await UriHttpClient.getClient().post(`/inbox/conversations/${conversationId}/label-suggestion`, {
    accept,
  });
  return res.data;
};

/** Someone on the team settled one thing they were handling; returns what is still open. */
const markTeamTopicDone = async (conversationId: string, topicId: string): Promise<InboxTeamTopic[]> => {
  const res = await UriHttpClient.getClient().post(
    `/inbox/conversations/${conversationId}/team-topics/${topicId}/done`,
    {}
  );
  return res.data?.team_topics ?? [];
};

const handBack = async (conversationId: string): Promise<void> => {
  await UriHttpClient.getClient().post(`/inbox/conversations/${conversationId}/hand-back`, {});
};

const sendReply = async (
  conversationId: string,
  text: string,
  idempotencyKey: string,
  suggestionId = '',
  pictures: PickedPicture[] = []
): Promise<SendReplyResult> => {
  const r = await UriHttpClient.getClient().post(`/inbox/conversations/${conversationId}/reply`, {
    text,
    idempotency_key: idempotencyKey,
    suggestion_id: suggestionId,
    pictures: pictures.map((p) => (p.upload_id ? { upload_id: p.upload_id } : { item_id: p.item_id, index: p.index })),
  });
  return r.data;
};

/** A photo from the team member's own device, kept so it can be sent in this chat. */
const uploadTeamPhoto = async (conversationId: string, file: File): Promise<PickedPicture> => {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error("That photo couldn't be read."));
    reader.readAsDataURL(file);
  });
  const r = await UriHttpClient.getClient().post(`/inbox/conversations/${conversationId}/photo`, {
    data_url: dataUrl,
    name: file.name,
  });
  return { item_id: '', index: 0, url: r.data.url, name: r.data.name || 'Photo', upload_id: r.data.upload_id };
};

/** Catalog items that have photos, matching `q` first (empty: all, by name). */
const listCatalogPictures = async (q = ''): Promise<CatalogPictureItem[]> => {
  const r = await UriHttpClient.getClient().get('/inbox/catalog-pictures', { params: { q } });
  return r.data?.items ?? [];
};

export type AutomationRuleKind = 'comment' | 'dm' | 'comment_to_dm';

export interface AutomationRule {
  id: string;
  kind: AutomationRuleKind;
  name: string;
  enabled: boolean;
  match: { keywords: string[]; examples: string[]; any: boolean };
  public_reply: string;
  dm: string;
  ad_ids: string[];
  platforms: string[];
  fired_count: number;
  last_fired_at: string | null;
}

export type AutomationRuleInput = Pick<
  AutomationRule,
  'kind' | 'name' | 'enabled' | 'match' | 'public_reply' | 'dm' | 'ad_ids' | 'platforms'
>;

export interface RuleAdCampaign {
  id: string;
  name: string;
  ad_ids: string[];
}

const listRules = async (): Promise<AutomationRule[]> => {
  const r = await UriHttpClient.getClient().get('/inbox/rules');
  return r.data.rules;
};

const listRuleAds = async (): Promise<RuleAdCampaign[]> => {
  const r = await UriHttpClient.getClient().get('/inbox/rules/ads');
  return r.data.campaigns;
};

const createRule = async (rule: AutomationRuleInput): Promise<AutomationRule> => {
  const r = await UriHttpClient.getClient().post('/inbox/rules', rule);
  return r.data.rule;
};

const updateRule = async (id: string, rule: Partial<AutomationRuleInput>): Promise<AutomationRule> => {
  const r = await UriHttpClient.getClient().put(`/inbox/rules/${id}`, rule);
  return r.data.rule;
};

const deleteRule = async (id: string): Promise<void> => {
  await UriHttpClient.getClient().delete(`/inbox/rules/${id}`);
};

/** A conversation rule: an instruction Jane follows while she writes her own reply
 *  ("When someone asks about pricing, explain our plans and invite them to book a demo"). */
export interface ConversationRule {
  id: string;
  text: string;
  enabled: boolean;
  followed_count: number;
  last_followed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface ConversationRuleLimits {
  max: number;
  max_length: number;
}

/** Jane's reply to a sample message with the current rules. Nothing is sent. */
export interface ConversationRulePreview {
  reply: string;
  would_send: boolean;
  held_because: string;
  holding_reply: string;
  followed: { id: string; text: string }[];
  sources: { label: string; approved: boolean }[];
  intent: string;
  confidence: number;
}

const listConversationRules = async (): Promise<{ rules: ConversationRule[]; limits: ConversationRuleLimits }> => {
  const r = await UriHttpClient.getClient().get('/inbox/instructions');
  return { rules: r.data.instructions, limits: r.data.limits };
};

const createConversationRule = async (text: string): Promise<ConversationRule> => {
  const r = await UriHttpClient.getClient().post('/inbox/instructions', { text });
  return r.data.instruction;
};

const updateConversationRule = async (
  id: string,
  change: Partial<Pick<ConversationRule, 'text' | 'enabled'>>
): Promise<ConversationRule> => {
  const r = await UriHttpClient.getClient().put(`/inbox/instructions/${id}`, change);
  return r.data.instruction;
};

const deleteConversationRule = async (id: string): Promise<void> => {
  await UriHttpClient.getClient().delete(`/inbox/instructions/${id}`);
};

const previewConversationRules = async (message: string): Promise<ConversationRulePreview> => {
  const r = await UriHttpClient.getClient().post('/inbox/instructions/preview', { message });
  return r.data;
};

const regenerateSuggestion = async (conversationId: string): Promise<InboxAgentView> => {
  const r = await UriHttpClient.getClient().post(`/inbox/conversations/${conversationId}/suggestion`, {});
  return r.data;
};

const correctClassification = async (
  conversationId: string,
  intent: string,
  urgency?: string
): Promise<InboxAgentView> => {
  const r = await UriHttpClient.getClient().patch(`/inbox/conversations/${conversationId}/classification`, {
    intent,
    urgency,
  });
  return r.data;
};

// Whether the business is inside its own hours right now, and when that next changes (its local time).
export interface InboxHoursNow {
  open: boolean;
  timezone: string;
  now: string;
  changes_at?: string;
  changes_day?: string;
}

const getHoursNow = async (): Promise<{ hoursNow: InboxHoursNow | null; autoReply: boolean }> => {
  const r = await UriHttpClient.getClient().get('/inbox/agent/settings');
  return { hoursNow: r.data.hours_now ?? null, autoReply: Boolean(r.data.settings?.auto_reply_enabled) };
};

export type BusinessSection = 'payments' | 'delivery' | 'orders' | 'returns' | 'contact';
export type PaymentMethodType = 'bank' | 'link' | 'mobile' | 'cash' | 'other';
/** One way the business takes money. Fields depend on the type (see method_types). */
export interface PaymentMethod {
  type: PaymentMethodType;
  preferred?: boolean;
  [field: string]: string | boolean | undefined;
}
export interface BusinessPayments {
  methods: PaymentMethod[];
  note: string;
  /** customers can pay on the checkout page; switched on separately */
  online?: boolean;
}
export type BusinessDetails = { payments: BusinessPayments } & Record<
  Exclude<BusinessSection, 'payments'>,
  Record<string, string>
>;
export interface BusinessDetailsResponse {
  details: BusinessDetails;
  fields: Record<BusinessSection, Record<string, string>>;
  titles: Record<BusinessSection, string>;
  method_types: Record<PaymentMethodType, { title: string; fields: Record<string, string> }>;
  /** false: this person may not change how customers pay (Who can do what) */
  can_change_payments?: boolean;
}
export interface SetupItem {
  key: string;
  title: string;
  done: boolean;
  why: string;
  important: boolean;
  detail: string;
  where: string;
  asked: number;
}
export interface SetupChecklist {
  items: SetupItem[];
  done: number;
  total: number;
  important_missing: string[];
  asked: { section: string; title: string; chats: number }[];
}

/** Payments, delivery, returns, location: what Jane tells customers without asking anyone. */
const getBusinessDetails = async (): Promise<BusinessDetailsResponse> => {
  const r = await UriHttpClient.getClient().get('/inbox/business-details');
  return r.data;
};

const saveBusinessDetails = async (details: Partial<BusinessDetails>): Promise<BusinessDetails> => {
  const r = await UriHttpClient.getClient().put('/inbox/business-details', details);
  return r.data.details;
};

/** The "Get Jane ready" checklist, and what customers asked this week that isn't set up. */
const getSetup = async (): Promise<SetupChecklist> => {
  const r = await UriHttpClient.getClient().get('/inbox/setup');
  return r.data;
};

export interface OverviewData {
  currency: string;
  counts: { open: number; waiting: number; team: number; compliance: number };
  today: { orders: number; money_in: number };
  jane_handled_pct: number | null;
  activity: { days: string[]; conversations: number[]; orders: number[]; revenue: number[] };
  recent_conversations: {
    id: string;
    name: string;
    platform: string;
    excerpt: string;
    at: string | null;
    tag: 'waiting' | 'team' | 'suggestion' | 'handled';
  }[];
  recent_orders: {
    id: string;
    number: string;
    customer: string;
    amount: number;
    currency: string;
    tag: 'paid' | 'delivered' | 'cancelled' | 'open';
    at: string | null;
  }[];
  setup: {
    done: number;
    total: number;
    items: { key: string; title: string; done: boolean; important: boolean }[];
    asked: { section: string; title: string; chats: number }[];
  };
  wallet: { balance: number; currency: string; low: boolean };
  /** The Onebox plan, so the overview can warn when AI replies aren't covered. */
  subscription: {
    status: 'trial' | 'active' | 'expired' | 'none' | 'unknown';
    active: boolean;
    plan: string;
    allowance: number;
    used: number;
    remaining: number;
    ends_at: string | null;
    exhausted: boolean;
    message: string;
  };
}

/** The Messaging Overview: one read for the whole landing page. */
const getOverview = async (): Promise<OverviewData> => {
  const r = await UriHttpClient.getClient().get('/inbox/overview');
  return r.data;
};

const getAgentSettings = async (): Promise<InboxAgentSettings> => {
  const r = await UriHttpClient.getClient().get('/inbox/agent/settings');
  return r.data.settings;
};

const saveAgentSettings = async (settings: InboxAgentSettings): Promise<InboxAgentSettings> => {
  const r = await UriHttpClient.getClient().put('/inbox/agent/settings', settings);
  return r.data.settings;
};

const listKnowledge = async (): Promise<InboxKnowledgeEntry[]> => {
  const r = await UriHttpClient.getClient().get('/inbox/knowledge');
  return r.data?.entries ?? [];
};

const listKnowledgeGaps = async (): Promise<InboxKnowledgeGap[]> => {
  const r = await UriHttpClient.getClient().get('/inbox/knowledge/gaps');
  return r.data?.gaps ?? [];
};

const getSiteKnowledge = async (): Promise<InboxSiteKnowledge> =>
  (await UriHttpClient.getClient().get('/inbox/site-knowledge')).data;

const refreshSiteKnowledge = async (): Promise<InboxSiteKnowledge> =>
  (await UriHttpClient.getClient().post('/inbox/site-knowledge/refresh')).data;

const createKnowledge = async (entry: Omit<InboxKnowledgeEntry, 'id'>): Promise<string> => {
  const r = await UriHttpClient.getClient().post('/inbox/knowledge', entry);
  return r.data.id;
};

const updateKnowledge = async (entry: InboxKnowledgeEntry): Promise<void> => {
  await UriHttpClient.getClient().put(`/inbox/knowledge/${entry.id}`, {
    question: entry.question,
    answer: entry.answer,
    approved: entry.approved,
  });
};

const deleteKnowledge = async (id: string): Promise<void> => {
  await UriHttpClient.getClient().delete(`/inbox/knowledge/${id}`);
};

export interface InboxChannelDTO {
  platform: string;
  name: string;
  external_account_id: string;
  page_id: string;
  connected_at: string | null;
  updated_at: string | null;
  has_token: boolean;
  last_event_at: string | null;
  needs_reconnect?: boolean;
  subscription_ok?: boolean | null;
  subscription_issue?: { code: string; message: string } | null;
}

const listChannels = async (): Promise<InboxChannelDTO[]> => {
  const r = await UriHttpClient.getClient().get('/inbox/channels');
  return r.data?.channels ?? [];
};

const resubscribeChannels = async (): Promise<{
  subscriptions: { page_id: string; subscribed: boolean; issue: { code: string; message: string } | null }[];
}> => {
  const r = await UriHttpClient.getClient().post('/inbox/channels/resubscribe', {});
  return r.data;
};

const beginReplace = async (platform: 'instagram' | 'facebook'): Promise<{ replacing: string[] }> => {
  const r = await UriHttpClient.getClient().post('/inbox/channels/replace/begin', { platform });
  return r.data;
};

const finishReplace = async (platform: 'instagram' | 'facebook'): Promise<{ replaced: string[] }> => {
  const r = await UriHttpClient.getClient().post('/inbox/channels/replace/finish', { platform });
  return r.data;
};

/** Stop this workspace's Onebox receiving a platform's messages. */
const unlinkChannel = async (platform: 'instagram' | 'facebook' | 'whatsapp'): Promise<{ removed: number }> => {
  const r = await UriHttpClient.getClient().delete('/inbox/channels', { params: { platform } });
  return r.data;
};

const linkChannels = async (): Promise<{ linked: number }> => {
  const r = await UriHttpClient.getClient().post('/inbox/channels/link', {});
  return r.data;
};

export interface WhatsAppTemplate {
  name: string;
  language: string;
  category: string;
  body: string;
  variables: number;
}

const whatsappConfig = async (): Promise<{
  app_id: string;
  config_id: string;
  graph_version: string;
  available: boolean;
}> => (await UriHttpClient.getClient().get('/inbox/whatsapp/config')).data;

const connectWhatsApp = async (
  body: Record<string, unknown>
): Promise<{ connected: { name: string; display_phone_number: string; external_account_id: string } }> =>
  (await UriHttpClient.getClient().post('/inbox/whatsapp/connect', body)).data;

export type WhatsAppStatusLine = { level: 'ok' | 'warn' | 'bad'; text: string };
export type WhatsAppNumber = {
  external_account_id: string;
  name: string;
  display_phone_number: string;
  coexistence: boolean;
  connected_at: string | null;
  last_customer_message_at: string | null;
  needs_reconnect: boolean;
  status: WhatsAppStatusLine[];
};

const whatsappNumbers = async (): Promise<WhatsAppNumber[]> =>
  (await UriHttpClient.getClient().get('/inbox/whatsapp/numbers')).data?.numbers ?? [];

/** Has the phone shared who the owner already knows? Only numbers kept in the WhatsApp Business app. */
export type WhatsAppContacts = {
  external_account_id: string;
  name: string;
  display_phone_number: string;
  state: 'shared' | 'waiting' | 'missing';
  known: number;
  problem: string;
};

const whatsappContacts = async (): Promise<WhatsAppContacts[]> =>
  (await UriHttpClient.getClient().get('/inbox/whatsapp/contacts')).data?.numbers ?? [];

const syncWhatsappContacts = async (
  phoneNumberId: string
): Promise<WhatsAppContacts & { ok: boolean; message: string }> =>
  (await UriHttpClient.getClient().post(`/inbox/whatsapp/contacts/${encodeURIComponent(phoneNumberId)}/sync`)).data;

const whatsappTemplates = async (conversationId: string): Promise<WhatsAppTemplate[]> =>
  (await UriHttpClient.getClient().get(`/inbox/conversations/${conversationId}/whatsapp-templates`)).data?.templates ??
  [];

const sendWhatsAppTemplate = async (
  conversationId: string,
  name: string,
  language: string,
  params: string[]
): Promise<{ delivery: string; failure_reason: string }> =>
  (
    await UriHttpClient.getClient().post(`/inbox/conversations/${conversationId}/whatsapp-template`, {
      name,
      language,
      params,
    })
  ).data;

export interface OneboxUsage {
  plan_id: string;
  plan_name: string;
  status: 'trial' | 'active' | 'expired';
  allowance: number;
  used: number;
  remaining: number;
  percent_used: number;
  period_start: string;
  period_end: string;
  warning: boolean;
  exhausted: boolean;
  message_cap: number;
  queued_plan: string | null;
  conversations: number;
  at_message_cap: number;
  median_messages: number;
  average_messages: number;
}

export interface OneboxPlan {
  plan_id: string;
  name: string;
  price_ngn: number;
  conversations: number;
}

const oneboxUsage = async (): Promise<{ usage: OneboxUsage; plans: OneboxPlan[]; can_manage: boolean }> =>
  (await UriHttpClient.getClient().get('/inbox/onebox/usage')).data;

const oneboxSubscribe = async (planId: string): Promise<{ payment_url: string; transaction_ref: string }> =>
  (await UriHttpClient.getClient().post('/inbox/onebox/subscribe', { plan_id: planId })).data;

// ── Desk: what the team does to a conversation (saved per brand) ────────────
export type DeskStatus = 'open' | 'pending' | 'resolved';
export type LeadStage = '' | 'new' | 'qualified' | 'won' | 'lost';

export interface DeskView {
  status: DeskStatus;
  assignee_id: string;
  starred: boolean;
  tags: string[];
  queue: string;
  lead_stage: LeadStage;
  lead_value: number | null;
  lead_interest: string;
  notes_count: number;
}

export interface DeskNote {
  id: string;
  text: string;
  author_id: string;
  author_name: string;
  at: string;
}

export type DeskChange = Partial<
  Pick<DeskView, 'status' | 'queue' | 'assignee_id' | 'starred' | 'tags' | 'lead_stage' | 'lead_interest'> & {
    lead_value: number | string | null;
  }
>;

export type QuickReplyButtonKind = 'link' | 'book' | 'buy' | 'learn_more';
export interface QuickReplyButton {
  label: string;
  kind: QuickReplyButtonKind;
  url: string;
}
export interface QuickReply {
  id: string;
  title: string;
  text: string;
  shortcut: string;
  category: string;
  buttons: QuickReplyButton[];
  uses: number;
}
export interface DeskPrefs {
  quick_replies: QuickReply[];
  categories: string[];
  tag_presets: string[];
  label_rules: LabelRule[];
  jane_replies_to: JaneRepliesTo;
}
/** Whether Jane may reply in chats with this label. */
export interface LabelRule {
  label: string;
  jane: boolean;
}
export type JaneRepliesTo = 'everyone' | 'new_people' | 'ads_only';
/** Someone the business can label without typing a number: a WhatsApp chat in Onebox, or a phone contact. */
export interface PersonToPick {
  phone: string;
  name: string;
  label: string;
  tags: string[];
  chatted_here: boolean;
  in_phone: boolean;
  last_at: string | null;
}

export interface KnownPerson {
  phone: string;
  name: string;
  label: string;
}

export interface AudiencePerson {
  contact_id: string;
  platform: string;
  name: string;
  avatar_url: string;
  conversations: number;
  conversation_ids: string[];
  last_activity_at: string | null;
  first_seen_at: string | null;
  tags: string[];
  stage: 'contact' | 'lead' | 'customer';
  lead_value: number | null;
  from_ad: boolean;
  source: string;
  status: string;
  needs_follow_up: boolean;
}
export type AudienceSegment = 'all' | 'new' | 'leads' | 'customers' | 'ads' | 'follow_up';
export interface AudienceResult {
  people: AudiencePerson[];
  counts: Record<AudienceSegment, number>;
  channels: Record<string, number>;
}
export interface TeamMember {
  user_id: string;
  name: string;
  is_me: boolean;
}

const getDesk = async (conversationId: string): Promise<DeskView & { notes: DeskNote[] }> =>
  (await UriHttpClient.getClient().get(`/inbox/conversations/${conversationId}/desk`)).data;
const updateDesk = async (conversationId: string, change: DeskChange): Promise<DeskView> =>
  (await UriHttpClient.getClient().patch(`/inbox/conversations/${conversationId}/desk`, change)).data;
const addNote = async (conversationId: string, text: string): Promise<DeskNote> =>
  (await UriHttpClient.getClient().post(`/inbox/conversations/${conversationId}/notes`, { text })).data;
const deleteNote = async (conversationId: string, noteId: string): Promise<void> => {
  await UriHttpClient.getClient().delete(`/inbox/conversations/${conversationId}/notes/${noteId}`);
};
const getDeskPrefs = async (): Promise<DeskPrefs> => (await UriHttpClient.getClient().get('/inbox/desk/prefs')).data;
const saveDeskPrefs = async (change: Partial<DeskPrefs>): Promise<DeskPrefs> =>
  (await UriHttpClient.getClient().put('/inbox/desk/prefs', change)).data;
const listPeople = async (): Promise<{ people: KnownPerson[]; phone_contacts: number }> =>
  (await UriHttpClient.getClient().get('/inbox/desk/people')).data;
const addPeople = async (
  people: string,
  label: string,
  picked: { phone: string; name?: string }[] = []
): Promise<{ added: number; people: KnownPerson[] }> =>
  (await UriHttpClient.getClient().post('/inbox/desk/people', { people, label, picked })).data;
const listPeopleToPick = async (q = ''): Promise<{ people: PersonToPick[]; total: number }> =>
  (await UriHttpClient.getClient().get('/inbox/desk/people/candidates', { params: { q } })).data;
const removePerson = async (phone: string): Promise<{ people: KnownPerson[] }> =>
  (await UriHttpClient.getClient().delete(`/inbox/desk/people/${phone}`)).data;
const quickReplyUsed = async (replyId: string): Promise<void> => {
  await UriHttpClient.getClient().post(`/inbox/desk/prefs/quick-replies/${replyId}/used`);
};
const listAudience = async (params: {
  segment?: AudienceSegment;
  q?: string;
  channel?: string;
}): Promise<AudienceResult> => (await UriHttpClient.getClient().get('/inbox/audience', { params })).data;
const listTeam = async (): Promise<TeamMember[]> =>
  (await UriHttpClient.getClient().get('/inbox/team')).data?.members ?? [];

export const InboxService = {
  getDesk,
  updateDesk,
  addNote,
  deleteNote,
  getDeskPrefs,
  saveDeskPrefs,
  listPeople,
  addPeople,
  listPeopleToPick,
  removePerson,
  quickReplyUsed,
  listAudience,
  listTeam,
  oneboxUsage,
  oneboxSubscribe,
  whatsappConfig,
  connectWhatsApp,
  whatsappNumbers,
  whatsappContacts,
  syncWhatsappContacts,
  unlinkChannel,
  whatsappTemplates,
  sendWhatsAppTemplate,
  listConversations,
  listMessages,
  getThread,
  markTeamTopicDone,
  sendReply,
  listCatalogPictures,
  uploadTeamPhoto,
  handBack,
  answerLabelSuggestion,
  regenerateSuggestion,
  correctClassification,
  listRules,
  listRuleAds,
  createRule,
  updateRule,
  deleteRule,
  listConversationRules,
  createConversationRule,
  updateConversationRule,
  deleteConversationRule,
  previewConversationRules,
  getAgentSettings,
  getBusinessDetails,
  saveBusinessDetails,
  getSetup,
  getOverview,
  getHoursNow,
  saveAgentSettings,
  listKnowledge,
  listKnowledgeGaps,
  getSiteKnowledge,
  refreshSiteKnowledge,
  createKnowledge,
  updateKnowledge,
  deleteKnowledge,
  beginReplace,
  finishReplace,
  linkChannels,
  listChannels,
  resubscribeChannels,
};

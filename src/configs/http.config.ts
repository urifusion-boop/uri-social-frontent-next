import axios, { AxiosError, AxiosInstance, AxiosResponse } from 'axios';
import { cleanErrorFields, isTechnical, plainError, validationSentence } from '@/src/utils/plainError';
import { EventBus, EVENTS } from '@/src/services/EventBus';
import { STORE_KEYS } from './store.config';
import { getActiveBrandIdForUser, wipeUserData } from '@/src/utils/userStorage.util';

// Any call that connects, finalizes or disconnects a social account goes to a /connect/ or
// /connections/ path (Facebook, Instagram, TikTok, LinkedIn, X). When one succeeds,
// the connected-accounts tracker (src/hooks/useConnectedAccounts) is told to refresh.
const CONNECTION_CHANGE = /(^|\/)(connect|connections)(\/|$|\?)/;

class UriHttpClient {
  private static client: AxiosInstance;
  private static whatsappAgentClient: AxiosInstance;

  private static getApiBaseUrl(): string {
    // Use NEXT_PUBLIC_URI_API_BASE_URL set by Azure workflow (different per environment)
    const baseUrl = process.env.NEXT_PUBLIC_URI_API_BASE_URL;

    // Fallback to localhost for local development
    const apiUrl = baseUrl || 'http://localhost:9003';

    console.log(`[HTTP] Initializing with API base URL: ${apiUrl}`);
    return apiUrl;
  }

  // whatsapp-agent is a separate service (its own Twilio WhatsApp Business number,
  // own deploy) — everything WhatsApp connect/status/disconnect routes here instead
  // of the main backend. Single production URL, so a hardcoded fallback is fine.
  private static getWhatsAppAgentBaseUrl(): string {
    return process.env.NEXT_PUBLIC_WHATSAPP_AGENT_BASE_URL || 'https://whatsapp.urisocial.com';
  }

  private static attachInterceptors(instance: AxiosInstance): void {
    instance.interceptors.request.use(
      (config) => {
        console.log(`🌐 [HTTP Request] ${config.method?.toUpperCase()} ${config.baseURL}${config.url}`);
        if (config.url?.includes('brand-profile') && config.method === 'post') {
          console.log('📤 [HTTP Request Body - Brand Profile]:', config.data);
        }
        const tokens = this.getStoredTokens();
        if (tokens?.accessToken) {
          config.headers.Authorization = `Bearer ${tokens.accessToken}`;
          console.log(`🔑 [HTTP] Auth token added for ${config.url}`);
        } else {
          console.warn(`⚠️ [HTTP] No access token found for ${config.url}`);
        }
        // Agency Accounts: scope every Jane request to the active brand.
        const activeBrandId = this.getActiveBrandId();
        if (activeBrandId) {
          config.headers['X-Brand-Id'] = activeBrandId;
        }
        return config;
      },
      (error) => {
        console.error('❌ [HTTP Request Error]', error);
        return Promise.reject(error);
      }
    );

    instance.interceptors.response.use(
      (response: AxiosResponse) => {
        console.log(`✅ [HTTP Response] ${response.config.method?.toUpperCase()} ${response.config.url} - Status: ${response.status}`);
        console.log(`📦 [HTTP Response Data]`, response.data);
        const method = response.config.method?.toLowerCase();
        if (method && method !== 'get' && CONNECTION_CHANGE.test(response.config.url ?? '')) {
          EventBus.emit(EVENTS.CONNECTIONS_CHANGED);
        }
        // A "200 but failed" reply and any saved error text (a failed publish, a failed
        // launch) reach the screen as written: technical text becomes a plain sentence.
        const data = response.data as Record<string, unknown> | null;
        if (data && typeof data === 'object') {
          if (data.status === false && typeof data.responseMessage === 'string') {
            data.responseMessage = plainError(data.responseMessage, Number(data.responseCode) || 500);
          }
          cleanErrorFields(data);
        }
        return response;
      },
      (error: AxiosError) => {
        console.error(`❌ [HTTP Response Error] ${error.config?.method?.toUpperCase()} ${error.config?.url}`, error.response?.status, error.response?.data);
        return this.handleErrorResponse(error);
      }
    );
  }

  static initialize() {
    this.client = axios.create({
      baseURL: this.getApiBaseUrl(),
      withCredentials: false,
      headers: {
        'Content-Type': 'application/json',
      },
      validateStatus: (status) => status >= 200 && status < 300,
      timeout: 120000, // 2 minutes - increased for image generation/editing operations
    });
    this.attachInterceptors(this.client);
  }

  static getClient(): AxiosInstance {
    if (!this.client) {
      this.initialize();
    }
    return this.client;
  }

  static getWhatsAppAgentClient(): AxiosInstance {
    if (!this.whatsappAgentClient) {
      this.whatsappAgentClient = axios.create({
        baseURL: this.getWhatsAppAgentBaseUrl(),
        withCredentials: false,
        headers: {
          'Content-Type': 'application/json',
        },
        validateStatus: (status) => status >= 200 && status < 300,
        timeout: 30000,
      });
      this.attachInterceptors(this.whatsappAgentClient);
    }
    return this.whatsappAgentClient;
  }

  private static getStoredTokens() {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEYS.USER_TOKENS) || '{}');
    } catch {
      return {};
    }
  }

  static readonly ACTIVE_BRAND_KEY = '@URI@ACTIVE_BRAND_ID';

  private static getActiveBrandId(): string | null {
    return getActiveBrandIdForUser();
  }

  /**
   * Every error the app shows passes through here, so this is where it becomes readable:
   * the server's message (detail / responseMessage) with technical text swapped for a plain
   * sentence, a validation list as one sentence, an HTML error page or empty body as a
   * sentence for its status. `.message` is set too, so `err.message` reads well.
   */
  private static makeReadable(error: AxiosError) {
    if (!error.response) {
      // No reply: offline, a timeout, the server unreachable. A cancelled request is left alone.
      if (error.code !== 'ERR_CANCELED') error.message = plainError(error.message, 0);
      return;
    }
    const status = error.response.status;
    let data = error.response.data as unknown;
    if (data === undefined || data === null || data === '' || typeof data === 'string') {
      const text = typeof data === 'string' ? data : '';
      data = { detail: text && !isTechnical(text) && text.length < 300 ? text : plainError(text, status) };
      error.response.data = data;
    }
    const d = data as Record<string, unknown>;
    const fromList = validationSentence(d.detail);
    if (fromList) {
      d.detail_list = d.detail;
      d.detail = fromList;
    } else if (typeof d.detail === 'string') {
      d.detail = plainError(d.detail, status);
    } else if (d.detail && typeof d.detail === 'object') {
      const inner = d.detail as Record<string, unknown>;
      for (const key of ['message', 'detail', 'error', 'reason']) {
        if (typeof inner[key] === 'string') inner[key] = plainError(inner[key], status);
      }
    }
    if (typeof d.responseMessage === 'string') d.responseMessage = plainError(d.responseMessage, status);
    cleanErrorFields(d);
    const inner = d.detail && typeof d.detail === 'object' ? (d.detail as Record<string, unknown>) : null;
    const message =
      (typeof d.detail === 'string' && d.detail) ||
      (typeof inner?.message === 'string' && inner.message) ||
      (typeof d.responseMessage === 'string' && d.responseMessage) ||
      plainError('', status);
    Object.defineProperty(error.response, 'message', { value: message, enumerable: false, configurable: true });
  }

  private static async handleErrorResponse(error: AxiosError) {
    this.makeReadable(error);
    if (error.response) {
      // Callers receive the response itself (err.data.detail), but many read
      // it the standard axios way (err.response.data.detail) and so lost the
      // server's message — e.g. "You've previewed a lot today" became "Could
      // not write a preview". Point .response back at itself (non-enumerable,
      // so logging/serialising is unaffected) and both ways work.
      if (!Object.prototype.hasOwnProperty.call(error.response, 'response')) {
        Object.defineProperty(error.response, 'response', { value: error.response, enumerable: false });
      }
      switch (error.response.status) {
        case 401: {
          // A 401 on a JWT-protected endpoint always means the token is
          // missing/invalid/expired — that's true regardless of which
          // endpoint returned it. Scoping this to /auth/ URLs only meant an
          // expired token surfacing on any other endpoint (brand-profile,
          // drafts, etc. — i.e. almost every real-world case, since a stale
          // token is normally discovered on whatever the user does next, not
          // by hitting /auth/ directly) was silently ignored, leaving the
          // user stuck on a dead session instead of being logged out.
          //
          // Live-reported: a connect-account click (/connect/initiate) got a
          // 401 and the user was silently force-logged-out with zero visible
          // feedback — "bounces back, no action, no error at all". Connect
          // endpoints hit a different backend auth path (flexible_auth) that
          // can 401 for reasons unrelated to this browser's own session being
          // dead (e.g. a malformed token shape), so — same as the 403 case
          // right below — don't nuke the session over one; let the caller's
          // own catch block show its real error instead.
          const isConnectEndpoint401 = error.config?.url?.includes('/connect');
          if (!isConnectEndpoint401) {
            this.clearUserData();
            window.dispatchEvent(new CustomEvent('unauthorized'));
          }
          return Promise.reject(error.response);
        }
        case 403:
          // Only clear tokens if it's an authentication issue, not authorization
          // Don't clear on brand-profile 403 as user might not have completed onboarding
          // Don't clear on connect endpoints as these might have other authorization issues
          // Don't clear on notification endpoints as expired tokens are handled by polling
          // Don't clear on custom-guides 403 as it might be plan limit
          // Don't clear on billing endpoints — auth errors here are secondary; auth endpoints are authoritative
          // Don't clear on market-intelligence 403 — a view-only access grant, not an expired session
          const isBrandProfile = error.config?.url?.includes('/brand-profile');
          const isConnectEndpoint = error.config?.url?.includes('/connect');
          const isNotificationEndpoint = error.config?.url?.includes('/notifications');
          const isCustomGuides = error.config?.url?.includes('/custom-guides');
          const isBillingEndpoint = error.config?.url?.includes('/billing');
          const isMarketIntelligence = error.config?.url?.includes('/market-intelligence');
          if (!isBrandProfile && !isConnectEndpoint && !isNotificationEndpoint && !isCustomGuides && !isBillingEndpoint && !isMarketIntelligence) {
            this.clearUserData();
            window.dispatchEvent(new CustomEvent('unauthorized'));
          }
          return Promise.reject(error.response);
        case 404:
          // 404 means resource not found, not authentication failure - don't clear tokens
          // This can happen if Azure Functions proxy isn't deployed properly
          console.warn(`[HTTP] 404 error for ${error.config?.url} - keeping tokens`);
          return Promise.reject(error.response);
        default:
          // Reject all other errors (including 409 Conflict) so they can be caught by try-catch
          return Promise.reject(error.response);
      }
    }
    return Promise.reject(error);
  }

  private static clearUserData() {
    // A forced sign-out leaves nothing of this user behind either, same as the
    // sign-out button (AuthProvider.logoutUser).
    wipeUserData();
    localStorage.removeItem(STORE_KEYS.USER_DETAILS);
    localStorage.removeItem(STORE_KEYS.USER_TOKENS);
  }

  static readonly instantiate = () => new UriHttpClient();
}

export { UriHttpClient };

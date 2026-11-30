// Error text a person can read.
//
// Errors reached the screen exactly as they were raised: Meta's replies with their codes,
// Python's or the browser's own errors ("Network Error", "Cannot read properties of
// undefined"), a server's HTML error page. These rules decide whether a message is
// technical and give the plain sentence for what happened. Messages written for people
// pass through untouched. Same rules as the backend's app/core/plain_errors.py.

const TECHNICAL: RegExp[] = [
  /Traceback \(most recent call last\)/i,
  /File "[^"]+", line \d+/i,
  /\b[A-Z][A-Za-z]+(?:Error|Exception)\b/, // KeyError, OAuthException, TypeError: …
  /NoneType|object has no attribute|not subscriptable|unexpected keyword argument|positional argument/i,
  /invalid literal for|list index out of range|\[Errno -?\d+\]|ObjectId\(|\bE11000\b/i,
  /\b(?:pymongo|botocore|httpx|pydantic)\b/i,
  /\(code=\d+|\bsubcode\b|error_subcode|fbtrace_id|\(#\d+\)/i,
  /Error code: \d{3}|\binsufficient_quota\b|\brate_limit_exceeded\b/i,
  /[{[]\s*['"][A-Za-z_]+['"]\s*:/, // a dict / JSON blob
  /https?:\/\/\S*(?:access_token|graph\.facebook\.com|googleapis\.com|amazonaws\.com|localhost|127\.0\.0\.1)/i,
  /(?:Client|Server) error '\d{3}|\bstatus[_ ]code\b|Request failed with status code|Internal Server Error/i,
  /<!DOCTYPE|<html/i,
  /^'[\w.]+'$/, // a bare KeyError: 'brand_id'
  /^[A-Z]\w+\(.*\)$/, // an exception's repr: ReadTimeout('')
  /\b(?:ReadTimeout|ConnectTimeout|WriteTimeout|PoolTimeout|ConnectError)\b/,
  /Error validating access token|has not authorized application/i,
  // the browser's own
  /^Network Error$|timeout of \d+ms exceeded|Failed to fetch|NetworkError when attempting|^Load failed$/i,
  /Cannot read propert|is not a function|is not defined|Unexpected token|is not valid JSON|\[object Object\]/i,
  /^undefined$|^null$/,
];

export const SERVER_PROBLEM = 'Something went wrong on our side. Please try again; if it keeps happening, contact support.';
export const REQUEST_PROBLEM = "That couldn't be done. Please check the details and try again.";
export const OFFLINE = "We couldn't reach Uri Social. Check your internet connection and try again.";
export const TOO_SLOW = "That's taking longer than expected. Please try again in a moment.";

const KINDS: [RegExp, string][] = [
  [/^Network Error$|Failed to fetch|NetworkError when attempting|^Load failed$/i, OFFLINE],
  [/timeout of \d+ms exceeded/i, TOO_SLOW],
  [
    /insufficient_quota|rate_limit_exceeded|\bopenai\b|Error code: 429|model_not_found|context_length_exceeded/i,
    'Our AI is busy right now. Please try again in a few minutes.',
  ],
  [
    /Error validating access token|session has (?:expired|been invalidated)|has not authorized application|\(code=190\b/i,
    'Your Facebook connection has expired. Reconnect it in Connected Accounts, then try again.',
  ],
  [/invalid_grant|Token has been expired or revoked/i, 'Your Google connection has expired. Reconnect Google, then try again.'],
  [/timed? ?out|ReadTimeout|ConnectTimeout|TimeoutError|deadline exceeded/i, 'That took too long to respond. Please try again.'],
  [
    /ConnectError|Connection (?:refused|reset)|Name or service not known|RemoteProtocolError|getaddrinfo|ENOTFOUND|ECONNRESET/i,
    "We couldn't reach a service we depend on. Please try again in a moment.",
  ],
  [/E11000|DuplicateKeyError/i, 'That already exists.'],
  [
    /graph\.facebook|OAuthException|fbtrace|\(#\d+\)|error_subcode|\bsubcode\b|\bfacebook\b|\binstagram\b/i,
    "Facebook didn't accept the request. Please try again; if it keeps happening, reconnect the account in Connected Accounts or contact support.",
  ],
  [
    /googleads|GoogleAdsFailure|googleapis|PERMISSION_DENIED/i,
    "Google didn't accept the request. Please try again; if it keeps happening, reconnect Google or contact support.",
  ],
  [/tiktok/i, "TikTok didn't accept the request. Please try again; if it keeps happening, contact support."],
  [/paystack|stripe|flutterwave/i, 'The payment service had a problem. Please try again in a few minutes.'],
  [/cloudinary|botocore|NoSuchKey|amazonaws/i, "We couldn't save or load the file. Please try again."],
];

const META_USER_MSG = /error_user_msg['"]?\s*[:=]\s*['"]([^'"]{8,300})['"]/;

export function isTechnical(text: unknown): boolean {
  if (typeof text !== 'string' || !text.trim()) return false;
  return TECHNICAL.some((re) => re.test(text));
}

/** The sentence to show for `text`: unchanged when a person can already read it. */
export function plainError(text: unknown, status = 500): string {
  if (typeof text === 'string' && text.trim() && !isTechnical(text)) return text;
  const raw = typeof text === 'string' ? text : '';
  const said = META_USER_MSG.exec(raw);
  if (said) return `Facebook said: ${said[1].replace(/\.$/, '')}.`;
  for (const [re, sentence] of KINDS) if (re.test(raw)) return sentence;
  // status 0: no reply at all (offline, blocked, the server unreachable).
  return status === 0 ? OFFLINE : status >= 500 ? SERVER_PROBLEM : REQUEST_PROBLEM;
}

/** FastAPI's validation errors ([{loc, msg}, …]) as one sentence. */
export function validationSentence(detail: unknown): string | null {
  if (!Array.isArray(detail) || detail.length === 0) return null;
  const first = detail[0] as { loc?: unknown[]; msg?: string };
  const field = Array.isArray(first?.loc) ? String(first.loc[first.loc.length - 1] ?? '') : '';
  const label = field.replace(/_(ngn|id|url|ids)$/i, '').replace(/_/g, ' ').trim();
  const msg = (first?.msg || '').replace(/^Value error, /i, '');
  if (!msg) return REQUEST_PROBLEM;
  return label && !/^\d+$/.test(label) ? `Please check ${label}: ${msg.charAt(0).toLowerCase()}${msg.slice(1)}.` : `${msg}.`;
}

// Fields that only ever hold an error, never content (a caption, a chat message).
const ERROR_FIELDS = new Set([
  'error',
  'error_message',
  'errorMessage',
  'failure_reason',
  'last_error',
  'last_launch_error',
  'publish_error',
  'render_error',
  'error_detail',
]);

/** Cleans saved error text anywhere in a response, in place. Content fields are left alone. */
export function cleanErrorFields(value: unknown, depth = 0): void {
  if (!value || typeof value !== 'object' || depth > 6) return;
  if (Array.isArray(value)) {
    for (const item of value) cleanErrorFields(item, depth + 1);
    return;
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    const v = obj[key];
    if (typeof v === 'string') {
      if (ERROR_FIELDS.has(key) && isTechnical(v)) obj[key] = plainError(v);
    } else if (v && typeof v === 'object') {
      cleanErrorFields(v, depth + 1);
    }
  }
}

/** Like plainError, but '' stays '' — for `readable(e?.message) || fallback` chains. */
export function readable(text: string | null | undefined): string {
  return text && text.trim() ? plainError(text) : '';
}

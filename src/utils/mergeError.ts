import { plainError } from '@/src/utils/plainError';

/**
 * What to tell the person when merging their clips fails. The server says why in `detail` (a clip that could not be
 * fetched, the video tool failing...); a proxy that cuts off a slow merge answers 502/504 with no reason, and a
 * dropped connection answers nothing at all. Each gets its own sentence, so "it fails sometimes" says how.
 */
export function mergeErrorMessage(error: unknown): string {
  const response = (error as { response?: { status?: number; data?: { detail?: unknown; responseMessage?: unknown } } } | null)
    ?.response;
  const reason = response?.data?.detail ?? response?.data?.responseMessage;
  if (typeof reason === 'string' && reason.trim()) return plainError(reason, response?.status);
  if (!response || response.status === 502 || response.status === 503 || response.status === 504) {
    return 'The merge was cut off before it finished (the connection dropped or it took too long). Your clips are safe: please try again.';
  }
  return 'The video could not be merged. Please try again.';
}

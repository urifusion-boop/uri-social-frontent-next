import { UriHttpClient } from '@/src/configs/http.config';
import { keepInBrowser } from '@/src/utils/keepInBrowser.util';

// Where to send someone to connect Facebook or Instagram.
//
// On a phone with the Facebook app, Meta's sign-in can hand off to the app and come back
// inside Facebook's own browser, where the person isn't signed in to Uri Social, so they
// landed on the login page and the connection was lost. A ticket from the backend, taken
// here while still signed in, travels through Meta and tells the backend whose account
// it is, so the return page (/connect/finish) can complete it in whichever browser it opens.
// If the ticket can't be had, the link is the one used before.
export async function metaConnectUrl(
  platform: 'facebook' | 'instagram' | 'facebook_ads',
  source: string
): Promise<string> {
  const apiBase = process.env.NEXT_PUBLIC_URI_API_BASE_URL?.replace(/\/$/, '') ?? '';
  const flow =
    platform === 'instagram' ? 'instagram-direct' : platform === 'facebook_ads' ? 'facebook-ads' : 'facebook-direct';
  let ticket = '';
  try {
    const res = await UriHttpClient.getClient().post('/social-media/connect/intent', { platform });
    ticket = res.data?.responseData?.intent ?? '';
  } catch {
    // connect without one, as before
  }
  const query = new URLSearchParams({ source, ...(ticket ? { intent: ticket } : {}) });
  return keepInBrowser(`${apiBase}/social-media/connect/${flow}/initiate?${query.toString()}`);
}

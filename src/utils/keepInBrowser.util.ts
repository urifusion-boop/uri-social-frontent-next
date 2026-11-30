// Phones open facebook.com addresses in the Facebook app, which shows its own feed and
// drops the sign-in (or comes back inside its own browser), so the person never finishes
// connecting. They only do that for a navigation the person tapped. So a connect link goes
// first to our own /connect/start page, which then moves on to Meta by itself, untapped:
// Android (App Links, every browser) and iPhone (Universal Links) keep that in the browser.
//
// The previous approach, an Android Chrome intent, covered Chrome and Samsung Internet only.

/** The address to send someone to for a connect URL that leads to Facebook's sign-in. */
export function keepInBrowser(url: string): string {
  if (typeof window === 'undefined') return url;
  return `/connect/start/?to=${encodeURIComponent(url)}`;
}

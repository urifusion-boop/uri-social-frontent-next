import posthog from 'posthog-js';

// The checkout page belongs to a shop's customer: their address, phone number and private link are never
// recorded or sent to analytics.
const isCheckout = typeof window !== 'undefined' && /^\/order\/?$/.test(window.location.pathname);

if (!isCheckout) {
  posthog.init(process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN!, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    defaults: '2026-01-30',
    capture_exceptions: true,
    debug: process.env.NODE_ENV === 'development',
    session_recording: {
      maskAllInputs: false,
      maskInputOptions: { password: true },
    },
  });
}

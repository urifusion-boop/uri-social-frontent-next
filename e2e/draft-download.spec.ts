/**
 * A saved video can be downloaded from its draft's detail screen.
 *
 * On a phone the video player's own download button is not reachable and a long-press does nothing, and the detail
 * screen (unlike the draft card) had no download control of its own. It now has a Download button that asks the
 * backend for a presigned attachment URL and opens it, so the browser saves the file instead of playing it.
 *
 * Local dev server, auth faked, every backend call mocked:
 *
 *     npm run dev
 *     npx playwright test e2e/draft-download.spec.ts --project=chromium --project=mobile
 */
import { test, expect, type Page } from '@playwright/test';

const ok = (responseData: object) => ({
  json: { status: true, responseCode: 200, responseMessage: 'ok', responseData },
});

const VIDEO = 'https://fake-cdn.test/clip.mp4';
const DRAFT = {
  id: 'd_video_1234',
  draft_id: 'd_video_1234',
  platform: 'instagram',
  content: 'Banana bread fresh from the oven',
  video_url: VIDEO,
  status: 'draft',
  created_at: '2026-11-01T10:00:00',
};
const NOTHING = { id: 'd_text', draft_id: 'd_text', platform: 'instagram', content: 'Just words', status: 'draft',
  created_at: '2026-11-01T09:00:00' };

// Reaching the library uses the desktop sidebar; the phone layout has a different bottom navigation.
test.skip(({ isMobile }) => isMobile, 'desktop navigation');

async function open(page: Page, drafts: object[], downloadUrl: (asked: URL) => string) {
  const asked: URL[] = [];
  await page.addInitScript(() => {
    localStorage.setItem('@URI@AUTHENTICATED', 'true');
    localStorage.setItem('@URI@USER_TOKENS', JSON.stringify({ accessToken: 'test', refreshToken: 'test' }));
    localStorage.setItem(
      '@URI@USER_DETAILS',
      JSON.stringify({ userId: 'u_test', email: 'test@uri', firstName: 'Test' })
    );
    localStorage.setItem('@URI@ACTIVE_BRAND_ID', 'brnd_personal_u_test');
  });
  await page.route(/\/social-media\//, async (route) => {
    if (!['fetch', 'xhr'].includes(route.request().resourceType())) return route.continue();
    const url = new URL(route.request().url());
    const path = url.pathname;
    if (path.endsWith('/download-url')) {
      asked.push(url);
      return route.fulfill(ok({ url: downloadUrl(url) }));
    }
    if (path.includes('brand-profile')) return route.fulfill(ok({ brand_name: 'E2E', onboarding_completed: true }));
    if (path.endsWith('/content-calendar')) return route.fulfill(ok({ drafts }));
    if (path.endsWith('/scheduled')) return route.fulfill(ok({ scheduled_drafts: [] }));
    if (path.endsWith('/video-drafts')) return route.fulfill(ok([]));
    if (path.endsWith('/connections')) {
      return route.fulfill(ok({ connections: {}, connected_platforms: ['instagram'], total_connections: 1 }));
    }
    return route.fulfill(ok({}));
  });
  await page.route('https://fake-cdn.test/**', (route) => route.fulfill({ status: 200, body: 'x' }));

  await page.goto('/workspace/');
  await page.getByText('Content Studio', { exact: true }).click();
  await page.getByRole('button', { name: 'Content Library' }).click();
  return asked;
}

test('the detail screen of a saved video has a Download button that saves the file', async ({ page }) => {
  const signed = 'https://fake-cdn.test/signed/Uri-Video-d_video_.mp4?sig=1';
  const asked = await open(page, [DRAFT], () => signed);
  // registered after open(): the last matching route wins, and open() mocks the whole fake CDN
  await page.route(signed, (route) =>
    route.fulfill({ status: 200, body: 'video-bytes', headers: { 'content-disposition': 'attachment; filename="Uri-Video-d_video_.mp4"' } })
  );

  await page.getByText('Banana bread').first().click();
  const button = page.getByTestId('draft-download');
  await expect(button).toBeVisible();

  const [download] = await Promise.all([page.waitForEvent('download'), button.click()]);
  expect(download.suggestedFilename()).toBe('Uri-Video-d_video_.mp4');
  expect(asked).toHaveLength(1);
  expect(asked[0].searchParams.get('url')).toBe(VIDEO);              // the video itself is what gets signed
  expect(asked[0].searchParams.get('filename')).toContain('Uri-Video-d_video_');
});

test('if the download link cannot be prepared the user is told, and nothing is opened', async ({ page }) => {
  // the backend call failing makes the service hand back the plain video URL, which would play instead of save
  const asked = await open(page, [DRAFT], () => VIDEO);
  await page.getByText('Banana bread').first().click();
  await page.getByTestId('draft-download').click();

  await expect(page.getByText("Couldn't prepare the download")).toBeVisible();
  expect(asked).toHaveLength(1);
  expect(new URL(page.url()).hostname).not.toBe('fake-cdn.test');   // still in the app
});

test('a draft with no video has no Download button', async ({ page }) => {
  await open(page, [NOTHING], () => VIDEO);
  await page.getByText('Just words').first().click();
  await expect(page.getByRole('button', { name: 'Schedule' })).toBeVisible();   // the detail screen is open
  await expect(page.getByTestId('draft-download')).toHaveCount(0);
});

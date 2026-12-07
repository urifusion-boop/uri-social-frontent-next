/**
 * Playwright e2e — every option on the Creative step can feed a TikTok campaign, which runs a video
 * or a carousel of 2+ photos. Auth and API are faked, so nothing is generated or spent:
 *
 *     npm run dev
 *     npx playwright test e2e/tiktok-creative-options.spec.ts --project=chromium
 */
import { test, expect, Page } from '@playwright/test';

const PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const photo = (n: number) => `${PIXEL}#${n}`;
const VIDEO = 'https://cdn.example.test/published.mp4';
const ok = (responseData: unknown) => ({ json: { status: true, responseData } });

async function setup(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('@URI@AUTHENTICATED', 'true');
    localStorage.setItem('@URI@USER_TOKENS', JSON.stringify({ accessToken: 'test', refreshToken: 'test' }));
    localStorage.setItem('@URI@USER_DETAILS', JSON.stringify({ userId: 'u_test', email: 'test@uri', firstName: 'T' }));
    localStorage.setItem('@URI@ACTIVE_BRAND_ID', 'brnd_personal_u_test');
  });
  const planBodies: Record<string, unknown>[] = [];
  const previewBodies: Record<string, unknown>[] = [];
  await page.route(/\/social-media\//, (route) => {
    if (!['fetch', 'xhr'].includes(route.request().resourceType())) return route.continue();
    const path = new URL(route.request().url()).pathname;
    // Onboarded, or the app sends this fake user to brand setup instead of the wizard.
    if (path.endsWith('/brand-profile'))
      return route.fulfill(ok({ brand_name: 'Magen', industry: 'Fashion', onboarding_completed: true }));
    if (path.endsWith('/video-drafts')) return route.fulfill(ok([]));
    if (path.endsWith('/content-calendar')) {
      return route.fulfill(
        ok({
          drafts: [
            { id: 'p1', platform: 'tiktok', status: 'published', content: 'Our new bags', video_url: VIDEO },
            { id: 'p2', platform: 'instagram', status: 'published', content: 'Not TikTok', video_url: VIDEO },
          ],
        })
      );
    }
    return route.fulfill(ok({}));
  });
  await page.route(/\/jane-ads\//, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/objectives')) {
      return route.fulfill({
        json: {
          objectives: [{ value: 'engagement', label: 'Engagement', blurb: 'Get people messaging you.', caveat: '' }],
        },
      });
    }
    if (path.endsWith('/creative/drafts')) {
      return route.fulfill({
        json: {
          drafts: [1, 2].map((n) => ({
            draft_id: `d${n}`,
            platform: 'instagram',
            content: '',
            image_url: photo(n),
            created_at: `2026-12-0${n}`,
          })),
        },
      });
    }
    const preview = {
      id: 'prev1',
      count: 3,
      status: 'done',
      error: '',
      results: [3, 4, 5].map((n) => ({ image_url: photo(n), headline: `Ad ${n}`, primary_text: 'Hi', angle: '' })),
    };
    if (path.endsWith('/ad-previews')) {
      previewBodies.push(route.request().postDataJSON());
      return route.fulfill({ json: preview });
    }
    if (path.endsWith('/ad-previews/prev1')) return route.fulfill({ json: preview });
    if (path.includes('/plan-from-message')) {
      planBodies.push(route.request().postDataJSON());
      return route.fulfill({ json: { stage: 'tiktok_needs_video', question: 'stub' } });
    }
    if (path.endsWith('/wizard-drafts')) return route.fulfill({ json: { drafts: [] } });
    if (path.endsWith('/meta/campaigns')) return route.fulfill({ json: { campaigns: [] } });
    if (path.endsWith('/admin/access')) return route.fulfill({ json: { allowed: false } });
    return route.fulfill({ json: { ok: true, formats: [], options: [] } });
  });
  return { planBodies, previewBodies };
}

const next = (page: Page) => page.getByRole('button', { name: 'Next →' });

async function toCreativeStep(page: Page) {
  await page.goto('/workspace/?tab=campaign-wizard');
  await page.getByRole('button', { name: '+ New Campaign' }).first().click();
  await page.getByText('Receive WhatsApp enquiries', { exact: true }).click();
  await next(page).click();
  await page.getByText('TikTok', { exact: true }).first().click();
  await next(page).click();
  await page.getByPlaceholder(/custom birthday cakes/).fill('Handbags for working women');
  await page.getByPlaceholder('e.g. Lekki, Lagos').fill('Lagos');
  await next(page).click();
  await page.getByPlaceholder('e.g. 15000').fill('62000');
  await next(page).click();
  await expect(page.getByText("How should this ad's image or video come together?")).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 1000 });
});

test('no option is blocked for TikTok, and Next waits for a video or 2+ photos', async ({ page }) => {
  await setup(page);
  await toCreativeStep(page);
  for (const title of [
    'Let Jane generate it',
    'Upload my own',
    "Use a post you've already published",
    'Use a past draft',
  ]) {
    await expect(page.getByRole('button', { name: new RegExp(`^${title}`) })).toBeEnabled();
  }
  await expect(page.getByText(/this one can’t run there/)).toHaveCount(0);
  await expect(next(page)).toBeDisabled();
});

test('past drafts: one photo is not enough, two make a carousel in the order ticked', async ({ page }) => {
  const { planBodies } = await setup(page);
  await toCreativeStep(page);
  await page.getByRole('button', { name: /^Use a past draft/ }).click();
  await page.getByRole('button', { name: 'Add photo draft from 2026-12-02' }).click();
  await expect(next(page)).toBeDisabled();
  await expect(page.getByText(/Add at least one more photo/)).toBeVisible();
  await page.getByRole('button', { name: 'Add photo draft from 2026-12-01' }).click();
  await next(page).click();
  await expect.poll(() => planBodies.length).toBeGreaterThan(0);
  expect(planBodies[0].creative_source).toBe('upload');
  expect(planBodies[0].carousel_image_urls).toEqual([photo(2), photo(1)]);
});

test('a published TikTok post runs its own video; other platforms are not listed', async ({ page }) => {
  const { planBodies } = await setup(page);
  await toCreativeStep(page);
  await page.getByRole('button', { name: /^Use a post you've already published/ }).click();
  await expect(page.getByRole('button', { name: 'Use post: Not TikTok' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Use post: Our new bags' }).click();
  await next(page).click();
  await expect.poll(() => planBodies.length).toBeGreaterThan(0);
  expect(planBodies[0].creative_source).toBe('upload');
  expect(planBodies[0].is_video).toBe(true);
  expect(planBodies[0].reference_image_url).toBe(VIDEO);
});

test('Jane generates the carousel: made on the Ads step for TikTok, then planned from those photos', async ({
  page,
}) => {
  const { planBodies, previewBodies } = await setup(page);
  await toCreativeStep(page);
  await page.getByRole('button', { name: /^Let Jane generate it/ }).click();
  await expect(page.getByText('3 credits')).toBeVisible();
  await next(page).click(); // Style
  await next(page).click(); // Ads
  await expect(page.getByText('3 ready')).toBeVisible();
  expect(previewBodies[0].platform).toBe('tiktok');
  await next(page).click();
  await expect.poll(() => planBodies.length).toBeGreaterThan(0);
  expect(planBodies[0].creative_source).toBe('preview');
  expect(planBodies[0].preview_id).toBe('prev1');
  expect(planBodies[0].carousel_image_urls).toEqual([photo(3), photo(4), photo(5)]);
});

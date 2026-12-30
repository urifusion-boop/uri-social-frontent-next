/**
 * Merging a finished video's clips. The merge runs in the background on the server: the page starts it, then asks
 * how it is going until it is done or has failed. When it fails, the person sees the server's reason, not a
 * generic "Something went wrong".
 *
 * Local dev server, auth faked, every backend call mocked (nothing unmocked reaches a real API). The finished,
 * unmerged video job is seeded through the screen's own saved-session slot, so no clips are generated.
 */
import { test, expect, Page, Route } from '@playwright/test';

const STORYBOARD = {
  total_duration_seconds: 10,
  target_platform: 'instagram_reels',
  aspect_ratio: '9:16',
  creative_direction: 'A calm, bright morning.',
  video_style: 'clean_commercial',
  scenes: [1, 2].map((n) => ({
    scene_number: n,
    duration_seconds: 5,
    shot_type: 'medium',
    motion: 'slow push in',
    video_prompt: `Scene ${n}`,
    reference_image_index: 0,
    text_overlay: null,
    dialogue: null,
  })),
};

const ok = (responseData: object) => ({
  json: { status: true, responseCode: 200, responseMessage: 'ok', responseData },
});

const merge = (status: string, extra: object = {}) =>
  ok({ status, merged_video_url: null, error: null, use_logo: true, ...extra });

type Mocks = {
  start?: (route: Route) => Promise<void>;
  statuses?: object[];
  legacy?: (route: Route) => Promise<void>;
};

async function setup(page: Page, mocks: Mocks) {
  const calls = { start: [] as unknown[], status: 0, legacy: 0 };
  await page.addInitScript(
    (session) => {
      // The screen keeps its session per signed-in user, read from the token, so the fake token names a user.
      const token = `x.${btoa(JSON.stringify({ claims: { userId: 'u_test' } }))}.y`;
      localStorage.setItem('@URI@AUTHENTICATED', 'true');
      localStorage.setItem('@URI@USER_TOKENS', JSON.stringify({ accessToken: token, refreshToken: 'test' }));
      localStorage.setItem(
        '@URI@USER_DETAILS',
        JSON.stringify({ userId: 'u_test', email: 'test@uri', firstName: 'Test' })
      );
      localStorage.setItem('@URI@ACTIVE_BRAND_ID', 'brnd_personal_u_test');
      localStorage.setItem('@URI@BROWSER_OWNER', 'u_test'); // else the app wipes "another user's" saved data
      localStorage.setItem('@URI@U@u_test@uri:dvg:session', JSON.stringify(session));
    },
    {
      storyboard: STORYBOARD,
      platform: 'instagram_reels',
      duration: 10,
      selectedOutcome: 'quick_video',
      selectedVoice: 'Sarah',
      storyboardJobId: null,
      frameJobId: null,
      frameMap: { 1: 'https://fake-cdn.test/f1.png', 2: 'https://fake-cdn.test/f2.png' },
      videoJob: {
        job_id: 'J1',
        status: 'complete',
        outcome: 'quick_video',
        model: 'm',
        total_scenes: 2,
        current_scene: 2,
        error: null,
        clips: [1, 2].map((n) => ({
          scene_number: n,
          duration_seconds: 5,
          shot_type: 'medium',
          motion: 'x',
          text_overlay: null,
          video_prompt: 'x',
          video_url: `https://fake-cdn.test/c${n}.mp4`,
          cost_usd: 0.2,
          routed_model: 'minimax/h3-max-turbo/image-to-video',
          fallback_used: false,
        })),
      },
      mergedUrl: '',
      draftCaption: '',
    }
  );
  // Registered first so every route below wins over it: an unmocked call must not reach the real API, whose 403 for
  // the fake token would sign the page out.
  await page.route(/^https?:\/\/(?!localhost)[^/]*urisocial\.com\//, (r) =>
    r.fulfill({ status: 404, json: { detail: 'Not mocked' } })
  );
  await page.route('**/brand-profile**', (r) => r.fulfill(ok({ brand_name: 'Test', onboarding_completed: true })));
  await page.route('**/connections', (r) =>
    r.fulfill(ok({ connections: {}, connected_platforms: [], total_connections: 0 }))
  );
  await page.route('**/storyboard-quote', (r) => r.fulfill(ok({ billing: 'off' })));
  await page.route('**/video-quote', (r) => r.fulfill(ok({ billing: 'off' })));
  await page.route('**/generate-video-caption', (r) => r.fulfill(ok({ caption: 'A caption' })));
  await page.route('**/merge-video-job/J1', async (r) => {
    if (r.request().method() === 'POST') {
      calls.legacy += 1;
      if (mocks.legacy) return mocks.legacy(r);
      return r.fulfill({ status: 500, json: { detail: 'The old merge should not be used' } });
    }
    const statuses = mocks.statuses ?? [];
    const next = statuses[Math.min(calls.status, statuses.length - 1)] ?? merge('none').json.responseData;
    calls.status += 1;
    return r.fulfill(ok(next));
  });
  await page.route('**/merge-video-job/J1/start', async (r) => {
    calls.start.push(r.request().postDataJSON());
    if (mocks.start) return mocks.start(r);
    return r.fulfill(merge('running'));
  });
  await page.goto('/workspace/');
  await page.getByText('Content Studio', { exact: true }).click();
  await page
    .locator('button', { hasText: /🎬\s*Video/ })
    .first()
    .click();
  await page
    .getByRole('button', { name: /🎬 Generate Videos$/ })
    .first()
    .click();
  return calls;
}

const running = { status: 'running', merged_video_url: null, error: null, use_logo: true };

test.describe('Merging a finished video', () => {
  test('the merge runs in the background and the finished video appears', async ({ page }) => {
    const calls = await setup(page, {
      statuses: [running, { ...running, status: 'done', merged_video_url: 'https://fake-cdn.test/merged.mp4' }],
    });
    await page.getByRole('button', { name: 'Merge Clips into Single Video' }).click();
    await expect(page.getByText('Merging clips…')).toBeVisible();
    await expect(page.getByText('Merged Video', { exact: true })).toBeVisible({ timeout: 20000 });
    await expect(page.locator('video[src="https://fake-cdn.test/merged.mp4"]')).toHaveCount(1);
    expect(calls.start).toHaveLength(1);
    expect(calls.status).toBeGreaterThanOrEqual(2);
    expect(calls.legacy).toBe(0);
  });

  test('a failed merge shows the reason the server gave', async ({ page }) => {
    const reason = 'The video could not be merged: clip 2 could not be downloaded. Please try again.';
    await setup(page, { statuses: [{ ...running, status: 'failed', error: reason }] });
    await page.getByRole('button', { name: 'Merge Clips into Single Video' }).click();
    await expect(page.getByText(reason)).toBeVisible({ timeout: 20000 });
    await expect(page.getByText('Something went wrong during merge.')).toHaveCount(0);
    // It can be tried again.
    await expect(page.getByRole('button', { name: 'Merge Clips into Single Video' })).toBeEnabled();
  });

  test('a merge the server refuses to start shows why', async ({ page }) => {
    await setup(page, {
      start: (r) => r.fulfill({ status: 400, json: { detail: 'No completed clips to merge' } }),
    });
    await page.getByRole('button', { name: 'Merge Clips into Single Video' }).click();
    await expect(page.getByText('No completed clips to merge')).toBeVisible();
    await expect(page.getByText('Something went wrong during merge.')).toHaveCount(0);
  });

  test('a server without the background merge yet still merges the old way', async ({ page }) => {
    const calls = await setup(page, {
      start: (r) => r.fulfill({ status: 404, json: { detail: 'Not Found' } }),
      legacy: (r) => r.fulfill(ok({ merged_video_url: 'https://fake-cdn.test/old-way.mp4' })),
    });
    await page.getByRole('button', { name: 'Merge Clips into Single Video' }).click();
    await expect(page.locator('video[src="https://fake-cdn.test/old-way.mp4"]')).toHaveCount(1, { timeout: 20000 });
    expect(calls.legacy).toBe(1);
  });
});

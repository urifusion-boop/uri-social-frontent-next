/**
 * The Studio tab: quick clips, adverts, saved characters, edit/extend and joining shots.
 * Local dev server, auth faked, every backend call mocked: no video is made and nothing is charged.
 */
import { test, expect, Page } from '@playwright/test';

const ok = (responseData: unknown) => ({
  json: { status: true, responseCode: 200, responseMessage: 'ok', responseData },
});

const OPTIONS = {
  shapes: ['9:16', '1:1', '16:9', '4:3', '3:4'],
  qualities: ['480p', '720p'],
  sounds: ['on', 'no_music', 'off'],
  min_seconds: 3,
  max_seconds: 15,
  max_extend_seconds: 10,
  max_edit_seconds: 15,
  max_references: 10,
  max_joined_clips: 10,
  words_per_second: 2.5,
  ad_styles: [
    { key: 'showcase', name: 'Showcase', hint: 'Beautiful shots of it' },
    { key: 'testimonial', name: 'Testimonial', hint: 'A happy customer' },
  ],
  draw_credits: 1,
};

const clip = (id: string, over: object = {}) => ({
  job_id: id,
  status: 'ready',
  video_url: `https://fake-cdn.test/${id}.mp4`,
  error: null,
  slow: false,
  title: `Clip ${id}`,
  kind: 'clip',
  mode: 'text',
  seconds: 5,
  shape: '9:16',
  use_logo: false,
  created_at: '2026-12-24T10:00:00Z',
  ...over,
});

async function setup(page: Page, { clips = [] as object[], refuseClip = false } = {}) {
  const sent: { path: string; body: Record<string, unknown>; key?: string }[] = [];
  let list = clips;
  let assets: object[] = [];
  await page.addInitScript(() => {
    localStorage.setItem('@URI@AUTHENTICATED', 'true');
    localStorage.setItem('@URI@USER_TOKENS', JSON.stringify({ accessToken: 'test', refreshToken: 'test' }));
    localStorage.setItem(
      '@URI@USER_DETAILS',
      JSON.stringify({ userId: 'u_test', email: 'test@uri', firstName: 'Test' })
    );
    localStorage.setItem('@URI@ACTIVE_BRAND_ID', 'brnd_personal_u_test');
  });
  // Anything not mocked below must not reach the real API: with a fake token it answers 403 and the app signs out.
  await page.route('https://api-social-dev.urisocial.com/**', (r) =>
    r.fulfill({ status: 404, json: { detail: 'Not mocked' } })
  );
  await page.route('**/brand-profile', (r) => r.fulfill(ok({ brand_name: 'Test Brand', onboarding_completed: true })));
  await page.route('**/connections', (r) =>
    r.fulfill(ok({ connections: {}, connected_platforms: [], total_connections: 0 }))
  );
  await page.route('**/video-drafts**', (r) => {
    if (r.request().method() !== 'POST') return r.fulfill(ok([]));
    sent.push({ path: '/video-drafts', body: r.request().postDataJSON() });
    return r.fulfill(
      ok({ id: 'vd_1', media_type: 'video', video_url: 'https://fake-cdn.test/final.mp4', status: 'draft' })
    );
  });
  await page.route('**/video-studio/**', (r) => {
    const request = r.request();
    const path = new URL(request.url()).pathname.split('/video-studio')[1].replace(/\/$/, '');
    if (request.method() === 'GET') {
      if (path === '/options') return r.fulfill(ok(OPTIONS));
      if (path === '/assets') return r.fulfill(ok({ assets }));
      return r.fulfill(ok({ clips: list }));
    }
    if (path === '/upload') {
      // Like the real backend: a request without a multipart part named "file" is refused with FastAPI's 422.
      const type = request.headers()['content-type'] ?? '';
      const raw = request.postDataBuffer()?.toString('latin1') ?? '';
      if (!type.startsWith('multipart/form-data') || !/name="file"; filename="/.test(raw))
        return r.fulfill({
          status: 422,
          json: { detail: [{ type: 'missing', loc: ['body', 'file'], msg: 'Field required', input: null }] },
        });
      return r.fulfill(ok({ kind: 'image', url: 'https://fake-cdn.test/photo.png' }));
    }
    const body = request.postDataJSON();
    sent.push({ path, body, key: request.headers()['idempotency-key'] });
    if (path === '/quote')
      return r.fulfill(ok({ billing: 'on', credits_required: body.seconds * 2, sufficient: true }));
    if (path === '/finish') return r.fulfill(ok({ video_url: 'https://fake-cdn.test/final.mp4' }));
    if (path === '/adverts/plan')
      return r.fulfill(
        ok({
          title: 'Zobo advert',
          scene: 'A cold bottle on a table.',
          spoken_line: 'Taste the zobo today.',
          on_camera: true,
          seconds: 10,
        })
      );
    if (path === '/assets') {
      const asset = {
        id: 'a1',
        kind: body.kind,
        name: body.name,
        description: body.description,
        image_url: 'https://fake-cdn.test/a1.png',
        status: 'ready',
        error: null,
      };
      assets = [asset];
      return r.fulfill(ok(asset));
    }
    if (refuseClip)
      return r.fulfill({
        status: 402,
        json: {
          status: false,
          responseCode: 402,
          responseMessage: 'You need 10 credits and have 2.',
          responseData: {},
        },
      });
    const made = clip('new', { status: 'making', video_url: null, title: 'New clip' });
    list = [made, ...list];
    return r.fulfill(ok(made));
  });
  await page.goto('/workspace/');
  await page.getByText('Content Studio', { exact: true }).click();
  await page
    .locator('button', { hasText: /🎬\s*Video/ })
    .first()
    .click();
  await page.getByRole('button', { name: '🎥 Studio' }).click();
  await expect(page.getByTestId('video-studio')).toBeVisible();
  return { sent, clipsSent: () => sent.filter((s) => s.path === '/clips') };
}

test.describe('Video Studio', () => {
  test('sits beside the two existing video tabs', async ({ page }) => {
    await setup(page);
    await expect(page.getByRole('button', { name: /🎬 Generate Videos$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: '✦ Edit Videos' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test('a quick clip shows its price, is sent once, and appears as being made', async ({ page }) => {
    const { clipsSent } = await setup(page);
    await expect(page.getByRole('button', { name: /Describe it first/ })).toBeDisabled();
    await page.getByLabel('Your idea').fill('A baker pulls bread from the oven');
    await page.getByRole('button', { name: /5s · 9:16 · 720p/ }).click();
    await page.getByLabel('Length').first().selectOption('8');
    const go = page.getByRole('button', { name: /Generate video.*16 credits/ });
    await expect(go).toBeEnabled();
    await go.click();
    await expect(page.getByText('Making your video…', { exact: false })).toBeVisible();
    expect(clipsSent()).toHaveLength(1);
    expect(clipsSent()[0].key).toBeTruthy();
    expect(clipsSent()[0].body).toMatchObject({
      mode: 'text',
      seconds: 8,
      shape: '9:16',
      quality: '720p',
      sound: 'on',
    });
  });

  test('too few credits: says so, offers a top-up, and trying again reuses the same request', async ({ page }) => {
    const { clipsSent } = await setup(page, { refuseClip: true });
    await page.getByLabel('Your idea').fill('A baker');
    const go = page.getByRole('button', { name: /Generate video/ });
    await go.click();
    await expect(page.getByRole('link', { name: 'Top up credits' })).toBeVisible();
    await go.click();
    await expect.poll(() => clipsSent().length).toBe(2);
    expect(clipsSent()[0].key).toBe(clipsSent()[1].key);
  });

  test('a photo needs permission confirmed before it can be used', async ({ page }) => {
    const { clipsSent } = await setup(page);
    await page.getByRole('button', { name: 'Image to video' }).click();
    await expect(page.getByRole('button', { name: /Add a photo first/ })).toBeDisabled();
    await page
      .getByLabel(/Add a photo/)
      .first()
      .setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: Buffer.from('x') });
    await expect(page.getByRole('button', { name: /Confirm you can use/ })).toBeDisabled();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /Generate video/ }).click();
    await expect.poll(() => clipsSent().length).toBe(1);
    expect(clipsSent()[0].body).toMatchObject({
      mode: 'image',
      image_url: 'https://fake-cdn.test/photo.png',
      asset_ids: [],
    });
  });

  test('a new character is saved, picked, and used', async ({ page }) => {
    const { sent, clipsSent } = await setup(page);
    await page.getByRole('button', { name: 'My characters' }).click();
    await page.getByRole('button', { name: 'New character' }).click();
    await page.getByRole('button', { name: 'Describe it', exact: true }).click();
    await page.getByLabel('character name').fill('Amina');
    await page.getByLabel('Describe the character').fill('A student in her 20s');
    await page.getByRole('button', { name: /Create character.*1 credit$/ }).click();
    await expect(page.getByRole('button', { name: 'Use Amina' })).toHaveAttribute('aria-pressed', 'true');
    expect(sent.filter((s) => s.path === '/assets')).toHaveLength(1);
    await page.getByLabel('Your idea').fill('She waves');
    await page.getByRole('button', { name: /Generate video/ }).click();
    await expect.poll(() => clipsSent().length).toBe(1);
    expect(clipsSent()[0].body.asset_ids).toEqual(['a1']);
  });

  test('an advert is written, reviewed, then made', async ({ page }) => {
    const { clipsSent } = await setup(page);
    await page.getByRole('button', { name: 'Advert', exact: true }).click();
    await page.getByRole('button', { name: 'Choose Testimonial' }).click();
    await page.getByLabel('Tell us about it').fill('Sell our zobo for 1500 naira');
    await page.getByRole('button', { name: 'Continue to presenter' }).click();
    await page.getByRole('button', { name: 'Write my script' }).click();
    await expect(page.getByLabel('What we see')).toHaveValue('A cold bottle on a table.');
    expect(clipsSent()).toHaveLength(0);
    await page.getByLabel('Exact words spoken').fill('Order your zobo now.');
    await page.getByRole('button', { name: /Make this advert.*20 credits/ }).click();
    await expect.poll(() => clipsSent().length).toBe(1);
    expect(clipsSent()[0].body).toMatchObject({
      kind: 'advert',
      spoken_line: 'Order your zobo now.',
      on_camera: true,
      seconds: 10,
    });
  });

  test('extend carries on from a finished clip', async ({ page }) => {
    const { clipsSent } = await setup(page, { clips: [clip('one')] });
    await page.getByRole('article', { name: 'Clip one' }).getByRole('button', { name: 'Extend' }).click();
    await page.getByLabel('Your idea').fill('She walks out');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /Extend video.*credits/ }).click();
    await expect.poll(() => clipsSent().length).toBe(1);
    expect(clipsSent()[0].body).toMatchObject({
      mode: 'extend',
      video_url: 'https://fake-cdn.test/one.mp4',
      seconds: 5,
    });
  });

  test('shots are reordered, joined and saved to Drafts', async ({ page }) => {
    const { sent } = await setup(page, { clips: [clip('one'), clip('two')] });
    await page.getByRole('article', { name: 'Clip one' }).getByRole('button', { name: '+ Add shot' }).click();
    await page.getByRole('article', { name: 'Clip two' }).getByRole('button', { name: '+ Add shot' }).click();
    await page.getByRole('button', { name: 'Move shot 2 up' }).click();
    await page.getByRole('button', { name: 'Join and save to Drafts' }).click();
    await expect.poll(() => sent.filter((s) => s.path === '/video-drafts').length).toBe(1);
    expect(sent.find((s) => s.path === '/finish')?.body).toEqual({ job_ids: ['two', 'one'], use_logo: false });
    await expect(page.getByTestId('video-studio')).toHaveCount(0);
  });
});

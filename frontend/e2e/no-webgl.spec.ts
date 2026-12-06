/**
 * Runs in the "chromium-no-webgl" project (Chromium started with --disable-gpu --disable-webgl):
 * the Studio must fall back to server (CPU) rendering and the 3D Studio to its CPU renderer.
 */
import { expect, test } from '@playwright/test';
import { openRoute, seedState } from './helpers';

test('WebGL is really unavailable in this browser', async ({ page }) => {
  await page.goto('/api/health');
  const gl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  });
  expect(gl).toBe(false);
});

test('Studio falls back to CPU rendering on the server', async ({ page }) => {
  await seedState(page, 'en');
  await openRoute(page, '/studio');
  await expect(page.getByTestId('studio-engine')).toHaveText(/CPU · server · WebGL unavailable/);
  const image = page.getByRole('img', { name: 'Computed fractal image' });
  await expect(image).toBeVisible();
  // the image is a server PNG with real content
  const size = await image.evaluate((img: HTMLImageElement) => img.naturalWidth * img.naturalHeight);
  expect(size).toBeGreaterThan(10_000);
});

test('3D Studio shows its CPU fallback', async ({ page }) => {
  // the server sphere tracer is single-threaded and slow on a busy machine
  test.setTimeout(240_000);
  await seedState(page, 'en');
  await openRoute(page, '/studio3d');
  const notice = page.getByRole('alert').filter({ hasText: /WebGL/ });
  await expect(notice).toBeVisible();
  const frame = page.locator('[role="img"] img').first();
  await expect(frame).toBeVisible({ timeout: 180_000 });
  const size = await frame.evaluate((img: HTMLImageElement) => img.naturalWidth * img.naturalHeight);
  expect(size).toBeGreaterThan(10_000);
});

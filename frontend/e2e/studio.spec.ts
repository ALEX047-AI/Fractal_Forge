/** Fractal Studio: zooming really changes the computed image and the view state. */
import { expect, test } from '@playwright/test';
import { openRoute, seedState, trackErrors } from './helpers';

test('zoom in changes the image and the zoom indicator', async ({ page }) => {
  await seedState(page, 'en');
  const errors = trackErrors(page);
  await openRoute(page, '/studio');
  const viewport = page.getByRole('application', { name: /Fractal viewport/ });
  await expect(viewport).toBeVisible();
  const engine = page.getByTestId('studio-engine');
  await expect(engine).toBeVisible();
  // wait for the first finished frame (status chip in the toolbar)
  await expect(page.getByText('ready', { exact: true }).first()).toBeVisible();
  const zoomText = page.locator('footer').getByText(/×$/).first();
  const zoomBefore = await zoomText.textContent();
  const before = await viewport.screenshot();

  await page.getByRole('button', { name: 'Zoom in' }).click();
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(zoomText).not.toHaveText(zoomBefore ?? '');
  await expect(page.getByText('ready', { exact: true }).first()).toBeVisible();
  // the server path shows a transformed preview first; give the final frame time to land
  await page.waitForLoadState('networkidle');
  const after = await viewport.screenshot();

  expect(after.equals(before)).toBe(false);
  expect(await zoomText.textContent()).toMatch(/^4\.00×$/);
  expect(errors).toEqual([]);
});

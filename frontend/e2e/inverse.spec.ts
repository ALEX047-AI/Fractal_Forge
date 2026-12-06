/** Inverse Fractal Design: preset target → parameter search → candidates with IoU → CSV / JSON exports. */
import { expect, test } from '@playwright/test';
import { csvText, openRoute, saveDownload, seedState, trackErrors } from './helpers';

test('preset search finds a candidate and exports CSV and JSON', async ({ page }) => {
  test.setTimeout(240_000);
  await seedState(page, 'en');
  const errors = trackErrors(page);
  await openRoute(page, '/inverse');

  await page.getByRole('button', { name: /Douady rabbit/ }).click();
  const run = page.getByRole('button', { name: 'Find parameters' });
  await expect(run).toBeEnabled();
  await run.click();

  // candidate list entries read "Loss … · IoU 97.3 % · Dice …"
  const candidate = page
    .getByRole('option')
    .filter({ hasText: /IoU\s*\d+(\.\d+)?\s*%/ })
    .first();
  await expect(candidate).toBeVisible({ timeout: 180_000 });
  const iou = /IoU\s*(\d+(?:\.\d+)?)\s*%/.exec((await candidate.textContent()) ?? '');
  expect(iou, 'IoU shown for the best candidate').not.toBeNull();
  // the rabbit is a Julia set of the searched family, so the best match must be close
  expect(Number(iou?.[1])).toBeGreaterThan(80);

  const csvButton = page.getByRole('button', { name: 'CSV', exact: true });
  const [csvDownload] = await Promise.all([page.waitForEvent('download'), csvButton.click()]);
  const csv = csvText((await saveDownload(csvDownload, 'inverse-candidates.csv')).data);
  const header = csv.split(/\r?\n/)[0].split(',');
  expect(header.slice(0, 3)).toEqual(['rank', 'family', 'formula']);
  expect(header).toContain('iou');
  expect(csv.trim().split(/\r?\n/).length).toBeGreaterThan(1);

  const [jsonDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'JSON', exact: true }).click()
  ]);
  const doc = JSON.parse((await saveDownload(jsonDownload, 'inverse-experiment.json')).data.toString('utf8')) as {
    target?: unknown;
    result?: { candidates?: { metrics?: { iou?: number } }[] } | null;
  };
  expect(typeof doc.target).toBe('string');
  expect(doc.result?.candidates?.length).toBeGreaterThan(0);
  expect(doc.result?.candidates?.[0].metrics?.iou).toBeGreaterThan(0.8);

  expect(errors).toEqual([]);
});

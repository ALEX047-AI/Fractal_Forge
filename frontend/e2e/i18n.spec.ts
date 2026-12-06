/**
 * Server messages follow the UI language: requests carry Accept-Language and the backend
 * localises the error text, so switching to English shows the English server error.
 */
import { expect, test } from '@playwright/test';
import { openRoute, seedState, trackErrors } from './helpers';

test('switching to English shows the English server error for an invalid formula', async ({ page }) => {
  await seedState(page, 'ru');
  const errors = trackErrors(page);
  await openRoute(page, '/formula');
  const editor = page.getByRole('textbox', { name: 'Редактор формулы итерации' });
  await editor.fill('z^2 + q');
  await expect(page.getByText('Неизвестная переменная «q»').first()).toBeVisible();

  const english = page.waitForRequest(
    (r) => r.url().endsWith('/api/formula/validate') && r.headers()['accept-language'] === 'en'
  );
  await page.getByRole('combobox', { name: 'Язык' }).selectOption('en');
  await english;
  await expect(page.getByText('Unknown variable “q”').first()).toBeVisible();
  await expect(page.getByText('Неизвестная переменная «q»')).toHaveCount(0);
  // the editor still offers a fix based on the error code, not on the message text
  await expect(page.getByTestId('formula-suggestions')).toBeVisible();

  // every later API call uses the new language as well
  const catalogue = page.waitForRequest((r) => r.url().includes('/api/') && r.headers()['accept-language'] === 'en');
  await page.getByRole('link', { name: 'Research Lab' }).click();
  await catalogue;
  expect(errors).toEqual([]);
});

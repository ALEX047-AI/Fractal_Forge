import { expect, type Download, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

export const ARTIFACTS = path.join(import.meta.dirname, 'artifacts');
fs.mkdirSync(ARTIFACTS, { recursive: true });

export type Lang = 'ru' | 'en';
export type Theme = 'dark' | 'light';

/** Seed the app's local state (language, theme) before the first page script runs. */
export async function seedState(page: Page, lang: Lang = 'en', theme: Theme = 'dark'): Promise<void> {
  await page.addInitScript(
    ([l, th]) => {
      const key = 'fractalforge.v2';
      // only on the first load of the context, so state changed by the test survives reloads
      if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ lang: l, theme: th }));
    },
    [lang, theme] as const
  );
}

/** Collect console errors and uncaught page errors. */
export function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  return errors;
}

/** Open a route and wait until the backend catalogue is loaded and the workspace is rendered. */
export async function openRoute(page: Page, route: string): Promise<void> {
  await page.goto(route);
  await expect(page.locator('header').first()).toBeVisible();
  // The shell shows a gate (loading / backend error) until the catalogue arrives.
  await expect(page.getByTestId('backend-gate')).toHaveCount(0, { timeout: 30_000 });
}

/** Save a download into the artifacts folder and return its bytes. */
export async function saveDownload(download: Download, name?: string): Promise<{ file: string; data: Buffer }> {
  const file = path.join(ARTIFACTS, 'downloads', name ?? download.suggestedFilename());
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await download.saveAs(file);
  return { file, data: fs.readFileSync(file) };
}

export const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Text of a CSV file without the UTF-8 BOM some exports prepend for spreadsheet programs. */
export function csvText(data: Buffer): string {
  return data.toString('utf8').replace(/^\uFEFF/, '');
}

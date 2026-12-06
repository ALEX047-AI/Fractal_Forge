/**
 * Every workspace renders without console errors at the three target resolutions, without
 * horizontal overflow of the shell; a screenshot of each is stored in e2e/artifacts.
 */
import { expect, test } from '@playwright/test';
import path from 'node:path';
import { ARTIFACTS, openRoute, seedState, trackErrors, type Lang, type Theme } from './helpers';

const ROUTES = [
  ['overview', '/'],
  ['studio', '/studio'],
  ['studio3d', '/studio3d'],
  ['formula', '/formula'],
  ['inverse', '/inverse'],
  ['research', '/research'],
  ['discovery', '/discovery'],
  ['animation', '/animation'],
  ['palette', '/palette'],
  ['gallery', '/gallery'],
  ['learning', '/learning'],
  ['settings', '/settings']
] as const;

const SIZES = [
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 }
];

const VARIANTS: { lang: Lang; theme: Theme; sizes: typeof SIZES }[] = [
  { lang: 'ru', theme: 'dark', sizes: SIZES },
  // the second language and theme at the smallest supported size, where overflow shows first
  { lang: 'en', theme: 'light', sizes: [SIZES[2]] }
];

for (const { lang, theme, sizes } of VARIANTS) {
  for (const size of sizes) {
    test(`workspaces render · ${size.width}x${size.height} · ${lang} · ${theme}`, async ({ page }) => {
      // twelve workspaces plus dialogs; Gallery renders every saved thumbnail and Formula Lab may JIT-compile
      test.setTimeout(300_000);
      await page.setViewportSize(size);
      await seedState(page, lang, theme);
      const errors = trackErrors(page);
      for (const [name, route] of ROUTES) {
        await test.step(name, async () => {
          await openRoute(page, route);
          // let lazy chunks, first renders and catalogue-driven panels settle
          await page.waitForLoadState('networkidle');
          const overflow = await page.evaluate(() => ({
            doc: document.documentElement.scrollWidth - window.innerWidth,
            body: document.body.scrollHeight - window.innerHeight
          }));
          expect(overflow.doc, `${name}: horizontal overflow of the page`).toBeLessThanOrEqual(0);
          expect(overflow.body, `${name}: the shell must not scroll vertically`).toBeLessThanOrEqual(0);
          // the shell controls stay reachable at every size
          await expect(page.getByRole('button', { name: lang === 'ru' ? 'Файл' : 'File' })).toBeInViewport();
          await page.screenshot({
            path: path.join(ARTIFACTS, 'workspaces', `${size.width}x${size.height}-${lang}-${theme}-${name}.png`)
          });
          expect(errors, `${name}: console errors`).toEqual([]);
        });
      }

      await test.step('dialogs (Export Center, Project Manager)', async () => {
        const shot = (name: string) =>
          page.screenshot({
            path: path.join(ARTIFACTS, 'workspaces', `${size.width}x${size.height}-${lang}-${theme}-dialog-${name}.png`)
          });
        const ru = lang === 'ru';
        await openRoute(page, '/studio');
        await page
          .getByRole('banner')
          .getByRole('button', { name: ru ? 'Экспорт' : 'Export' })
          .click();
        const exportDialog = page.getByRole('dialog', { name: ru ? 'Экспорт' : 'Export' });
        await expect(exportDialog).toBeVisible();
        // the primary action must be reachable without scrolling the page
        await expect(
          exportDialog.getByRole('button', { name: ru ? 'Рассчитать и скачать' : 'Render and download' })
        ).toBeInViewport();
        await shot('export');
        await page.keyboard.press('Escape');
        await expect(exportDialog).toBeHidden();

        await page.getByRole('button', { name: ru ? 'Файл' : 'File' }).click();
        await expect(page.getByRole('menu')).toBeVisible();
        await shot('file-menu');
        await page.getByRole('menuitem', { name: ru ? 'Открыть проект…' : 'Open project…' }).click();
        const openDialog = page.getByRole('dialog', { name: ru ? 'Открыть проект…' : 'Open project…' });
        await expect(openDialog).toBeVisible();
        await expect(openDialog.getByRole('button', { name: ru ? 'Закрыть' : 'Close' }).last()).toBeInViewport();
        await shot('open-project');
        await page.keyboard.press('Escape');
        await expect(openDialog).toBeHidden();
        expect(errors, 'dialogs: console errors').toEqual([]);
      });
    });
  }
}

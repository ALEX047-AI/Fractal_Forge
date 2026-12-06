/**
 * Project Manager (File menu) and Export Center (export dialog), reached from the shell:
 * save → new → open restores the project; project JSON and a rendered PNG are downloaded.
 */
import { expect, test, type Page } from '@playwright/test';
import { openRoute, PNG_SIGNATURE, saveDownload, seedState, trackErrors } from './helpers';

async function fileMenu(page: Page, item: string | RegExp) {
  await page.getByRole('button', { name: 'File' }).click();
  await page.getByRole('menuitem', { name: item }).click();
}

test('save, create new and reopen a project from the File menu', async ({ page }) => {
  await seedState(page, 'en');
  const errors = trackErrors(page);
  await openRoute(page, '/studio');
  const name = `E2E project ${Date.now()}`;

  await fileMenu(page, /Rename/);
  const renameDialog = page.getByRole('dialog', { name: 'Rename' });
  await expect(renameDialog).toBeVisible();
  await renameDialog.getByRole('textbox').fill(name);
  await renameDialog.getByRole('button', { name: 'Apply' }).click();
  await expect(renameDialog).toBeHidden();

  // zoom so the saved state differs from a new project
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await fileMenu(page, /^Save Ctrl\+S/);
  await expect(page.getByText('Project saved on the server')).toBeVisible();

  await fileMenu(page, /New project/);
  const newDialog = page.getByRole('dialog', { name: 'New project' });
  await newDialog.getByRole('textbox').fill('Scratch');
  await newDialog.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('button', { name: 'Scratch' })).toBeVisible();
  await expect(page.locator('footer').getByText('1.00×')).toBeVisible();

  await fileMenu(page, /Open project/);
  const openDialog = page.getByRole('dialog', { name: /Open project/ });
  const row = openDialog.getByRole('row').filter({ hasText: name });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Open' }).click();
  // the new project is unsaved, so the app asks before discarding it
  await page.getByRole('dialog', { name: 'Unsaved changes' }).getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('button', { name })).toBeVisible();
  await expect(page.locator('footer').getByText('2.00×')).toBeVisible();

  // keyboard: Escape closes the dialog and focus returns to the page
  await fileMenu(page, /Open project/);
  await expect(page.getByRole('dialog', { name: /Open project/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: /Open project/ })).toBeHidden();

  // project download from the File menu is a valid, versioned project file
  const [download] = await Promise.all([page.waitForEvent('download'), fileMenu(page, /Download project/)]);
  const project = JSON.parse((await saveDownload(download, 'project.fractalforge.json')).data.toString('utf8')) as {
    schema_version?: string;
    name?: string;
  };
  expect(project.schema_version).toBe('fractalforge.project.v2');
  expect(project.name).toBe(name);
  expect(errors).toEqual([]);
});

test('export dialog renders a PNG through a background job and downloads it', async ({ page }) => {
  await seedState(page, 'en');
  const errors = trackErrors(page);
  await openRoute(page, '/studio');
  await page.getByRole('banner').getByRole('button', { name: 'Export' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export' });
  await expect(dialog).toBeVisible();
  const width = dialog.getByRole('textbox', { name: /^Width/ });
  const height = dialog.getByRole('textbox', { name: /^Height/ });
  await width.fill('320');
  await width.press('Enter');
  await height.fill('200');
  await height.press('Enter');
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 90_000 }),
    dialog.getByRole('button', { name: 'Render and download' }).click()
  ]);
  const { data } = await saveDownload(download, 'export.png');
  expect(data.subarray(0, 8).equals(PNG_SIGNATURE)).toBe(true);
  // IHDR: width and height are big-endian at bytes 16..23
  expect(data.readUInt32BE(16)).toBe(320);
  expect(data.readUInt32BE(20)).toBe(200);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(errors).toEqual([]);
});

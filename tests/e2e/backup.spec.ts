import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';
import { Adventure } from '../../src/engine/runtime';
import { example } from '../fixtures';

test('offers a portable copy for a long journal and preserves the original game', async ({ page }) => {
  const game = structuredClone(example);
  game.text.flower = '花'.repeat(4096);
  const original = new Adventure(game);
  for (let i = 0; i < 21; i++) original.interact({ verb: 'look', target: 'flower' });
  original.interact({ verb: 'use', item: 'rain', target: 'flower' });
  const save = original.save();
  expect(Buffer.byteLength(save)).toBeGreaterThan(256_000);
  const key = 'wayfarer:glasshouse:v1:auto';
  await page.addInitScript(({ key, save }) => localStorage.setItem(key, save), { key, save });
  await page.goto('/?game=glasshouse');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('Continue adventure');
  const autosave = () => page.evaluate(key => localStorage.getItem(key), key);
  const beforeExport = await autosave();
  expect(beforeExport).toBeTruthy();
  let downloads = 0;
  page.on('download', () => downloads++);
  await click('Export save');
  await expect(page.getByRole('dialog')).toContainText('2 oldest journal entries');
  await click('Close');
  expect(downloads).toBe(0);

  await click('Export save');
  const download = page.waitForEvent('download');
  await click('Download smaller backup');
  const path = await (await download).path();
  if (!path) throw new Error('Missing downloaded backup');
  const bytes = await readFile(path);
  expect(bytes.byteLength).toBeLessThanOrEqual(256_000);
  const restored = new Adventure(game);
  restored.restore(bytes.toString());
  expect(restored.world).toEqual({ ...original.world, log: original.world.log.slice(2) });
  expect(await autosave() === beforeExport).toBe(true);
  await click('Journal');
  await expect(page.locator('.journal > div')).toHaveCount(original.world.log.length);
  await click('Close');

  await page.locator('#import-file').setInputFiles(path);
  await expect(page.locator('#notice')).toHaveText('Save imported.');
  await expect(page.locator('#progress-count')).toHaveText('1 / 1');
});

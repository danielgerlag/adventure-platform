import { expect, test } from '@playwright/test';
import { build } from 'vite';
import { example } from '../fixtures';

declare const Wayfarer: typeof import('../../src/player/mount');

test('embeds without browser storage, retries saves and replaces active players safely', async ({ page }, testInfo) => {
  // Bundle the actual player entry without the standalone catalog or inspector.
  const result = await build({
    configFile: false, logLevel: 'error',
    build: { lib: { entry: 'src/player/mount.ts', name: 'Wayfarer', formats: ['iife'] }, write: false },
  });
  if (!Array.isArray(result) || !result[0]) throw new Error('No player output');
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/embed.html', route => route.fulfill({
    contentType: 'text/html',
    body: '<meta name="viewport" content="width=device-width"><div id="host"></div>',
  }));
  await page.goto('/embed.html');
  for (const file of result[0].output) {
    if (file.type === 'chunk') await page.addScriptTag({ content: file.code });
    else if (file.fileName.endsWith('.css')) await page.addStyleTag({ content: String(file.source) });
  }
  const host = page.locator('#host');
  const click = (name: string) => host.getByRole('button', { name, exact: true }).click();
  await host.evaluate(async (root, game) => {
    if (!(root instanceof HTMLElement)) throw new Error('Missing player host');
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('Blocked storage'); } });
    const resolveAsset = (path: string) => '/nested/adventures/' + path;
    const obsolete = Wayfarer.mountPlayer(root, { game: { ...game, title: 'Stale game' }, resolveAsset });
    let fail = true;
    await Wayfarer.mountPlayer(root, {
      game, resolveAsset,
      onSelection: (target, scene) => { root.dataset.selected = scene + '.' + target; },
      onSave: async snapshot => {
        if (fail) { fail = false; throw new Error('Offline'); }
        root.dataset.save = snapshot;
      },
    });
    (await obsolete)();
  }, example);
  await expect(host.locator('#welcome-title')).toHaveText(example.title);
  await expect(host.locator('#game-picker, #inspector, #export-button')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('embedded.png'), fullPage: true });
  await click('Begin adventure');
  await expect(host.locator('#notice')).toContainText('Offline');
  await click('Retry');
  await expect(host.locator('#autosave-status')).toHaveText('Progress saved');
  await click('Select object');
  await click('Moonflower');
  await expect(host).toHaveAttribute('data-selected', 'garden.flower');
  await click('Inventory');
  await expect(host.locator('.inventory-item img')).toHaveAttribute('src', /nested\/adventures\/art\/rain.svg/);
  await click('Bottled rain');
  await click('Moonflower');
  await expect(host).toHaveAttribute('data-save', /"bloomed":true/);
  await click('Garden gate');
  await host.evaluate(async (root, game) => {
    if (!(root instanceof HTMLElement)) throw new Error('Missing player host');
    await Wayfarer.mountPlayer(root, { game, resolveAsset: path => '/' + path, initialSave: root.dataset.save });
  }, example);
  await click('Continue adventure');
  await expect(host.locator('#autosave-status, .select-object')).toHaveCount(0);
  await expect(host.locator('#progress-count')).toHaveText('1 / 1');
  await page.keyboard.press('h');
  await expect(host.locator('#hotspot-toggle')).toHaveAttribute('aria-pressed', 'true');
  await click('Garden gate');
  await expect(host.locator('#ending')).toBeVisible();
  expect(errors).toEqual([]);
});

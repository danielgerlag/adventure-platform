import { test, expect, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { Buffer } from 'node:buffer';

async function act(page: Page, target: string): Promise<void> {
  await page.getByRole('button', { name: target, exact: true }).click();
  await expect(page.locator('#scene-status')).not.toHaveText('WORKING...');
}
async function selectAction(page: Page, action: string): Promise<void> {
  await act(page, 'Actions');
  await act(page, action);
  await expect(page.locator('#classic-toolbar')).toBeHidden();
  await expect(page.locator('#active-action')).toHaveText(action);
}
async function interact(page: Page, target: string): Promise<void> {
  await selectAction(page, 'Interact');
  await act(page, target);
}
async function use(page: Page, item: string, target: string): Promise<void> {
  await act(page, 'Inventory');
  await act(page, 'Select item');
  await act(page, item);
  await expect(page.locator('#inventory-dialog')).toBeHidden();
  await expect(page.locator('#active-action')).toHaveText(`Use ${item}`);
  await act(page, target);
}
async function expectInventory(page: Page, item: string, owned = true): Promise<void> {
  await act(page, 'Inventory');
  const entry = page.getByRole('dialog', { name: 'Inventory' }).getByRole('button', { name: item, exact: true });
  if (owned) await expect(entry).toBeVisible();
  else await expect(entry).toHaveCount(0);
  await act(page, 'Done');
}
async function begin(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  await page.getByRole('button', { name: 'Begin adventure', exact: true }).click();
  await expect(page.locator('#welcome')).toBeHidden();
}
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', response => { if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`); });
  return errors;
}

test('complete Last Shift, with rule failures, dialogue, saves, and all four scenes', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await begin(page);
  await expect(page.getByRole('heading', { name: 'Dock 07', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('01-dock.png'), fullPage: true });
  await selectAction(page, 'Look');
  await act(page, 'Dock sign');
  await expect(page.locator('#narration')).toContainText("IT'S A LIVING");
  await interact(page, 'Shuttle');
  await expect(page.locator('#narration')).toContainText("won't release");
  await interact(page, 'Equipment locker');
  await expectInventory(page, 'Multitool');
  await use(page, 'Multitool', 'Shuttle');
  await expect(page.locator('#narration')).toContainText('unrelated');
  await act(page, 'Open engine inspector');
  await expect(page.locator('#trace-output')).toContainText('Fallback: fallback.use');
  await act(page, 'Close engine inspector');
  await interact(page, 'Maintenance bay');
  await expect(page.locator('#scene-name')).toHaveText('Maintenance');
  await use(page, 'Multitool', 'Salvage cabinet');
  await expectInventory(page, 'Ceramic fuse');
  await use(page, 'Ceramic fuse', 'Power panel');
  await expectInventory(page, 'Ceramic fuse', false);
  await expect(page.locator('#objectives li').first()).toHaveAttribute('aria-label', 'Restore station power: complete');
  await page.screenshot({ path: testInfo.outputPath('02-maintenance.png'), fullPage: true });
  await act(page, 'Save');
  await interact(page, 'Dock 07');
  await act(page, 'Restore');
  await expect(page.locator('#scene-name')).toHaveText('Maintenance');
  await expect(page.locator('#progress-count')).toHaveText('1 / 3');
  await interact(page, 'Dock 07');
  await interact(page, 'Concourse lift');
  await selectAction(page, 'Talk');
  await act(page, 'PIP-9');
  await expect(page.locator('#dialogue')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Why is everything offline?', exact: true })).toHaveCount(0);
  await act(page, 'Can you authorize my departure?');
  await expect(page.locator('#narration')).toContainText('thermal sensor');
  await expect(page.locator('#dialogue')).toBeHidden();
  await interact(page, 'Tea dispenser');
  await use(page, 'Hot tea', 'PIP-9');
  await expectInventory(page, 'Departure pass');
  await expect(page.locator('#progress-count')).toHaveText('2 / 3');
  await page.screenshot({ path: testInfo.outputPath('03-concourse.png'), fullPage: true });
  await interact(page, 'Observatory');
  await use(page, 'Departure pass', 'Navigation terminal');
  await expect(page.locator('#progress-count')).toHaveText('3 / 3');
  await page.screenshot({ path: testInfo.outputPath('04-observatory.png'), fullPage: true });
  await page.reload();
  await act(page, 'Continue adventure');
  await expect(page.locator('#scene-name')).toHaveText('The Observatory');
  await expect(page.locator('#progress-count')).toHaveText('3 / 3');
  await interact(page, 'Concourse');
  await interact(page, 'Dock lift');
  await interact(page, 'Shuttle');
  await expect(page.getByRole('heading', { name: 'You made it.' })).toBeVisible();
  await expect(page.locator('#ending')).toContainText('Tomorrow can fill out its own forms.');
  await page.screenshot({ path: testInfo.outputPath('05-ending.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('exports, restarts, restores, and imports without accepting corrupt saves', async ({ page }) => {
  const errors = watchErrors(page);
  await begin(page);
  await interact(page, 'Equipment locker');
  await act(page, 'Save');
  const downloadEvent = page.waitForEvent('download');
  await act(page, 'Export save');
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('last-shift-save.json');
  const path = await download.path();
  if (!path) throw new Error('Save download was not persisted.');
  const saved = await readFile(path, 'utf8');
  expect(saved).toContain('"multitool"');
  await act(page, 'Restart adventure');
  await act(page, 'Start over');
  await expectInventory(page, 'Multitool', false);
  await act(page, 'Restore');
  await expect(page.locator('#active-action')).toHaveText('Walk');
  await expectInventory(page, 'Multitool');
  await page.locator('#import-file').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{broken') });
  await expect(page.locator('#notice')).toHaveClass(/error/);
  await expectInventory(page, 'Multitool');
  await page.locator('#import-file').setInputFiles({
    name: 'wrong-game.json', mimeType: 'application/json',
    buffer: Buffer.from(saved.replace('"game":"last-shift"', '"game":"other"')),
  });
  await expect(page.locator('#notice')).toContainText('another game');
  await page.locator('#import-file').setInputFiles({ name: 'valid.json', mimeType: 'application/json', buffer: Buffer.from(saved) });
  await expect(page.locator('#notice')).toHaveText('Save imported.');
  await expect(page.locator('#active-action')).toHaveText('Walk');
  await expectInventory(page, 'Multitool');
  await act(page, 'Journal');
  await expect(page.getByRole('dialog')).toContainText('transferable skills');
  await act(page, 'Close');
  expect(errors).toEqual([]);
});

test('supports keyboard controls, hotspots, and input locking', async ({ page }) => {
  await begin(page);
  await page.keyboard.press('h');
  await expect(page.getByRole('button', { name: 'Hide hotspots', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('l');
  await expect(page.locator('#active-action')).toHaveText('Look');
  await page.keyboard.press('F2');
  await expect(page.getByRole('button', { name: 'Look', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Look', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#classic-toolbar')).toBeHidden();
  await page.getByRole('button', { name: 'Equipment locker', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#narration')).toContainText('orange equipment locker');
  await page.keyboard.press('e');
  await page.getByRole('button', { name: 'Maintenance bay', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Actions', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Inventory', exact: true })).toBeDisabled();
  await expect(page.locator('#scene-name')).toHaveText('Maintenance');
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  await page.keyboard.press('m');
  await expect(page.getByRole('button', { name: 'Enable audio', exact: true })).toBeVisible();
  await act(page, 'Controls & shortcuts');
  await expect(page.getByRole('dialog')).toContainText('Right-click the scene');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(noOverflow).toBe(true);
});

test('reveals the classic bar, cycles custom cursors, and keeps non-Walk background actions still', async ({ page, isMobile }, testInfo) => {
  const errors = watchErrors(page);
  await begin(page);
  const toolbar = page.locator('#classic-toolbar');
  const scene = page.locator('#scene');
  const sceneBounds = await scene.boundingBox();
  if (!sceneBounds) throw new Error('The scene is not visible.');
  const background = { x: sceneBounds.width * .56, y: sceneBounds.height * .92 };
  await expect(page.locator('#active-action')).toHaveText('Walk');
  await expect(toolbar).toBeHidden();
  if (!isMobile) {
    await page.mouse.move(sceneBounds.x + sceneBounds.width / 2, sceneBounds.y + 4);
    await expect(toolbar).toBeVisible();
    await scene.hover({ position: background });
    await expect(toolbar).toBeHidden();
  }
  await act(page, 'Actions');
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', { name: 'Taste', exact: true }).click({ button: 'right' });
  await expect(page.locator('#active-action')).toHaveText('Walk');
  const layout = await toolbar.evaluate(node => {
    const outer = node.getBoundingClientRect();
    return [...node.querySelectorAll('button')].map(button => {
      const bounds = button.getBoundingClientRect();
      return { width: bounds.width, height: bounds.height, fits: bounds.left >= outer.left && bounds.right <= outer.right && bounds.bottom <= outer.bottom };
    });
  });
  expect(layout.every(button => button.width >= 44 && button.height >= 44 && button.fits)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('classic-toolbar.png'), fullPage: true });
  await act(page, 'Actions');
  const cursors = new Set<string>();
  for (const action of ['Walk', 'Look', 'Interact', 'Talk', 'Smell', 'Taste']) {
    await expect(page.locator('#active-action')).toHaveText(action);
    const cursor = await scene.evaluate(node => getComputedStyle(node).cursor);
    expect(cursor).toMatch(/^url\("data:image\/png;base64,/);
    cursors.add(cursor);
    await scene.click({ button: 'right', position: background });
  }
  expect(cursors.size).toBe(6);
  await expect(page.locator('#active-action')).toHaveText('Walk');
  const cursorSize = await scene.evaluate(async node => {
    const cursor = getComputedStyle(node).cursor;
    const source = /url\("([^"]+)"/.exec(cursor)?.[1];
    if (!source) throw new Error('Missing cursor image.');
    const image = new Image();
    image.src = source;
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  });
  expect(cursorSize).toEqual([48, 48]);
  const position = () => page.locator('#state-output').textContent().then(source => {
    if (!source) throw new Error('Missing live state.');
    const state: { position: { x: number; y: number } } = JSON.parse(source);
    return state.position;
  });
  const before = await position();
  await selectAction(page, 'Look');
  await scene.click({ position: background });
  await expect(page.locator('#narration')).toContainText('The last shuttle home waits');
  expect(await position()).toEqual(before);
  await selectAction(page, 'Interact');
  await scene.click({ position: background });
  await expect(page.locator('#narration')).toContainText('Nothing happens');
  expect(await position()).toEqual(before);
  await selectAction(page, 'Walk');
  await scene.click({ position: background });
  await expect(page.locator('#scene-status')).toHaveText('EXPLORING');
  expect(await position()).not.toEqual(before);
  await selectAction(page, 'Smell');
  await act(page, 'Equipment locker');
  await expect(page.locator('#narration')).toContainText('emergency biscuits');
  await selectAction(page, 'Taste');
  await act(page, 'Dock sign');
  await expect(page.locator('#narration')).toContainText('cleaning schedule');
  expect(errors).toEqual([]);
});

test('examines inventory, selects an item cursor, cancels it, and opens classic game controls', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await begin(page);
  await interact(page, 'Equipment locker');
  const handCursor = await page.locator('#scene').evaluate(node => getComputedStyle(node).cursor);
  await page.keyboard.press('i');
  const inventory = page.getByRole('dialog', { name: 'Inventory' });
  await expect(inventory).toBeVisible();
  await act(page, 'Examine item');
  await act(page, 'Multitool');
  await expect(inventory).toBeVisible();
  await expect(inventory).toContainText('Eleven functions');
  await expect(page.locator('#active-action')).toHaveText('Interact');
  await expect(inventory.getByRole('button', { name: 'Multitool', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.screenshot({ path: testInfo.outputPath('classic-inventory.png') });
  await page.keyboard.press('e');
  await act(page, 'Multitool');
  await expect(inventory).toBeHidden();
  await expect(page.locator('#stage')).toBeFocused();
  await expect(page.locator('#active-action')).toHaveText('Use Multitool');
  const itemCursor = await page.locator('#scene').evaluate(node => getComputedStyle(node).cursor);
  expect(itemCursor).toContain('data:image/png;base64,');
  expect(itemCursor).not.toBe(handCursor);
  await act(page, 'Actions');
  await expect(page.getByRole('button', { name: 'Selected item: Multitool', exact: true })).toBeVisible();
  await act(page, 'Actions');
  await page.keyboard.press('Escape');
  await expect(page.locator('#active-action')).toHaveText('Walk');
  await page.keyboard.press('i');
  await expect(inventory.getByRole('button', { name: 'Multitool', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(inventory).toBeHidden();
  await page.keyboard.press('F2');
  await act(page, 'Game controls');
  await expect(page.locator('#classic-toolbar')).toBeHidden();
  await act(page, 'Save game');
  await expect(page.locator('#notice')).toContainText('Game saved');
  await expect(page.locator('#modal')).toBeHidden();
  expect(errors).toEqual([]);
});

test('keeps every classic control visible across phone, tablet, and desktop widths', async ({ page }) => {
  await begin(page);
  await act(page, 'Actions');
  for (const width of [320, 390, 540, 560, 600, 850, 851, 1024, 1199, 1200, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    const layout = await page.locator('#classic-toolbar').evaluate(toolbar => {
      const bounds = toolbar.getBoundingClientRect();
      return {
        noOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        controlsFit: [...toolbar.querySelectorAll('button')].every(button => {
          const control = button.getBoundingClientRect();
          return control.left >= bounds.left && control.right <= bounds.right && control.bottom <= bounds.bottom;
        }),
      };
    });
    expect(layout, `layout at ${width}px`).toEqual({ noOverflow: true, controlsFit: true });
  }
});

test('plays the unrelated Glasshouse example and keeps saves isolated', async ({ page }, testInfo) => {
  const errors = watchErrors(page);
  await begin(page, '/?game=glasshouse');
  await act(page, 'Actions');
  await expect(page.locator('#verbs button')).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Smell', exact: true })).toHaveCount(0);
  await act(page, 'Actions');
  for (const action of ['Look', 'Interact', 'Talk', 'Walk']) {
    await page.locator('#scene').click({ button: 'right', position: { x: 30, y: 30 } });
    await expect(page.locator('#active-action')).toHaveText(action);
  }
  await interact(page, 'Garden gate');
  await expect(page.locator('#narration')).toContainText('asleep');
  await use(page, 'Bottled rain', 'Moonflower');
  await expect(page.locator('#active-action')).toHaveText('Walk');
  await expect(page.getByRole('button', { name: 'Silver petals', exact: true })).toBeVisible();
  await expect(page.locator('#progress-count')).toHaveText('1 / 1');
  await page.screenshot({ path: testInfo.outputPath('glasshouse.png'), fullPage: true });
  await interact(page, 'Garden gate');
  await expect(page.getByRole('heading', { name: 'You made it.' })).toBeVisible();
  await page.getByLabel('EXPLORE A WORLD').selectOption('last-shift');
  await expect(page.getByRole('button', { name: 'Begin adventure', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('serves the built game and bundled docs from a nested static path without third-party requests', async ({ page }) => {
  const errors = watchErrors(page);
  const external: string[] = [];
  page.on('request', request => {
    if (!request.url().startsWith('http://127.0.0.1:4317/')) external.push(request.url());
  });
  await begin(page, '/nested/adventures/?game=glasshouse');
  await act(page, 'Open engine inspector');
  await expect(page.getByRole('link', { name: /View game YAML/ })).toHaveAttribute('href', /games\/glasshouse\/game\.yaml$/);
  await expect(page.locator('#scene-output')).toContainText('background: art/garden.svg');
  await act(page, 'Close engine inspector');
  await use(page, 'Bottled rain', 'Moonflower');
  await interact(page, 'Garden gate');
  await expect(page.getByRole('heading', { name: 'You made it.' })).toBeVisible();
  await page.getByRole('link', { name: /Documentation/ }).click();
  await expect(page).toHaveURL(/\/nested\/adventures\/docs.html/);
  await expect(page.getByRole('heading', { name: 'Make a little wonder.' })).toBeVisible();
  await page.getByRole('link', { name: 'Your first game in chat' }).click();
  await expect(page.locator('#chat')).toContainText('npx wayfarer-mcp install claude-desktop');
  await page.locator('#chat').getByRole('link', { name: 'prompt cookbook' }).click();
  await expect(page).toHaveURL(/docs.html#prompts$/);
  await expect(page.locator('#prompts')).toContainText('The Listening Gate');
  await page.getByRole('link', { name: 'Apps & troubleshooting' }).click();
  await expect(page.locator('#hosts')).toContainText('Progress saved');
  const missing = await page.locator('a[href^="#"]').evaluateAll(links =>
    links.map(link => link.getAttribute('href')!.slice(1)).filter(id => !document.getElementById(id)));
  expect(missing).toEqual([]);
  await page.getByRole('link', { name: 'Rules & state reference', exact: true }).click();
  await expect(page.locator('#rules')).toContainText('Equal-priority winners');
  await expect(page.locator('#quickstart')).toContainText('npm run create-game');
  await expect(page.locator('#quickstart')).toContainText('game.yaml');
  await expect(page.locator('#scenes')).toContainText('YAML 1.2');
  const brokenImages = await page.locator('img').evaluateAll(images => images.some(image => !(image instanceof HTMLImageElement) || !image.complete || image.naturalWidth === 0));
  expect(brokenImages).toBe(false);
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

for (const path of ['catalog.yaml', 'glasshouse/game.yaml']) {
  test(`reports malformed ${path} with source and line information`, async ({ page }) => {
    await page.route(`**/games/${path}`, route => route.fulfill({
      contentType: 'application/yaml',
      body: 'title: First\ntitle: Duplicate\n',
    }));
    await page.goto('/?game=glasshouse');
    await expect(page.getByRole('heading', { name: 'The adventure could not load.' })).toBeVisible();
    await expect(page.locator('.fatal-error')).toContainText(`Invalid YAML in games/${path}`);
    await expect(page.locator('.fatal-error')).toContainText('line 2, column 1');
    await expect(page.locator('canvas')).toHaveCount(0);
  });
}

test('guides the ship past the reef in The Last Light', async ({ page }) => {
  await begin(page, '/?game=last-light');
  await interact(page, 'Balcony');
  await expect(page.locator('#ending')).toBeHidden();
  await use(page, 'Winding key', 'Brass wheel');
  await interact(page, 'Telescope');
  await interact(page, 'Balcony');
  await expect(page.locator('#ending')).toBeVisible();
});

import { expect, test, type Page } from '@playwright/test';
import { stringify } from 'yaml';
import { demo } from '../fixtures';
import { loadGame, type Action, type Cutscene } from '../../src/engine/model';
import type { World } from '../../src/engine/runtime';

const saveKey = 'wayfarer:last-shift:v1:auto';
const initialShot = { kind: 'shot', scene: 'dock', player: { x: 46, y: 165 } } as const;

async function installSequence(page: Page, steps: Cutscene['steps'], tail: Action[] = []): Promise<void> {
  const game = loadGame(demo);
  game.cutscenes['probe'] = { title: 'A scripted interlude', steps };
  game.cutscenes['after-probe'] = { title: 'Must not play after skip', steps: [
    initialShot, { kind: 'caption', text: 'dock.empty', speaker: 'Narrator', duration: 5000 },
  ] };
  const rule = game.scenes['dock']?.rules.find(rule => rule.id === 'take-tool');
  if (!rule) throw new Error('Missing equipment-locker fixture');
  rule.then = [
    { kind: 'give', item: 'multitool' },
    { kind: 'set', key: 'toolTaken', value: true },
    { kind: 'cutscene', cutscene: 'probe' },
    { kind: 'say', text: 'dock.tool' },
    ...tail,
  ];
  await page.route('**/games/last-shift/game.yaml', route => route.fulfill({ contentType: 'application/yaml', body: stringify(loadGame(game)) }));
}

async function begin(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Begin adventure', exact: true }).click();
  await expect(page.locator('#welcome')).toBeHidden();
}

async function trigger(page: Page): Promise<void> {
  await page.keyboard.press('e');
  await page.getByRole('button', { name: 'Equipment locker', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Cutscene', exact: true })).toBeVisible();
}

async function savedWorld(page: Page): Promise<World> {
  const serialized = await page.evaluate(key => localStorage.getItem(key), saveKey);
  if (!serialized) throw new Error('Missing autosave');
  const save: { world: World } = JSON.parse(serialized);
  return save.world;
}

async function canvasImage(page: Page): Promise<string> {
  return page.locator('canvas').evaluate(canvas => {
    if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing game canvas');
    return canvas.toDataURL();
  });
}

test('plays ordered shots and captions, locks input, then reveals and saves the outcome', async ({ page, isMobile }, testInfo) => {
  await installSequence(page, [
    initialShot,
    { kind: 'caption', text: 'cinematic.power', speaker: 'Mara', duration: 1600 },
    { kind: 'fade', to: 1, duration: 150 },
    { kind: 'shot', scene: 'concourse', player: { x: 44, y: 177 } },
    { kind: 'fade', to: 0, duration: 150 },
    { kind: 'caption', text: 'cinematic.announcement', speaker: 'Station PA', duration: 1200 },
    { kind: 'walk', to: { x: 85, y: 178 } },
    { kind: 'animate', duration: 200 },
    { kind: 'sound', cue: 'success' },
    { kind: 'wait', duration: 100 },
  ], [{ kind: 'end', text: 'ending' }]);
  await begin(page);
  const before = await savedWorld(page);
  await trigger(page);
  const cutscene = page.getByRole('region', { name: 'Cutscene', exact: true });
  await expect(cutscene).toContainText('A relay catches');
  await expect(page.getByRole('button', { name: 'Skip cutscene', exact: true })).toBeFocused();
  for (const name of ['Save', 'Restore', 'Export save', 'Import save', 'Inventory', 'Actions', 'Restart adventure', 'Equipment locker'])
    await expect(page.getByRole('button', { name, exact: true })).toBeDisabled();
  await expect(page.getByLabel('EXPLORE A WORLD')).toBeDisabled();
  await page.keyboard.press('m');
  await expect(page.getByRole('button', { name: 'Enable audio', exact: true })).toBeVisible();
  await expect(page.locator('#ending')).toBeHidden();
  await expect(page.locator('#dialogue')).toBeHidden();
  expect(await savedWorld(page)).toEqual(before);
  await expect(page.locator('#item-count')).toHaveText('00');
  if (isMobile) {
    const canvas = await page.locator('canvas').boundingBox();
    const caption = await page.locator('.cutscene-caption').boundingBox();
    if (!canvas || !caption) throw new Error('Missing cutscene layout');
    expect(caption.y).toBeGreaterThanOrEqual(canvas.y + canvas.height);
  }
  await page.screenshot({ path: testInfo.outputPath('cutscene-caption.png'), fullPage: true });
  await expect(cutscene.locator('.cutscene-location')).toHaveText('The Concourse');
  await expect(cutscene).toContainText('regularly scheduled inconvenience');
  await expect(page.locator('#ending')).toBeHidden();
  await expect(cutscene).toBeHidden();
  await expect(page.getByRole('heading', { name: 'You made it.', exact: true })).toBeVisible();
  await expect(page.locator('#stage')).toBeFocused();
  const after = await savedWorld(page);
  expect(after).toMatchObject({ scene: 'dock', position: { x: 46, y: 165 }, inventory: ['multitool'], ending: 'ending', visited: ['dock'] });
  expect(after.log.some(message => message.text.includes('regularly scheduled inconvenience'))).toBe(false);
  await page.reload();
  await page.getByRole('button', { name: 'Continue adventure', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'You made it.', exact: true })).toBeVisible();
  await expect(cutscene).toBeHidden();
});

const blockingSteps: Cutscene['steps'][number][] = [
  { kind: 'caption', text: 'dock.tool', speaker: 'Mara', duration: 10_000 },
  { kind: 'wait', duration: 10_000 },
  { kind: 'fade', to: 1, duration: 10_000 },
  { kind: 'walk', to: { x: 300, y: 180 } },
  { kind: 'animate', duration: 5000 },
];
for (const step of blockingSteps) {
  test(`skips during ${step.kind}, cancels pending work, and discards subsequent effects`, async ({ page }) => {
    await page.clock.install();
    await installSequence(page, [
      initialShot, step,
      { kind: 'caption', text: 'dock.empty', speaker: 'Narrator', duration: 10_000 },
    ], [
      { kind: 'animate', duration: 5000 },
      { kind: 'cutscene', cutscene: 'after-probe' },
    ]);
    await begin(page);
    await trigger(page);
    if (step.kind === 'caption') await expect(page.locator('.cutscene-caption')).toContainText('transferable skills');
    if (step.kind === 'fade') await expect(page.locator('.cutscene-fade')).toHaveAttribute('style', 'opacity: 1;');
    if (step.kind === 'wait') await page.keyboard.press('Escape');
    else await page.getByRole('button', { name: 'Skip cutscene', exact: true }).click();
    await expect(page.locator('#scene-status')).toHaveText('EXPLORING', { timeout: 1000 });
    await expect(page.getByRole('region', { name: 'Cutscene', exact: true })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Inventory', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
    const saved = await savedWorld(page);
    expect(saved).toMatchObject({ inventory: ['multitool'], position: { x: 46, y: 165 }, variables: { toolTaken: true } });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.runFor(50);
    const image = await canvasImage(page);
    await page.clock.runFor(12_000);
    expect(await canvasImage(page)).toBe(image);
    expect(await savedWorld(page)).toEqual(saved);
    await expect(page.locator('.cutscene')).toBeHidden();
    await page.keyboard.press('e');
    await page.getByRole('button', { name: 'Equipment locker', exact: true }).click();
    await expect(page.locator('#narration')).toContainText('empty');
    expect((await savedWorld(page)).inventory).toEqual(['multitool']);
  });
}

test('natural completion and Escape produce identical saves', async ({ page, context }) => {
  const steps: Cutscene['steps'] = [
    initialShot,
    { kind: 'caption', text: 'dock.tool', speaker: 'Mara', duration: 500 },
    { kind: 'walk', to: { x: 100, y: 175 } },
    { kind: 'shot', scene: 'observatory', player: { x: 126, y: 160 } },
    { kind: 'wait', duration: 100 },
  ];
  await installSequence(page, steps);
  await begin(page);
  await trigger(page);
  await expect(page.locator('.cutscene')).toBeHidden();
  const completed = await savedWorld(page);
  const skippedPage = await context.newPage();
  await installSequence(skippedPage, steps);
  await skippedPage.goto('/');
  await skippedPage.getByRole('button', { name: 'New adventure', exact: true }).click();
  await trigger(skippedPage);
  await skippedPage.keyboard.press('Escape');
  await expect(skippedPage.locator('.cutscene')).toBeHidden();
  expect(await savedWorld(skippedPage)).toEqual(completed);
  await skippedPage.close();
});

test('makes fades immediate with reduced motion while preserving caption reading time', async ({ page }) => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await installSequence(page, [
    initialShot,
    { kind: 'fade', to: 1, duration: 30_000 },
    { kind: 'shot', scene: 'concourse', player: { x: 44, y: 177 } },
    { kind: 'fade', to: 0, duration: 30_000 },
    { kind: 'caption', text: 'cinematic.announcement', speaker: 'Station PA', duration: 3000 },
  ]);
  await begin(page);
  await trigger(page);
  await expect(page.locator('.cutscene-caption')).toContainText('regularly scheduled inconvenience', { timeout: 1000 });
  await expect(page.locator('.cutscene-fade')).toHaveAttribute('style', 'opacity: 0;');
  await page.clock.runFor(1000);
  await expect(page.locator('.cutscene-caption')).toBeVisible();
  await page.clock.runFor(3000);
  await expect(page.locator('.cutscene')).toBeHidden();
  await expect(page.locator('#scene-status')).toHaveText('EXPLORING');
});

test('plays dialogue-triggered cutscenes before showing the next conversation', async ({ page }) => {
  const game = loadGame(demo);
  const choice = game.dialogues['pip']?.choices.find(choice => choice.id === 'help');
  if (!choice) throw new Error('Missing dialogue fixture');
  choice.then = [{ kind: 'cutscene', cutscene: 'departure' }, { kind: 'dialogue', dialogue: 'pip' }];
  await page.route('**/games/last-shift/game.yaml', route => route.fulfill({ contentType: 'application/yaml', body: stringify(loadGame(game)) }));
  await begin(page);
  await page.keyboard.press('e');
  await page.getByRole('button', { name: 'Concourse lift', exact: true }).click();
  await expect(page.locator('#scene-status')).toHaveText('EXPLORING');
  await page.keyboard.press('t');
  await page.getByRole('button', { name: 'PIP-9', exact: true }).click();
  await page.getByRole('button', { name: 'How do I get off this station?', exact: true }).click();
  await expect(page.locator('.cutscene')).toBeVisible();
  await expect(page.locator('#dialogue')).toBeHidden();
  await page.keyboard.press('m');
  await expect(page.locator('#dialogue')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('.cutscene')).toBeHidden();
  await expect(page.locator('#dialogue')).toBeVisible();
  expect(await savedWorld(page)).toMatchObject({ scene: 'concourse', dialogue: 'pip', ending: null });
  await page.getByRole('button', { name: 'Leave conversation', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Inventory', exact: true })).toBeEnabled();
});

test('refresh during a cutscene resumes the last completed action, without duplicate rewards', async ({ page }) => {
  await installSequence(page, [initialShot, { kind: 'wait', duration: 10_000 }]);
  await begin(page);
  const before = await savedWorld(page);
  await trigger(page);
  await page.reload();
  await page.getByRole('button', { name: 'Continue adventure', exact: true }).click();
  await expect(page.locator('.cutscene')).toBeHidden();
  expect(await savedWorld(page)).toEqual(before);
  await trigger(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('.cutscene')).toBeHidden();
  expect((await savedWorld(page)).inventory).toEqual(['multitool']);
});

test('restores controls and reports presentation failures without saving partial playback', async ({ page }) => {
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.classList.contains('cutscene-fade')) throw new Error('Cutscene animation unavailable');
      return animate.apply(this, args);
    };
  });
  await installSequence(page, [
    initialShot,
    { kind: 'caption', text: 'dock.tool', speaker: 'Mara', duration: 100 },
    { kind: 'fade', to: 1, duration: 100 },
  ]);
  await begin(page);
  const before = await savedWorld(page);
  await page.keyboard.press('e');
  await page.getByRole('button', { name: 'Equipment locker', exact: true }).click();
  await expect(page.locator('#notice')).toContainText('Cutscene animation unavailable');
  await expect(page.locator('#notice')).toHaveClass(/error/);
  await expect(page.locator('.cutscene')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Inventory', exact: true })).toBeEnabled();
  expect(await savedWorld(page)).toEqual(before);
  await page.getByRole('button', { name: 'Inventory', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Multitool', exact: true })).toBeVisible();
});

test('a failed autosave cannot be retried mid-cutscene', async ({ page }) => {
  await page.addInitScript(key => {
    const write = Storage.prototype.setItem;
    let offline = true;
    Storage.prototype.setItem = function (name, value) {
      if (name === key && offline) {
        offline = false;
        throw new Error('Autosave unavailable');
      }
      write.call(this, name, value);
    };
  }, saveKey);
  await installSequence(page, [initialShot, { kind: 'wait', duration: 20_000 }]);
  await begin(page);
  const retry = page.getByRole('button', { name: 'Retry' });
  await expect(retry).toBeEnabled();
  await trigger(page);
  await expect(retry).toBeDisabled({ timeout: 1_500 });
  await page.keyboard.press('Escape');
  await expect(retry).toBeHidden();
  expect((await savedWorld(page)).inventory).toEqual(['multitool']);
});

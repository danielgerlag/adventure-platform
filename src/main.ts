import { stringify } from 'yaml';
import { catalogSchema, parseYaml } from './content.js';
import { loadGame, type Intent, type Point, type Verb } from './engine/model';
import { Adventure, matches, type Effect, type World } from './engine/runtime';
import { loadImages, SceneRenderer } from './player/renderer';
import { Soundscape } from './player/audio';
import { CutscenePlayer } from './player/cutscenes';
import { classicActions, imageCursor, loadControlArt, type ControlIcon } from './player/classic-controls';
import './style.css';

const base = import.meta.env.BASE_URL;
const paths = {
  sound: 'M3 9h4l5-4v14l-5-4H3V9Zm13-2c4 3 4 7 0 10m3-13c6 5 6 11 0 16',
  target: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6M9 12h6m-3-3v6',
  save: 'M4 3h13l4 4v14H3V3Zm4 0v6h8V3M7 21v-8h10v8',
  restore: 'M4 8a9 9 0 1 1-1 8M4 2v6h6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  code: 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18',
};
type IconName = keyof typeof paths;
function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}
function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
function button(text: string, className: string, click: () => void): HTMLButtonElement {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', click);
  return node;
}
function requireElement<K extends keyof HTMLElementTagNameMap>(tag: K, id: string): HTMLElementTagNameMap[K] {
  const node = document.getElementById(id);
  if (!(node instanceof HTMLElement) || node.tagName.toLowerCase() !== tag) throw new Error(`Missing ${tag}#${id}`);
  // The DOM tag check above proves the relationship the generic DOM API cannot retain.
  return node as HTMLElementTagNameMap[K];
}
function describeError(error: unknown): string { return error instanceof Error ? error.message : String(error); }
async function readYaml(path: string): Promise<unknown> {
  const response = await fetch(`${base}${path}`);
  if (!response.ok) throw new Error(`Could not load ${path}: HTTP ${response.status}`);
  return parseYaml(await response.text(), path).toJS();
}

async function main(): Promise<void> {
  const catalog = catalogSchema.parse(await readYaml('games/catalog.yaml'));
  const gameId = new URLSearchParams(location.search).get('game') ?? catalog[0]?.id;
  const entry = catalog.find(game => game.id === gameId);
  if (!entry) throw new Error(`Unknown game "${gameId}". Return to the homepage to choose an available game.`);
  const game = loadGame(await readYaml(entry.path));
  const [images, controlArt] = await Promise.all([loadImages(game, base), loadControlArt()]);
  const itemCursors = new Map<string, string>();
  for (const [id, item] of Object.entries(game.items)) {
    const image = images.get(item.icon);
    if (!image) throw new Error(`Inventory artwork was not loaded: ${item.icon}`);
    itemCursors.set(id, imageCursor(image));
  }
  function controlImage(name: ControlIcon): HTMLImageElement {
    const image = element('img', 'pixel-icon');
    image.src = controlArt[name].src;
    image.alt = '';
    return image;
  }
  const root = requireElement('div', 'app');
  root.innerHTML = `
    <div class="site-shell">
      <header class="site-header">
        <a class="brand" href="./"><img src="./art/mark.svg" alt="" /><span>WAYFARER<small>ADVENTURE TOOLKIT</small></span></a>
        <nav aria-label="Main navigation"><a class="current" href="./">Playground</a><a href="./docs.html">Documentation <span aria-hidden="true">&#8599;</span></a></nav>
        <span class="build-label"><span class="live-dot"></span> BROWSER NATIVE <span class="version">v0.1</span></span>
      </header>
      <main>
        <section class="hero">
          <div><p class="eyebrow"><span class="tiny-diamond"></span><span id="game-label"></span><span class="hero-line"></span> POINT &amp; CLICK</p><h1 id="game-title"></h1><p class="hero-description" id="game-subtitle"></p></div>
          <div class="game-picker"><label for="game-picker">EXPLORE A WORLD</label><select id="game-picker"></select></div>
        </section>
        <div class="workspace">
          <section class="game-panel" aria-label="Adventure player">
            <div class="scene-bar"><div><span class="location-mark" aria-hidden="true">&#9671;</span><h2 id="scene-name"></h2><span class="scene-deck" id="scene-subtitle"></span></div><div class="scene-bar-actions"><span class="scene-status" id="scene-status">READY</span><button id="actions-toggle" class="actions-toggle" aria-label="Actions" aria-expanded="false" aria-controls="classic-toolbar" title="Actions (F2)">Actions <span aria-hidden="true">&#9662;</span></button></div></div>
            <div class="stage" id="stage" tabindex="0" aria-label="Game scene">
              <canvas id="scene" aria-label="Adventure scene. Use the named scene-object buttons to interact.">This game requires HTML canvas. All scene objects are available as labeled buttons.</canvas>
              <div id="hotspots" class="hotspots" aria-label="Scene objects"></div>
              <div id="toolbar-edge" class="toolbar-edge" aria-hidden="true"></div>
              <div id="classic-toolbar" class="classic-toolbar" hidden>
                <div class="classic-toolbar-row"><div class="verbs" id="verbs" role="group" aria-label="Action"></div><span class="toolbar-divider"></span><button id="toolbar-inventory" class="sci-button" aria-label="Open inventory" title="Inventory (I)"></button><button id="held-item" class="sci-button held-item" aria-label="Selected item" title="Select an inventory item"></button><span class="toolbar-divider"></span><button id="game-controls" class="sci-button" aria-label="Game controls" title="Game controls"></button><span class="toolbar-wordmark" aria-hidden="true">WAYFARER</span></div>
                <div class="classic-toolbar-caption"><span id="action-caption"></span><span>RIGHT-CLICK TO CYCLE</span></div>
              </div>
              <div class="scene-caption"><span class="scene-coordinate" id="room-number"></span><span>WAYFARER / 01</span></div>
              <div id="welcome" class="stage-overlay welcome"><div class="welcome-card"><p class="eyebrow">YOUR NEXT SMALL ADVENTURE</p><h2 id="welcome-title"></h2><p id="intro-text"></p><div id="start-actions" class="start-actions"></div><span class="welcome-footnote">No downloads. No accounts. Just a way home.</span></div></div>
              <div id="dialogue" class="dialogue" hidden></div>
              <div id="ending" class="stage-overlay ending" hidden></div>
              <div id="hover-label" class="hover-label" aria-hidden="true"></div>
            </div>
            <div class="game-status-line"><div class="active-action"><img id="active-action-icon" alt="" /><span id="active-action" aria-live="polite">Walk</span></div><span class="control-hint">Top edge for actions &middot; Right-click to cycle</span><button id="inventory-button" class="inventory-toggle" aria-label="Inventory" title="Inventory (I)">Inventory <span id="item-count" class="count">00</span><kbd>I</kbd></button><div class="tool-options"><button id="hotspot-toggle" class="icon-button" aria-label="Show hotspots" aria-pressed="false" title="Show hotspots (H)"></button><button id="sound-toggle" class="icon-button" aria-label="Mute audio" aria-pressed="false" title="Toggle sound (M)"></button></div></div>
            <div class="narration"><div class="narrator-mark" aria-hidden="true">&#10022;</div><div><span id="speaker" class="eyebrow"></span><p id="narration" aria-live="polite" aria-atomic="true"></p></div></div>
          </section>
          <aside class="sidebar">
            <section class="mission-card"><p class="eyebrow"><span class="tiny-diamond"></span> YOUR ADVENTURE</p><h2>A way forward.</h2><p class="mission-description" id="mission-description"></p><div class="objective-heading"><span class="eyebrow">OBJECTIVES</span><span id="progress-count"></span></div><div class="progress-track"><div id="progress-fill"></div></div><ol id="objectives" class="objectives"></ol><div class="mission-footer"><span class="live-dot"></span><span id="autosave-status">Progress saved in this browser</span></div></section>
            <section class="guide-card"><p class="eyebrow">A LITTLE FIELD GUIDE</p><div class="guide-row"><span class="guide-symbol">01</span><p><strong>Pick your action.</strong> Move to the scene's top edge, or right-click to change cursors.</p></div><div class="guide-row"><span class="guide-symbol">02</span><p><strong>Open your inventory.</strong> Press I, select an item, then click its target.</p></div><div class="guide-row"><span class="guide-symbol">03</span><p><strong>On a touch screen?</strong> Tap Actions above the scene. The same icons are one tap away.</p></div><button id="help-button" class="text-button">Controls &amp; shortcuts <span aria-hidden="true">&#8599;</span></button></section>
            <section class="save-card"><div class="save-actions"><button id="save-button" class="secondary-button">Save</button><button id="restore-button" class="secondary-button">Restore</button></div><div class="save-links"><button id="export-button">Export save</button><span>/</span><button id="import-button">Import save</button><input id="import-file" type="file" accept=".json,application/json" hidden /></div><div class="save-links"><button id="journal-button">Journal</button><span>/</span><button id="restart-button">Restart adventure</button></div></section>
          </aside>
        </div>
        <div class="below-player"><p><span class="live-dot"></span> BUILT WITH WAYFARER <span class="separator">/</span> Original worlds. Familiar wonder.</p><button id="inspector-toggle" class="text-button" aria-expanded="false">Open engine inspector</button></div>
        <section id="inspector" class="inspector" hidden aria-label="Engine inspector"><div class="inspector-header"><div><p class="eyebrow">UNDER THE HOOD</p><h2>The game is data.</h2></div><a id="source-link" href="" target="_blank" rel="noreferrer">View game YAML &#8599;</a></div><div class="inspector-grid"><div><h3>Live state</h3><pre id="state-output"></pre></div><div><h3>Last interaction</h3><div id="trace-output"></div></div><div><h3>Current scene</h3><pre id="scene-output"></pre></div></div></section>
      </main>
      <footer class="site-footer"><span>Made for the stories you haven't told yet.</span><a href="./docs.html#quickstart">Build your own adventure <span aria-hidden="true">&#8594;</span></a></footer>
    </div>
    <div id="notice" class="notice" role="status" aria-live="polite" hidden></div>
    <dialog id="modal"><div id="modal-body"></div><button id="close-modal" class="secondary-button">Close</button></dialog>
    <dialog id="inventory-dialog" class="classic-inventory" aria-labelledby="inventory-title">
      <div class="classic-titlebar"><h2 id="inventory-title">Inventory</h2><button id="close-inventory" aria-label="Close inventory" title="Close (Esc)">&#215;</button></div>
      <div class="inventory-tools" role="group" aria-label="Inventory action"><button id="inventory-use" class="sci-button" aria-label="Select item" aria-pressed="true" title="Select an item to use"></button><button id="inventory-look" class="sci-button" aria-label="Examine item" aria-pressed="false" title="Examine an item"></button><span id="inventory-hint">Select an item to use in the scene.</span></div>
      <div id="inventory" class="inventory" role="group" aria-label="Items"></div>
      <p id="inventory-description" class="inventory-description" aria-live="polite">Select an item to use in the scene.</p>
      <div class="inventory-footer"><span>LOOK to examine &middot; HAND to select</span><button id="inventory-done" class="classic-done">Done</button></div>
    </dialog>
  `;
  document.title = `${game.title} - Wayfarer`;
  const title = requireElement('h1', 'game-title');
  title.textContent = game.title;
  requireElement('span', 'game-label').textContent = entry.label.toUpperCase();
  requireElement('p', 'game-subtitle').textContent = game.subtitle;
  requireElement('p', 'mission-description').textContent = game.description;
  requireElement('h2', 'welcome-title').textContent = game.title;
  requireElement('p', 'intro-text').textContent = game.intro;
  const picker = requireElement('select', 'game-picker');
  for (const item of catalog) {
    const option = element('option', '', item.title);
    option.value = item.id;
    option.selected = item.id === game.id;
    picker.append(option);
  }
  picker.addEventListener('change', () => {
    if (!busy) location.href = `${base}?game=${encodeURIComponent(picker.value)}`;
  });
  const source = requireElement('a', 'source-link');
  source.href = `${base}${entry.path}`;
  let adventure = new Adventure(game);
  const renderer = new SceneRenderer(requireElement('canvas', 'scene'), game, adventure.world, images);
  const audio = new Soundscape();
  let started = false;
  let busy = false;
  let presentedWorld: World | null = null;
  let verb: Verb = 'walk';
  let selectedItem: string | null = null;
  let showHotspots = false;
  let muted = false;
  let inspectorOpen = false;
  let toolbarMode: 'closed' | 'hover' | 'pinned' = 'closed';
  let inventoryMode: 'use' | 'look' = 'use';
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;
  const savePrefix = `wayfarer:${game.id}:v${game.version}`;
  let autoSnapshot: string | null = null;
  const modal = requireElement('dialog', 'modal');
  const modalBody = requireElement('div', 'modal-body');
  const inventoryDialog = requireElement('dialog', 'inventory-dialog');
  const inventoryDescription = requireElement('p', 'inventory-description');
  const stage = requireElement('div', 'stage');
  const cutscenes = new CutscenePlayer(game, renderer, audio, stage);
  const toolbar = requireElement('div', 'classic-toolbar');
  const actionsToggle = requireElement('button', 'actions-toggle');
  const hotspots = requireElement('div', 'hotspots');
  const verbs = requireElement('div', 'verbs');
  const inventory = requireElement('div', 'inventory');
  const dialogue = requireElement('div', 'dialogue');
  const ending = requireElement('div', 'ending');
  const notice = requireElement('div', 'notice');
  const hover = requireElement('div', 'hover-label');
  const actionButtons = new Map<Verb, HTMLButtonElement>();
  const labels = classicActions.filter(action => (action.verb !== 'smell' && action.verb !== 'taste') || game.extraVerbs.includes(action.verb));
  requireElement('span', 'action-caption').textContent = labels.map(action => action.label.toUpperCase()).join(' \u00b7 ');

  function canInteract(): boolean {
    return started && !busy && !adventure.world.dialogue && !adventure.world.ending;
  }
  function setToolbar(mode: typeof toolbarMode): void {
    toolbarMode = canInteract() && !inventoryDialog.open && !modal.open ? mode : 'closed';
    toolbar.hidden = toolbarMode === 'closed';
    actionsToggle.setAttribute('aria-expanded', String(!toolbar.hidden));
  }
  actionsToggle.addEventListener('click', () => setToolbar(toolbarMode === 'closed' ? 'pinned' : 'closed'));
  requireElement('div', 'toolbar-edge').addEventListener('pointerenter', event => {
    if (event.pointerType === 'mouse' && toolbarMode !== 'pinned') setToolbar('hover');
  });
  toolbar.addEventListener('pointerleave', event => {
    if (event.pointerType === 'mouse' && toolbarMode === 'hover') setToolbar('closed');
  });
  stage.addEventListener('pointerleave', () => { if (toolbarMode === 'hover') setToolbar('closed'); });

  function notify(message: string, error = false): void {
    if (noticeTimer) clearTimeout(noticeTimer);
    notice.textContent = message;
    notice.classList.toggle('error', error);
    notice.hidden = false;
    noticeTimer = setTimeout(() => { notice.hidden = true; }, error ? 12000 : 4200);
  }
  try { autoSnapshot = localStorage.getItem(`${savePrefix}:auto`); }
  catch (error) { notify(`Browser storage unavailable: ${describeError(error)}. Use Export save instead.`, true); }

  function persist(): void {
    try {
      localStorage.setItem(`${savePrefix}:auto`, adventure.save());
      requireElement('span', 'autosave-status').textContent = 'Progress saved in this browser';
    } catch (error) {
      requireElement('span', 'autosave-status').textContent = 'Autosave unavailable - export your save';
      notify(`Autosave failed: ${describeError(error)}`, true);
    }
  }
  function showModal(title: string, content: HTMLElement): void {
    if (busy) return;
    setToolbar('closed');
    modalBody.replaceChildren(element('p', 'eyebrow', 'WAYFARER / FIELD NOTES'), element('h2', '', title), content);
    modal.showModal();
  }
  requireElement('button', 'close-modal').addEventListener('click', () => modal.close());
  modal.addEventListener('click', event => {
    if (event.target === modal) {
      const bounds = modal.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) modal.close();
    }
  });
  function selectVerb(next: Verb): void {
    if (!canInteract() || inventoryDialog.open || modal.open) return;
    verb = next;
    selectedItem = null;
    setToolbar('closed');
    stage.focus({ preventScroll: true });
    render();
  }
  for (const action of labels) {
    const control = button('', 'sci-button verb-button', () => selectVerb(action.verb));
    control.setAttribute('aria-label', action.label);
    control.title = `${action.label} (${action.shortcut})`;
    control.append(controlImage(action.verb));
    actionButtons.set(action.verb, control);
    verbs.append(control);
  }
  requireElement('button', 'toolbar-inventory').append(controlImage('inventory'));
  requireElement('button', 'held-item').append(controlImage('empty'));
  requireElement('button', 'game-controls').append(controlImage('settings'));
  requireElement('button', 'inventory-use').append(controlImage('interact'));
  requireElement('button', 'inventory-look').append(controlImage('look'));
  requireElement('button', 'inventory-button').prepend(controlImage('inventory'));
  function setInventoryMode(mode: typeof inventoryMode): void {
    inventoryMode = mode;
    requireElement('button', 'inventory-use').setAttribute('aria-pressed', String(mode === 'use'));
    requireElement('button', 'inventory-look').setAttribute('aria-pressed', String(mode === 'look'));
    requireElement('span', 'inventory-hint').textContent = mode === 'look' ? 'Choose an item to examine.' : 'Choose an item to use.';
  }
  function openInventory(): void {
    if (!canInteract() || modal.open || inventoryDialog.open) return;
    setToolbar('closed');
    setInventoryMode(verb === 'look' ? 'look' : 'use');
    inventoryDescription.textContent = 'Select an item to use in the scene, or choose the eye to examine it.';
    render();
    inventoryDialog.showModal();
  }
  for (const id of ['inventory-button', 'toolbar-inventory', 'held-item'])
    requireElement('button', id).addEventListener('click', openInventory);
  for (const id of ['close-inventory', 'inventory-done'])
    requireElement('button', id).addEventListener('click', () => inventoryDialog.close());
  inventoryDialog.addEventListener('close', () => stage.focus({ preventScroll: true }));
  requireElement('button', 'inventory-use').addEventListener('click', () => setInventoryMode('use'));
  requireElement('button', 'inventory-look').addEventListener('click', () => setInventoryMode('look'));
  requireElement('button', 'game-controls').addEventListener('click', () => {
    const content = element('div', 'game-menu-buttons');
    content.append(
      button('Save game', 'secondary-button', () => { modal.close(); requireElement('button', 'save-button').click(); }),
      button('Restore game', 'secondary-button', () => { modal.close(); requireElement('button', 'restore-button').click(); }),
      button(muted ? 'Enable sound' : 'Mute sound', 'secondary-button', () => { modal.close(); requireElement('button', 'sound-toggle').click(); }),
      button('Controls and shortcuts', 'secondary-button', () => { modal.close(); requireElement('button', 'help-button').click(); }),
    );
    showModal('Game controls', content);
  });
  const hotspotToggle = requireElement('button', 'hotspot-toggle');
  hotspotToggle.append(icon('target'));
  hotspotToggle.addEventListener('click', () => {
    showHotspots = !showHotspots;
    render();
  });
  const soundToggle = requireElement('button', 'sound-toggle');
  soundToggle.append(icon('sound'));
  soundToggle.addEventListener('click', () => {
    muted = !muted;
    audio.mute(muted);
    if (!muted) void audio.start().catch(error => notify(`Audio unavailable: ${describeError(error)}`, true));
    render();
  });
  requireElement('button', 'save-button').prepend(icon('save'));
  requireElement('button', 'restore-button').prepend(icon('restore'));
  requireElement('button', 'inspector-toggle').prepend(icon('code'));

  async function effects(actions: Effect[]): Promise<void> {
    for (const action of actions) {
      switch (action.kind) {
        case 'sound': audio.play(action.cue); break;
        case 'animate': await renderer.animate(action.duration); break;
        case 'cutscene':
          if (await cutscenes.play(action.cutscene, adventure.world) === 'skipped') return;
          break;
        default: { const unreachable: never = action; throw new Error(String(unreachable)); }
      }
    }
  }
  async function run(operation: () => Promise<void> | void): Promise<void> {
    if (!started || busy || inventoryDialog.open || modal.open) return;
    presentedWorld = adventure.world;
    busy = true;
    render();
    try {
      await operation();
      persist();
    } catch (error) {
      notify(describeError(error), true);
    } finally {
      busy = false;
      presentedWorld = null;
      renderer.setWorld(adventure.world);
      if (selectedItem && !adventure.world.inventory.includes(selectedItem)) {
        selectedItem = null;
        verb = 'walk';
      }
      render();
    }
  }
  function intentFor(target: string | null): Intent {
    if (verb === 'use') {
      if (!selectedItem) throw new Error('Select an inventory item first.');
      return { verb: 'use', target, item: selectedItem };
    }
    return { verb: verb === 'walk' ? 'interact' : verb, target };
  }
  function act(target: string): void {
    const object = adventure.scene.objects[target];
    if (!object) return;
    void run(async () => {
      if (verb === 'walk' && object.kind !== 'exit') {
        adventure.move(await renderer.walkTo(object.approach));
        return;
      }
      if (verb !== 'look') adventure.move(await renderer.walkTo(object.approach));
      const output = adventure.interact(intentFor(target));
      renderer.setWorld(adventure.world);
      await effects(output);
    });
  }
  stage.addEventListener('contextmenu', event => {
    event.preventDefault();
    if (!canInteract() || inventoryDialog.open || modal.open || (event.target instanceof Element && toolbar.contains(event.target))) return;
    const index = labels.findIndex(action => action.verb === verb);
    selectVerb(labels[(index + 1) % labels.length]?.verb ?? 'walk');
  });
  requireElement('canvas', 'scene').addEventListener('click', event => {
    if (adventure.world.dialogue || adventure.world.ending) return;
    const bounds = stage.getBoundingClientRect();
    const point: Point = { x: (event.clientX - bounds.left) / bounds.width * game.resolution[0], y: (event.clientY - bounds.top) / bounds.height * game.resolution[1] };
    void run(async () => {
      if (verb === 'walk') adventure.move(await renderer.walkTo(point));
      else await effects(adventure.interact(intentFor(null)));
    });
  });
  function renderInspector(world: World): void {
    const scene = game.scenes[world.scene];
    if (!scene) throw new Error(`Unknown scene: ${world.scene}`);
    requireElement('pre', 'state-output').textContent = JSON.stringify({
      scene: world.scene,
      position: world.position,
      inventory: world.inventory,
      state: world.variables,
    }, null, 2);
    const trace = requireElement('div', 'trace-output');
    trace.replaceChildren();
    if (!adventure.trace) trace.append(element('p', 'muted', 'Interact with an object to see how the engine chooses a rule.'));
    else {
      trace.append(element('p', 'trace-intent', adventure.trace.intent));
      for (const candidate of adventure.trace.candidates) {
        const card = element('div', `trace-rule ${candidate.passed ? 'passed' : 'failed'}`);
        card.append(element('strong', '', `${candidate.passed ? 'PASS' : 'FAIL'} / ${candidate.id}`));
        for (const check of candidate.checks) {
          const condition = check.condition;
          card.append(element('p', '', `${check.passed ? '+' : '-'} ${condition.kind === 'state' ? `${condition.key} = ${JSON.stringify(condition.equals)}` : `${condition.item} owned = ${condition.owned}`}`));
        }
        trace.append(card);
      }
      trace.append(element('p', 'trace-outcome', adventure.trace.outcome));
    }
    requireElement('pre', 'scene-output').textContent = stringify({
      id: world.scene,
      background: scene.background,
      walkable: scene.walkable,
      rules: scene.rules,
    });
  }
  function render(): void {
    const world = presentedWorld ?? adventure.world;
    const scene = game.scenes[world.scene];
    if (!scene) throw new Error(`Unknown scene: ${world.scene}`);
    hover.classList.remove('visible');
    const active = document.activeElement instanceof HTMLElement ? document.activeElement.dataset['target'] : undefined;
    requireElement('h2', 'scene-name').textContent = scene.name;
    requireElement('span', 'scene-subtitle').textContent = scene.subtitle.split(' / ').at(-1) ?? scene.subtitle;
    requireElement('span', 'scene-status').textContent = busy ? 'WORKING...' : world.ending ? 'COMPLETE' : started ? 'EXPLORING' : 'READY WHEN YOU ARE';
    requireElement('span', 'room-number').textContent = `ROOM ${String(Object.keys(game.scenes).indexOf(world.scene) + 1).padStart(2, '0')} / ${String(Object.keys(game.scenes).length).padStart(2, '0')}`;
    stage.classList.toggle('show-hotspots', showHotspots);
    stage.classList.toggle('is-busy', busy);
    stage.dataset['verb'] = verb;
    const item = selectedItem ? game.items[selectedItem] : undefined;
    const cursor = verb === 'use' && selectedItem ? itemCursors.get(selectedItem) : controlArt[verb === 'use' ? 'empty' : verb].cursor;
    if (!cursor) throw new Error('The selected action has no cursor.');
    stage.style.setProperty('--scene-cursor', cursor);
    const actionImage = item ? `${base}${item.icon}` : controlArt[verb === 'use' ? 'empty' : verb].src;
    requireElement('img', 'active-action-icon').src = actionImage;
    requireElement('span', 'active-action').textContent = item ? `Use ${item.name}` : labels.find(action => action.verb === verb)?.label ?? verb;
    const heldItem = requireElement('button', 'held-item');
    const heldImage = element('img', 'pixel-icon');
    heldImage.src = item ? `${base}${item.icon}` : controlArt.empty.src;
    heldImage.alt = '';
    heldItem.replaceChildren(heldImage);
    heldItem.title = item ? `Selected: ${item.name}` : 'Select an inventory item';
    heldItem.setAttribute('aria-label', item ? `Selected item: ${item.name}` : 'Selected item');
    heldItem.classList.toggle('has-item', !!item);
    setToolbar(toolbarMode);
    hotspots.replaceChildren();
    for (const [id, object] of Object.entries(scene.objects)) {
      if (!matches(object.visibleWhen, world)) continue;
      const control = button('', `hotspot ${object.kind}`, () => act(id));
      control.dataset['target'] = id;
      control.setAttribute('aria-label', object.name);
      control.disabled = !started || busy || !!world.dialogue || !!world.ending;
      const [x, y, width, height] = object.bounds;
      Object.assign(control.style, {
        left: `${x / game.resolution[0] * 100}%`, top: `${y / game.resolution[1] * 100}%`,
        width: `${width / game.resolution[0] * 100}%`, height: `${height / game.resolution[1] * 100}%`,
      });
      control.append(element('span', 'hotspot-name', object.name));
      control.addEventListener('mouseenter', () => {
        hover.textContent = `${selectedItem ? `Use ${game.items[selectedItem]?.name ?? selectedItem} on` : verb === 'walk' && object.kind === 'exit' ? 'Go to' : verb === 'interact' ? 'Interact with' : verb[0]?.toUpperCase() + verb.slice(1)} ${object.name}`;
        hover.classList.add('visible');
      });
      control.addEventListener('mouseleave', () => hover.classList.remove('visible'));
      hotspots.append(control);
    }
    if (active && !busy) hotspots.querySelector<HTMLButtonElement>(`[data-target="${active}"]`)?.focus({ preventScroll: true });
    for (const [value, control] of actionButtons) {
      control.setAttribute('aria-pressed', String(verb === value));
      control.disabled = !started || busy || !!world.dialogue || !!world.ending;
    }
    for (const id of ['actions-toggle', 'inventory-button', 'toolbar-inventory', 'held-item', 'game-controls'])
      requireElement('button', id).disabled = !canInteract();
    hotspotToggle.setAttribute('aria-pressed', String(showHotspots));
    hotspotToggle.disabled = busy;
    picker.disabled = busy;
    requireElement('button', 'help-button').disabled = busy;
    hotspotToggle.setAttribute('aria-label', showHotspots ? 'Hide hotspots' : 'Show hotspots');
    soundToggle.setAttribute('aria-label', muted ? 'Enable audio' : 'Mute audio');
    soundToggle.setAttribute('aria-pressed', String(muted));
    soundToggle.classList.toggle('muted-sound', muted);
    const latest = world.log.at(-1);
    requireElement('span', 'speaker').textContent = latest?.speaker ?? 'Narrator';
    requireElement('p', 'narration').textContent = latest?.text ?? '';
    requireElement('span', 'item-count').textContent = String(world.inventory.length).padStart(2, '0');
    inventory.replaceChildren();
    if (!world.inventory.length) inventory.append(element('p', 'inventory-empty', 'Traveling light. For now.'));
    for (const id of world.inventory) {
      const item = game.items[id];
      if (!item) continue;
      const control = button('', 'inventory-item', () => {
        if (inventoryMode === 'look') {
          inventoryDescription.textContent = adventure.text(item.description);
        } else {
          selectedItem = id;
          verb = 'use';
          inventoryDialog.close();
          render();
        }
      });
      control.setAttribute('aria-label', item.name);
      control.setAttribute('aria-pressed', String(selectedItem === id));
      control.title = `${item.name}: ${adventure.text(item.description)}`;
      control.disabled = !started || busy || !!world.dialogue || !!world.ending;
      const image = element('img');
      image.src = `${base}${item.icon}`;
      image.alt = '';
      control.append(image, element('span', '', item.name));
      inventory.append(control);
    }
    const objectives = requireElement('ol', 'objectives');
    objectives.replaceChildren();
    let completed = 0;
    for (const objective of game.objectives) {
      const done = matches(objective.when, world);
      if (done) completed++;
      const node = element('li', done ? 'complete' : '');
      node.append(element('span', 'objective-check', done ? '\u2713' : ''), element('span', '', objective.title));
      node.setAttribute('aria-label', `${objective.title}: ${done ? 'complete' : 'incomplete'}`);
      objectives.append(node);
    }
    requireElement('span', 'progress-count').textContent = `${completed} / ${game.objectives.length}`;
    requireElement('div', 'progress-fill').style.width = `${game.objectives.length ? completed / game.objectives.length * 100 : 0}%`;
    dialogue.hidden = busy || world.dialogue === null;
    dialogue.replaceChildren();
    if (world.dialogue) {
      const conversation = game.dialogues[world.dialogue];
      if (conversation) {
        dialogue.append(element('p', 'eyebrow', conversation.speaker), element('p', 'dialogue-prompt', adventure.text(conversation.prompt)));
        for (const choice of conversation.choices) {
          if (!matches(choice.when, world)) continue;
          const control = button(choice.label, 'dialogue-choice', () => { void run(async () => { await effects(adventure.choose(choice.id)); }); });
          control.setAttribute('aria-label', choice.label);
          control.disabled = busy;
          dialogue.append(control);
        }
        const leave = button('Leave conversation', 'text-button', () => { void run(() => adventure.leaveDialogue()); });
        leave.disabled = busy;
        dialogue.append(leave);
      }
    }
    ending.hidden = busy || world.ending === null;
    ending.replaceChildren();
    if (world.ending) {
      const card = element('div', 'ending-card');
      card.append(element('p', 'eyebrow', 'ADVENTURE COMPLETE'), element('h2', '', 'You made it.'), element('p', '', adventure.text(world.ending)));
      card.append(button('Play again', 'primary-button', () => restart()), element('p', 'ending-credit', 'A small story, powered by Wayfarer.'));
      ending.append(card);
    }
    for (const id of ['save-button', 'restore-button', 'export-button', 'import-button', 'journal-button', 'restart-button'])
      requireElement('button', id).disabled = !started || busy;
    renderInspector(world);
  }
  async function start(restore: boolean): Promise<void> {
    try {
      if (restore && autoSnapshot) adventure.restore(autoSnapshot);
      started = true;
      requireElement('div', 'welcome').hidden = true;
      renderer.setWorld(adventure.world);
      persist();
      render();
      await audio.start();
    } catch (error) { notify(describeError(error), true); }
  }
  const startActions = requireElement('div', 'start-actions');
  const startButton = button(autoSnapshot ? 'Continue adventure' : 'Begin adventure', 'primary-button', () => { void start(!!autoSnapshot); });
  startButton.append(icon('arrow'));
  startActions.append(startButton);
  if (autoSnapshot) startActions.append(button('New adventure', 'text-button', () => { void start(false); }));
  function restart(): void {
    if (busy) return;
    adventure = new Adventure(game);
    selectedItem = null;
    verb = 'walk';
    renderer.setWorld(adventure.world);
    persist();
    render();
  }
  requireElement('button', 'save-button').addEventListener('click', () => {
    if (!started || busy) return;
    try { localStorage.setItem(`${savePrefix}:slot`, adventure.save()); notify('Game saved. Your quick-save slot is ready to restore.'); }
    catch (error) { notify(`Save failed: ${describeError(error)}`, true); }
  });
  requireElement('button', 'restore-button').addEventListener('click', () => { void run(() => {
    const save = localStorage.getItem(`${savePrefix}:slot`);
    if (!save) throw new Error('No quick save yet. Use Save first, or import a save file.');
    adventure.restore(save);
    selectedItem = null;
    verb = 'walk';
    notify('Game restored.');
  }); });
  requireElement('button', 'export-button').addEventListener('click', () => {
    if (!started || busy) return;
    const url = URL.createObjectURL(new Blob([adventure.save()], { type: 'application/json' }));
    const link = element('a');
    link.href = url;
    link.download = `${game.id}-save.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Save exported. Keep the file to continue on another browser.');
  });
  const fileInput = requireElement('input', 'import-file');
  requireElement('button', 'import-button').addEventListener('click', () => {
    if (started && !busy) fileInput.click();
  });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    void run(async () => {
      try {
        if (file.size > 256_000) throw new Error('Save file is too large (maximum 256 KB).');
        adventure.restore(await file.text());
        selectedItem = null;
        verb = 'walk';
        notify('Save imported.');
      } finally { fileInput.value = ''; }
    });
  });
  requireElement('button', 'restart-button').addEventListener('click', () => {
    const content = element('div');
    content.append(element('p', '', 'Start a new adventure? Your autosave will be replaced. Your manual quick save is kept.'));
    content.append(button('Start over', 'primary-button', () => { modal.close(); restart(); }));
    showModal('A fresh start.', content);
  });
  requireElement('button', 'journal-button').addEventListener('click', () => {
    const content = element('div', 'journal');
    for (const message of adventure.world.log) {
      const entry = element('div');
      entry.append(element('span', 'eyebrow', message.speaker), element('p', '', message.text));
      content.append(entry);
    }
    showModal('Your journal.', content);
  });
  requireElement('button', 'help-button').addEventListener('click', () => {
    const content = element('div', 'help-content');
    for (const line of [
      'Move the pointer to the top edge of the scene to reveal the icon bar. On touch screens, tap Actions. F2 also opens the bar.',
      'Right-click the scene to cycle action cursors. Left-click performs the selected action. Select Walk to move; other actions do not turn into walking when you miss an object.',
      'W: Walk. L: Look. E: Interact (hand). T: Talk. Games can also enable S: Smell and A: Taste.',
      'Press I or select the bag to open Inventory. The hand selects an item and makes it your cursor. The eye examines items without using them.',
      'H: show all hotspots. M: toggle audio. Escape: close the icon bar or put away your selected item.',
      'Keyboard: F2 opens and focuses the icon bar. Tab moves between controls and named scene objects. Enter or Space activates a button.',
      'Cutscenes play automatically. Select Skip cutscene or press Escape to skip the remaining sequence without changing its puzzle outcome.',
      'Progress autosaves after each completed action. Save and Restore use a separate quick-save slot. Export a file for a portable backup.',
    ]) content.append(element('p', '', line));
    showModal('A point-and-click field guide.', content);
  });
  requireElement('button', 'inspector-toggle').addEventListener('click', () => {
    inspectorOpen = !inspectorOpen;
    requireElement('section', 'inspector').hidden = !inspectorOpen;
    const control = requireElement('button', 'inspector-toggle');
    control.setAttribute('aria-expanded', String(inspectorOpen));
    control.replaceChildren(icon('code'), document.createTextNode(inspectorOpen ? 'Close engine inspector' : 'Open engine inspector'));
  });
  window.addEventListener('keydown', event => {
    if (modal.open || event.ctrlKey || event.metaKey || event.altKey || event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return;
    const key = event.key.toLowerCase();
    if (cutscenes.active && key === 'escape') {
      cutscenes.skip();
      event.preventDefault();
      return;
    }
    if (inventoryDialog.open) {
      if (key === 'i') { inventoryDialog.close(); event.preventDefault(); }
      else if (key === 'l' || key === 'e') { setInventoryMode(key === 'l' ? 'look' : 'use'); event.preventDefault(); }
      return;
    }
    if (key === 'f2' && canInteract()) {
      setToolbar(toolbarMode === 'closed' ? 'pinned' : 'closed');
      if (!toolbar.hidden) (actionButtons.get(verb) ?? actionButtons.get('walk'))?.focus({ preventScroll: true });
      else stage.focus({ preventScroll: true });
    }
    else if (key === 'i') openInventory();
    else if (key === 'h') hotspotToggle.click();
    else if (key === 'm') soundToggle.click();
    else if (key === 'escape') {
      setToolbar('closed');
      selectVerb('walk');
    }
    else {
      const action = labels.find(action => action.shortcut.toLowerCase() === key);
      if (action && !actionButtons.get(action.verb)?.disabled) selectVerb(action.verb);
      else return;
    }
    event.preventDefault();
  });
  window.addEventListener('pagehide', event => {
    if (!event.persisted) { cutscenes.dispose(); renderer.dispose(); audio.dispose(); }
  });
  render();
}

void main().catch(error => {
  const root = document.getElementById('app');
  if (!root) return;
  const card = element('main', 'fatal-error');
  card.append(element('p', 'eyebrow', 'WAYFARER / LOAD ERROR'), element('h1', '', 'The adventure could not load.'), element('pre', '', describeError(error)));
  const link = element('a', 'primary-button', 'Return to the playground');
  link.href = base;
  card.append(link);
  root.replaceChildren(card);
});

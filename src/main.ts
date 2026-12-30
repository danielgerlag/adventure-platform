import { stringify } from 'yaml';
import { catalogSchema, parseYaml } from './content.js';
import { loadGame } from './engine/model';
import type { World, RuleTrace } from './engine/runtime';
import { describeError, element, elementsIn, icon } from './player/dom';
import { mountPlayer } from './player/mount';

const base = import.meta.env.BASE_URL;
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
  const requireElement = elementsIn(document);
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
        <div class="workspace" id="workspace"></div>
        <div class="below-player"><p><span class="live-dot"></span> BUILT WITH WAYFARER <span class="separator">/</span> Original worlds. Familiar wonder.</p><button id="inspector-toggle" class="text-button" aria-expanded="false">Open engine inspector</button></div>
        <section id="inspector" class="inspector" hidden aria-label="Engine inspector"><div class="inspector-header"><div><p class="eyebrow">UNDER THE HOOD</p><h2>The game is data.</h2></div><a id="source-link" href="" target="_blank" rel="noreferrer">View game YAML &#8599;</a></div><div class="inspector-grid"><div><h3>Live state</h3><pre id="state-output"></pre></div><div><h3>Last interaction</h3><div id="trace-output"></div></div><div><h3>Current scene</h3><pre id="scene-output"></pre></div></div></section>
      </main>
      <footer class="site-footer"><span>Made for the stories you haven't told yet.</span><a href="./docs.html#quickstart">Build your own adventure <span aria-hidden="true">&#8594;</span></a></footer>
    </div>
  `;
  document.title = `${game.title} - Wayfarer`;
  const title = requireElement('h1', 'game-title');
  title.textContent = game.title;
  requireElement('span', 'game-label').textContent = entry.label.toUpperCase();
  requireElement('p', 'game-subtitle').textContent = game.subtitle;
  const picker = requireElement('select', 'game-picker');
  for (const item of catalog) {
    const option = element('option', '', item.title);
    option.value = item.id;
    option.selected = item.id === game.id;
    picker.append(option);
  }
  picker.addEventListener('change', () => {
    if (!picker.disabled) location.href = `${base}?game=${encodeURIComponent(picker.value)}`;
  });
  const source = requireElement('a', 'source-link');
  source.href = `${base}${entry.path}`;
  let inspectorOpen = false;
  requireElement('button', 'inspector-toggle').prepend(icon('code'));
  requireElement('button', 'inspector-toggle').addEventListener('click', () => {
    inspectorOpen = !inspectorOpen;
    requireElement('section', 'inspector').hidden = !inspectorOpen;
    const control = requireElement('button', 'inspector-toggle');
    control.setAttribute('aria-expanded', String(inspectorOpen));
    control.replaceChildren(icon('code'), document.createTextNode(inspectorOpen ? 'Close engine inspector' : 'Open engine inspector'));
  });
  function renderInspector(world: World, ruleTrace: RuleTrace | null): void {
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
    if (!ruleTrace) trace.append(element('p', 'muted', 'Interact with an object to see how the engine chooses a rule.'));
    else {
      trace.append(element('p', 'trace-intent', ruleTrace.intent));
      for (const candidate of ruleTrace.candidates) {
        const card = element('div', `trace-rule ${candidate.passed ? 'passed' : 'failed'}`);
        card.append(element('strong', '', `${candidate.passed ? 'PASS' : 'FAIL'} / ${candidate.id}`));
        for (const check of candidate.checks) {
          const condition = check.condition;
          card.append(element('p', '', `${check.passed ? '+' : '-'} ${condition.kind === 'state' ? `${condition.key} = ${JSON.stringify(condition.equals)}` : `${condition.item} owned = ${condition.owned}`}`));
        }
        trace.append(card);
      }
      trace.append(element('p', 'trace-outcome', ruleTrace.outcome));
    }
    requireElement('pre', 'scene-output').textContent = stringify({
      id: world.scene,
      background: scene.background,
      walkable: scene.walkable,
      rules: scene.rules,
    });
  }
  const savePrefix = `wayfarer:${game.id}:v${game.version}`;

  await mountPlayer(requireElement('div', 'workspace'), {
    game,
    resolveAsset: src => new URL(`${base}${src}`, document.baseURI).href,
    onSave: async snapshot => localStorage.setItem(`${savePrefix}:auto`, snapshot),
    playground: {
      readAutosave: () => localStorage.getItem(`${savePrefix}:auto`),
      quickSave: save => localStorage.setItem(`${savePrefix}:slot`, save),
      quickRestore: () => localStorage.getItem(`${savePrefix}:slot`),
      onRender(world, trace, busy) {
        picker.disabled = busy;
        renderInspector(world, trace);
      },
    },
  });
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

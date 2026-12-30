import artwork from '../docs/artwork.md?raw';
import { marked } from 'marked';
import chat from '../docs/chat.md?raw';
import hosts from '../docs/hosts.md?raw';
import prompts from '../docs/prompts.md?raw';
import quickstart from '../docs/quickstart.md?raw';
import scenes from '../docs/scenes.md?raw';
import rules from '../docs/rules.md?raw';
import cutscenes from '../docs/cutscenes.md?raw';
import examples from '../docs/examples.md?raw';
import walkthrough from '../docs/walkthrough.md?raw';
import publishing from '../docs/publishing.md?raw';
import releasing from '../docs/releasing.md?raw';
import architecture from '../docs/architecture.md?raw';
import './style.css';
import './docs.css';

const documents = { chat, hosts, prompts, artwork, quickstart, scenes, rules, cutscenes, examples, walkthrough, publishing, releasing, architecture };
const root = document.getElementById('docs-content');
if (root) {
  root.replaceChildren();
  for (const [id, markdown] of Object.entries(documents)) {
    const section = document.createElement('section');
    section.id = id;
    // These documents are trusted, bundled repository sources, never uploaded Markdown.
    section.innerHTML = marked.parse(markdown.replace(/^#/gm, '##'), { async: false });
    root.append(section);
  }
  for (const link of root.querySelectorAll<HTMLAnchorElement>('a[href$=".md"]')) {
    const href = link.getAttribute('href');
    if (href) link.href = `#${href.replace('./', '').replace('.md', '')}`;
  }
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

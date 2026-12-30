import type { Game, Verb } from '../engine/model';

export const classicActions: { verb: Exclude<Verb, 'use'>; label: string; shortcut: string }[] = [
  { verb: 'walk', label: 'Walk', shortcut: 'W' },
  { verb: 'look', label: 'Look', shortcut: 'L' },
  { verb: 'interact', label: 'Interact', shortcut: 'E' },
  { verb: 'talk', label: 'Talk', shortcut: 'T' },
  { verb: 'smell', label: 'Smell', shortcut: 'S' },
  { verb: 'taste', label: 'Taste', shortcut: 'A' },
];

const glyphs = {
  walk: `<g stroke="none">
    <path fill="#182936" d="M2 2h11v6h1v2h2v2h5v1h2v2h1v6h-2v1h-3v-1h-2v1h-3v-1h-3v-1H8v2H1v-9h1V7H1V2z"/>
    <path fill="#8cbcb3" d="M2 3h10v3H2z"/>
    <path fill="#dbede0" d="M3 3h7v1H3z"/>
    <path fill="#975538" d="M3 7h8v2h2v2h2v2h5v1h2v2h1v2H12v-1H2v-3h1z"/>
    <path fill="#db8f4c" d="M4 7h4v4h2v2h3v1h8v1h1v2H12v-1H8v-3H4z"/>
    <path fill="#ffd285" d="M4 7h2v5H4zm11 7h5v1h-5z"/>
    <path fill="#fff0bf" d="M8 7h4v1H8zm1 3h4v1H9zm2 2h4v1h-4z"/>
    <path fill="#eab874" d="M2 17h9v1h12v1H11v-1H2z"/>
  </g>`,
  look: '<path d="M1 11l4-4 6-3h3l6 4 3 4-4 5-6 3h-3l-6-4z" fill="#faf0c9"/><path d="M1 11l4-5 6-3h3l6 4 3 5-5-3-6-3-6 2z" fill="#c69365"/><path d="M8 7h7l3 4v4l-4 3H9l-3-4v-4z" fill="#76b1ba"/><path d="M10 9h4v7h-4z" fill="#162936"/><path d="M9 8h3v3H9z" fill="#fffbe0"/>',
  interact: '<path d="M6 13V5h3V2h3v2h3v2h3v5h3v7l-5 5H9l-7-9v-3h3z" fill="#d9a57f"/><path d="M7 6h2v8H7zm4-2h2v10h-2zm4 3h2v7h-2z" fill="#ffe0af"/><path d="M6 16l4 5h6l4-4v3l-4 4H9l-5-6z" fill="#9e6b56"/><path d="M9 22h8v2H9z" fill="#8ba7a4"/>',
  talk: '<path d="M8 2h9l3 4v8l-4 4v4H8v-5H5v-5H2l3-5z" fill="#dbad86"/><path d="M8 3h9l2 3H8L6 9H4z" fill="#8f634e"/><path d="M5 9h4v2H5z" fill="#283646"/><path d="M4 14h5v4H5z" fill="#804c45"/><path d="M5 14h5v2H5z" fill="#fff0c5"/><path d="M1 18h2v3H1m19-10h3v2h-3m-1 5 3 2" stroke="#e5c287" fill="#e5c287"/>',
  smell: '<path d="M11 2h7l1 4-3 3 1 8-3 4H7l-3-3 1-3 4-3z" fill="#d3a17d"/><path d="M12 3h3l-2 8-5 5H6l6-7z" fill="#ffe0af"/><path d="M7 17h3v2H7zm6 1h3v2h-3z" fill="#784f43"/><path d="M2 3v4l3 2v3m19-7-3 3v4" stroke="#c8ddd1" fill="none"/>',
  taste: '<path d="M2 8l5-4 5 2 5-2 5 4v7l-5 4H7l-5-4z" fill="#a05c59"/><path d="M3 8h18v6H3z" fill="#382c3e"/><path d="M4 8h16v3H4z" fill="#f1debd"/><path d="M9 12h8v8l-3 3h-3l-3-3z" fill="#e89693"/><path d="M12 13h2v7h-2z" fill="#b36471"/><path d="M3 6l4-3 5 2 5-2 4 3" stroke="#f2b2a3" fill="none"/>',
  inventory: '<path d="M7 3h10l2 5h3v14H2V8h3z" fill="#8b9b79"/><path d="M8 4h8v4H8z" fill="#243b40"/><path d="M3 9h18v5H3z" fill="#d0ba85"/><path d="M3 15h18v6H3z" fill="#a99567"/><path d="M10 12h4v5h-4z" fill="#ebdba4"/><path d="M5 17h2v3H5zm13 0h2v3h-2z" fill="#576850"/>',
  settings: '<path d="M9 1h6v4l3 1 3-2 3 5-4 2v3l4 2-3 5-3-2-3 1v4H9v-4l-3-1-3 2-3-5 4-2v-3L0 9l3-5 3 2 3-1z" fill="#9caeae"/><path d="M9 8h6l2 3v4l-3 3H9l-3-3v-4z" fill="#334b5a"/><path d="M10 9h4v2h-4z" fill="#e7dbc3"/>',
  empty: '<path d="M6 6h12v12H6z" fill="#53666a"/><path d="M8 8h8v8H8z" fill="#80918b"/><path d="M11 3h2v3h-2zm0 15h2v3h-2zM3 11h3v2H3zm15 0h3v2h-3z" fill="#b1b8a3"/>',
};
export type ControlIcon = keyof typeof glyphs;
export interface ControlArt { src: string; cursor: string }

// Cursor images live outside the DOM and do not inherit CSS filters.
export const cursorFilters = {
  classic: 'none',
  deluxe: 'saturate(1.35) contrast(1.1)',
  storybook: 'sepia(.46) saturate(1.3)',
  comic: 'saturate(1.7) contrast(1.35)',
  dark: 'grayscale(.68) brightness(1.15)',
  modern: 'hue-rotate(140deg) saturate(.9)',
} satisfies Record<NonNullable<Game['style']>, string>;

export function imageCursor(image: HTMLImageElement, style: Game['style'] = 'classic'): string {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create adventure cursors.');
  context.imageSmoothingEnabled = style === 'storybook' || style === 'modern';
  context.filter = cursorFilters[style];
  const scale = 44 / Math.max(image.naturalWidth, image.naturalHeight);
  const width = Math.round(image.naturalWidth * scale);
  const height = Math.round(image.naturalHeight * scale);
  context.drawImage(image, Math.floor((48 - width) / 2), Math.floor((48 - height) / 2), width, height);
  return `url("${canvas.toDataURL('image/png')}") 24 24, auto`;
}

export function controlSvg(name: ControlIcon, style: Game['style'] = 'classic'): string {
  const smooth = style === 'storybook' || style === 'modern';
  const outline = style === 'comic' ? 1.2 : .7;
  const size = smooth ? 48 : 24;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-1 -1 26 26" shape-rendering="${smooth ? 'geometricPrecision' : 'crispEdges'}"><g stroke="#182936" stroke-width="${outline}" stroke-linejoin="${smooth ? 'round' : 'miter'}">${glyphs[name]}</g></svg>`;
}

async function loadIcon(name: ControlIcon, style: Game['style']): Promise<ControlArt> {
  const src = `data:image/svg+xml,${encodeURIComponent(controlSvg(name, style))}`;
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error(`Could not load the ${name} control icon.`));
    image.src = src;
  });
  return { src, cursor: imageCursor(image, style) };
}

export async function loadControlArt(style?: Game['style']): Promise<Record<ControlIcon, ControlArt>> {
  const names = Object.keys(glyphs) as ControlIcon[];
  const entries = await Promise.all(names.map(async name => [name, await loadIcon(name, style)] as const));
  return Object.fromEntries(entries) as Record<ControlIcon, ControlArt>;
}

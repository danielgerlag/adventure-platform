const paths = {
  sound: 'M3 9h4l5-4v14l-5-4H3V9Zm13-2c4 3 4 7 0 10m3-13c6 5 6 11 0 16',
  target: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6M9 12h6m-3-3v6',
  save: 'M4 3h13l4 4v14H3V3Zm4 0v6h8V3M7 21v-8h10v8',
  restore: 'M4 8a9 9 0 1 1-1 8M4 2v6h6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  code: 'm8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18',
};
type IconName = keyof typeof paths;
export function icon(name: IconName): SVGSVGElement {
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
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}
export function button(text: string, className: string, click: () => void): HTMLButtonElement {
  const node = element('button', className, text);
  node.type = 'button';
  node.addEventListener('click', click);
  return node;
}

export function elementsIn(root: ParentNode) {
  return function requireElement<K extends keyof HTMLElementTagNameMap>(tag: K, id: string): HTMLElementTagNameMap[K] {
    const node = root.querySelector(`#${id}`);
    if (!(node instanceof HTMLElement) || node.tagName.toLowerCase() !== tag) throw new Error(`Missing ${tag}#${id}`);
    // The DOM tag check above proves the relationship the generic DOM API cannot retain.
    return node as HTMLElementTagNameMap[K];
  };
}

export function describeError(error: unknown): string { return error instanceof Error ? error.message : String(error); }

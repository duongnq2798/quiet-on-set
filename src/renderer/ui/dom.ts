// DOM helpers. Text goes in through textContent only; nothing with data uses innerHTML.
const lastText = new WeakMap<Node, string>();
const lastAttr = new WeakMap<Element, Map<string, string>>();

export function byId<T extends Element = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing #${id}`);
  return el as unknown as T;
}

/** Writes text only when it changed, so live regions and layout are not touched every frame. */
export function setText(el: Node, text: string): void {
  if (lastText.get(el) === text) return;
  lastText.set(el, text);
  el.textContent = text;
}

export function setAttr(el: Element, name: string, value: string | null): void {
  let m = lastAttr.get(el);
  if (!m) lastAttr.set(el, (m = new Map()));
  const key = value ?? '\u0000';
  if (m.get(name) === key) return;
  m.set(name, key);
  if (value === null) el.removeAttribute(name);
  else el.setAttribute(name, value);
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

const SVG = 'http://www.w3.org/2000/svg';
export function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string> = {}): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

export function show(el: HTMLElement, on: boolean): void {
  if (el.hidden === !on) return;
  el.hidden = !on;
}

/** "12.50" style timecode. */
export const tc = (s: number) => s.toFixed(2).padStart(5, '0');

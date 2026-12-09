const ATTR = 'teScriptSized';
const SELECTOR = '[data-te-script-sized]';

export function markScriptSized(el: HTMLElement): void {
  if (!el.dataset[ATTR]) el.dataset[ATTR] = '1';
}

export function unmarkScriptSized(el: HTMLElement): void {
  delete el.dataset[ATTR];
}

export function isScriptSized(el: Element): boolean {
  return el.closest(SELECTOR) !== null;
}

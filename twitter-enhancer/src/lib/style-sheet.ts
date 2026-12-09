export interface StyleSheetHandle {
  set(css: string): void;
  remove(): void;
}

const STYLE_ATTR = 'data-te-style';
const registry = new Map<string, StyleSheetHandle>();

function mount(id: string): HTMLStyleElement | null {
  const root = document.documentElement;
  if (!root) return null;
  const style = document.createElement('style');
  style.setAttribute(STYLE_ATTR, id);
  if (document.head) {
    document.head.appendChild(style);
    return style;
  }
  root.appendChild(style);
  const moveToHead = (): void => {
    if (style.isConnected && document.head && style.parentElement !== document.head) {
      document.head.appendChild(style);
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', moveToHead, { once: true });
  } else {
    moveToHead();
  }
  return style;
}

export function createStyleSheet(id: string): StyleSheetHandle {
  const existing = registry.get(id);
  if (existing) return existing;

  let element: HTMLStyleElement | null = null;
  let pending = '';
  let retryScheduled = false;

  const apply = (): void => {
    if (!pending) return;
    if (!element) element = mount(id);
    if (!element) return;
    if (element.textContent !== pending) element.textContent = pending;
  };

  const handle: StyleSheetHandle = {
    set(next: string): void {
      pending = next;
      if (!next) {
        handle.remove();
        return;
      }
      apply();
      if (!element && !retryScheduled) {
        retryScheduled = true;
        const retry = (): void => {
          retryScheduled = false;
          apply();
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', retry, { once: true });
        else setTimeout(retry, 0);
      }
    },
    remove(): void {
      pending = '';
      if (element) {
        element.remove();
        element = null;
      }
    },
  };

  registry.set(id, handle);
  return handle;
}

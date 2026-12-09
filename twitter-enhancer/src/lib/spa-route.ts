export interface RouteDetail {
  url: string;
}

export type RouteListener = (detail: RouteDetail) => void;

const ROUTE_EVENT = 'te:route';

export function onRouteChanged(listener: RouteListener): () => void {
  const handler = (event: Event): void => {
    const detail = (event as CustomEvent<RouteDetail>).detail;
    listener({ url: detail?.url ?? location.href });
  };
  document.addEventListener(ROUTE_EVENT, handler);
  return () => {
    document.removeEventListener(ROUTE_EVENT, handler);
  };
}

let started = false;

export function startRouteWatch(): void {
  if (started) return;
  started = true;

  const notify = (): void => {
    try {
      document.dispatchEvent(new CustomEvent<RouteDetail>(ROUTE_EVENT, {
        detail: { url: location.href },
      }));
    } catch {
    }
  };

  for (const method of ['pushState', 'replaceState'] as const) {
    const original = history[method];
    if (typeof original !== 'function') continue;
    history[method] = function patched(this: History, ...args: Parameters<History['pushState']>) {
      const result = original.apply(this, args);
      notify();
      return result;
    };
  }

  window.addEventListener('popstate', notify);
  window.addEventListener('hashchange', notify);
}

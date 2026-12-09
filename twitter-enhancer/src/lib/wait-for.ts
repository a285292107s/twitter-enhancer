export interface WaitForOptions {
  name?: string;
  stopIf?: (() => boolean) | null;
  timeout?: number;
}

const BACKGROUND_POLL_MS = 100;

export function waitFor<T>(probe: () => T | null | false | undefined, options: WaitForOptions = {}): Promise<T | null> {
  const { name = 'condition', stopIf = null, timeout = 0 } = options;
  return new Promise<T | null>((resolve) => {
    const startTime = Date.now();
    let rafId = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let settled = false;

    const stop = (value: T | null, reason: 'found' | 'stopIf' | 'timeout'): void => {
      if (settled) return;
      settled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId !== null) clearTimeout(timerId);
      if (reason === 'timeout') console.warn(`[twitter-enhancer] 等待 ${name} 超时（${timeout}ms）`);
      resolve(value);
    };

    const tick = (): void => {
      if (settled) return;
      const value = probe();
      if (value) {
        stop(value, 'found');
        return;
      }
      if (stopIf?.() === true) {
        stop(null, 'stopIf');
        return;
      }
      if (timeout > 0 && Date.now() - startTime >= timeout) {
        stop(null, 'timeout');
        return;
      }
      if (document.hidden || typeof requestAnimationFrame !== 'function') {
        timerId = setTimeout(tick, BACKGROUND_POLL_MS);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    tick();
  });
}

export function waitForElement<T extends Element = HTMLElement>(
  selector: string,
  options: WaitForOptions & { context?: ParentNode } = {},
): Promise<T | null> {
  const { context = document, name = selector, ...rest } = options;
  return waitFor<T>(() => context.querySelector<T>(selector), { ...rest, name });
}

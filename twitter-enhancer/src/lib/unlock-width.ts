import { onDomChanged } from './dom-watch';
import { createFrameQueue } from './frame-work';
import { isScriptSized } from './script-sized';
import { SEL } from './selectors';

const FLAG = 'teWidthUnlocked';

const CONTENT_UNIT = `${SEL.cell}, ${SEL.tweet}`;

export interface UnlockOptions {
  lockedRange?: [number, number];
  nativeWidth?: () => number;
  tolerance?: number;
  isActive?: () => boolean;
}

function isLockedValue(value: string, containerWidth: number, range: [number, number], opts: Required<UnlockOptions>): boolean {
  if (!value.endsWith('px')) return false;
  const n = Number.parseFloat(value);
  if (Number.isNaN(n) || n <= 0) return false;
  const [min, max] = range;
  return n >= min && n <= max && containerWidth - n >= opts.tolerance;
}

export function createWidthUnlocker(containerSelector: string, options: UnlockOptions = {}) {
  const opts: Required<UnlockOptions> = {
    lockedRange: options.lockedRange ?? [560, 660],
    nativeWidth: options.nativeWidth ?? (() => 0),
    tolerance: options.tolerance ?? 40,
    isActive: options.isActive ?? (() => true),
  };

  function lockedRange(): [number, number] {
    const [fallbackMin, fallbackMax] = opts.lockedRange;
    const native = opts.nativeWidth();
    if (!(native > 0)) return [fallbackMin, fallbackMax];
    const half = (fallbackMax - fallbackMin) / 2;
    return [native - half, native + half];
  }

  let touched: HTMLElement[] = [];
  let container: HTMLElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let unsubscribe: (() => void) | null = null;
  let resizeHandler: (() => void) | null = null;
  let visibilityHandler: (() => void) | null = null;
  let domContentLoadedHandler: (() => void) | null = null;
  let scannedWidth = -1;
  let stopped = true;
  let active = true;
  let pendingUnits: Set<Element> | null = null;
  const frameQueue = createFrameQueue('unlock-width');

  function reset(): void {
    for (const el of touched) {
      delete el.dataset[FLAG];
    }
    touched = [];
    pendingUnits = null;
    scannedWidth = -1;
  }

  function unlock(el: Element): void {
    if (!(el instanceof HTMLElement)) return;
    if (el.dataset[FLAG] || !container) return;
    if (isScriptSized(el)) return;
    const containerWidth = container.clientWidth;
    if (containerWidth <= 0) return;
    const style = getComputedStyle(el);
    const range = lockedRange();
    const widthLocked = isLockedValue(style.width, containerWidth, range, opts);
    const maxLocked = isLockedValue(style.maxWidth, containerWidth, range, opts);
    if (!widthLocked && !maxLocked) return;
    el.dataset[FLAG] = widthLocked ? 'fixed' : 'max';
    touched.push(el);
  }

  function considerUnit(unit: Element): void {
    if (!container || !unit.isConnected || !container.contains(unit)) return;
    for (let el: Element | null = unit; el && el !== container.parentElement; el = el.parentElement) {
      unlock(el);
    }
  }

  function runFrameWork(): void {
    if (stopped) return;
    if (!ensureActive()) return;
    if (!ensureContainer()) return;
    const units = pendingUnits;
    pendingUnits = null;
    if (units) {
      for (const unit of units) considerUnit(unit);
    }
  }

  function scanAll(): void {
    if (!container) return;
    for (const unit of container.querySelectorAll(CONTENT_UNIT)) considerUnit(unit);
  }

  function fullRescan(): void {
    reset();
    if (!ensureContainer()) return;
    scanAll();
  }

  function ensureActive(): boolean {
    const next = opts.isActive();
    if (next === active) return next;
    active = next;
    if (next) fullRescan();
    else reset();
    return next;
  }

  function ensureContainer(): HTMLElement | null {
    if (container && container.isConnected) return container;
    container = document.querySelector<HTMLElement>(containerSelector);
    if (!container) return null;

    reset();
    resizeObserver?.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        if (!container || stopped) return;
        const w = container.clientWidth;
        if (Math.abs(w - scannedWidth) > opts.tolerance) {
          scannedWidth = w;
          fullRescan();
        }
      });
      resizeObserver.observe(container);
    }
    scannedWidth = container.clientWidth;
    scanAll();
    return container;
  }

  function collectUnits(node: Element): void {
    if (!node.isConnected) return;
    if (!pendingUnits) pendingUnits = new Set();
    if (node.matches(CONTENT_UNIT)) pendingUnits.add(node);
    for (const unit of node.querySelectorAll(CONTENT_UNIT)) pendingUnits.add(unit);
  }

  return {
    start(): void {
      stopped = false;
      active = opts.isActive();
      if (ensureActive()) fullRescan();
      domContentLoadedHandler = () => {
        if (ensureActive()) fullRescan();
      };
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', domContentLoadedHandler, { once: true });
      }
      unsubscribe = onDomChanged(({ added, overflow: hadOverflow }) => {
        if (stopped) return;
        if (!ensureActive()) return;
        if (!container || !container.isConnected) {
          fullRescan();
          return;
        }
        if (hadOverflow) {
          fullRescan();
          return;
        }
        for (const node of added) {
          if (!container.contains(node)) continue;
          collectUnits(node);
        }
        if (pendingUnits) frameQueue.schedule('units', runFrameWork);
      });
      resizeHandler = () => {
        if (ensureActive()) fullRescan();
      };
      window.addEventListener('resize', resizeHandler);
      visibilityHandler = () => {
        if (!document.hidden && ensureActive()) fullRescan();
      };
      document.addEventListener('visibilitychange', visibilityHandler);
    },
    sync(): void {
      if (stopped) return;
      if (!ensureActive()) return;
      fullRescan();
    },
    stop(): void {
      stopped = true;
      resizeObserver?.disconnect();
      resizeObserver = null;
      unsubscribe?.();
      unsubscribe = null;
      if (domContentLoadedHandler) document.removeEventListener('DOMContentLoaded', domContentLoadedHandler);
      if (resizeHandler) window.removeEventListener('resize', resizeHandler);
      if (visibilityHandler) document.removeEventListener('visibilitychange', visibilityHandler);
      reset();
      container = null;
    },
  };
}

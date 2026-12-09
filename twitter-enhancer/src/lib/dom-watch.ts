import { SEL, LOGO_SELECTOR } from './selectors';

export interface DomWatchDetail {
  count: number;
  samples: MutationRecord[];
  added: Element[];
  overflow: boolean;
  structural: boolean;
}

export type DomWatchListener = (detail: DomWatchDetail) => void;

const FLUSH_MS = 120;
const ADDED_POOL_LIMIT = 3000;
const SAMPLE_LIMIT = 8;

const PRIMARY_SELECTOR = SEL.primaryColumn;
const SIDEBAR_SELECTOR = SEL.sidebarColumn;

let lastPrimary: Element | null = null;
let lastSidebar: Element | null = null;
let lastRow: Element | null = null;
let lastLogo: Element | null = null;

function structuralAnchorChanged(): boolean {
  const primary = document.querySelector(PRIMARY_SELECTOR);
  const sidebar = document.querySelector(SIDEBAR_SELECTOR);
  const row = primary?.parentElement ?? null;
  const logo = document.querySelector(LOGO_SELECTOR);
  if (
    primary === lastPrimary &&
    sidebar === lastSidebar &&
    row === lastRow &&
    logo === lastLogo
  ) {
    return false;
  }
  lastPrimary = primary;
  lastSidebar = sidebar;
  lastRow = row;
  lastLogo = logo;
  return true;
}

let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let observer: MutationObserver | null = null;

let count = 0;
let samples: MutationRecord[] = [];
let addedPool: Element[] = [];
let overflow = false;
let structuralPending = false;
const listeners = new Set<DomWatchListener>();

function scheduleFlush(): void {
  if (timer !== null) return;
  timer = setTimeout(() => {
    timer = null;
    flush();
  }, FLUSH_MS);
}

function flush(): void {
  if (count === 0 && addedPool.length === 0) return;
  const detail: DomWatchDetail = {
    count,
    samples,
    added: addedPool,
    overflow,
    structural: structuralPending,
  };
  count = 0;
  samples = [];
  addedPool = [];
  overflow = false;
  structuralPending = false;
  for (const listener of [...listeners]) {
    try {
      listener(detail);
    } catch (error) {
      console.error('[twitter-enhancer] dom-watch 订阅方执行失败', error);
    }
  }
}

export function startDomWatch(): void {
  if (started) return;
  started = true;
  try {
    observer = new MutationObserver((records) => {
      count += records.length;
      for (const record of records) {
        if (samples.length < SAMPLE_LIMIT) samples.push(record);
        for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          if (addedPool.length >= ADDED_POOL_LIMIT) {
            overflow = true;
            continue;
          }
          addedPool.push(node);
        }
      }
      if (structuralAnchorChanged()) {
        structuralPending = true;
        flushDomWatch();
      } else {
        scheduleFlush();
      }
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) flushDomWatch();
    });
  } catch (error) {
    console.error('[twitter-enhancer] 无法建立 DOM 观察器', error);
    observer = null;
  }
}

export function onDomChanged(listener: DomWatchListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function flushDomWatch(): void {
  if (timer !== null) {
    clearTimeout(timer);
    timer = null;
  }
  flush();
}

export function dispatchLayoutEvent(): void {
  try {
    document.dispatchEvent(new CustomEvent('te:layout'));
  } catch {
  }
}

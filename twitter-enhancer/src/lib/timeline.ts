import { SEL } from './selectors';
import { onDomChanged } from './dom-watch';
import { onRouteChanged } from './spa-route';
import { currentPagePath, pagePathChanged } from './page';
import { waitFor } from './wait-for';

const TIMELINE_NEW = `${SEL.primaryColumn} section > h1 + div[aria-label] > div`;
const TIMELINE_LEGACY = `${SEL.primaryColumn} div[aria-label] > div`;

const TIMELINE_EVENT = 'te:timeline';
const STATE_ATTR = 'teTimelineState';

type TimelineState = 'none' | 'placeholder' | 'ready';

export type TimelineChangeReason = 'appeared' | 'replaced';

export interface TimelineDetail {
  root: HTMLElement;
  reason: TimelineChangeReason;
}

interface Resolution {
  root: HTMLElement;
  scroller: boolean;
}

let root: HTMLElement | null = null;
let waiting = false;
let started = false;

function resolve(): Resolution | null {
  const primary = document.querySelector<HTMLElement>(SEL.primaryColumn);
  if (!primary) return null;
  const fresh = document.querySelector<HTMLElement>(TIMELINE_NEW);
  if (fresh) return { root: fresh, scroller: true };
  const legacy = document.querySelector<HTMLElement>(TIMELINE_LEGACY);
  if (legacy) return { root: legacy, scroller: true };
  return { root: primary, scroller: false };
}

function isPlaceholder(el: HTMLElement): boolean {
  return !el.hasAttribute('style') && el.querySelector(SEL.cell) === null;
}

export function getTimelineRoot(): HTMLElement | null {
  return root;
}

let lastState: TimelineState | null = null;

function writeState(state: TimelineState): void {
  if (state === lastState) return;
  lastState = state;
  try {
    document.documentElement.dataset[STATE_ATTR] = state;
  } catch {
  }
}

export function onTimelineChanged(listener: (detail: TimelineDetail) => void): () => void {
  const handler = (event: Event): void => {
    const detail = (event as CustomEvent<TimelineDetail>).detail;
    if (detail?.root) listener(detail);
  };
  document.addEventListener(TIMELINE_EVENT, handler);
  return () => {
    document.removeEventListener(TIMELINE_EVENT, handler);
  };
}

function publish(next: HTMLElement): void {
  writeState('ready');
  if (next === root) return;
  const reason: TimelineChangeReason = root ? 'replaced' : 'appeared';
  root = next;
  try {
    document.dispatchEvent(new CustomEvent<TimelineDetail>(TIMELINE_EVENT, { detail: { root: next, reason } }));
  } catch {
  }
}

function waitForRealTimeline(placeholder: HTMLElement): void {
  if (waiting) return;
  waiting = true;
  const path = currentPagePath();
  void waitFor<HTMLElement>(
    () => {
      const resolved = resolve();
      if (!resolved || !resolved.scroller) return null;
      if (resolved.root === placeholder) return isPlaceholder(placeholder) ? null : placeholder;
      return resolved.root;
    },
    { name: 'timeline', stopIf: pagePathChanged(path) },
  ).then((found) => {
    waiting = false;
    if (found) publish(found);
    else if (root) writeState('ready');
    else writeState('none');
  });
}

function refresh(): void {
  const resolved = resolve();
  if (!resolved) {
    root = null;
    writeState('none');
    return;
  }
  const { root: next, scroller } = resolved;
  if (next === root) {
    writeState('ready');
    return;
  }
  if (scroller && isPlaceholder(next)) {
    writeState('placeholder');
    waitForRealTimeline(next);
    return;
  }
  publish(next);
}

export function startTimelineWatch(): void {
  if (started) return;
  started = true;
  refresh();
  onDomChanged(() => refresh());
  onRouteChanged(() => refresh());
}

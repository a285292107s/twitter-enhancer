import { onRouteChanged } from './spa-route';

export type PageKind =
  | 'home'
  | 'profile'
  | 'status'
  | 'search'
  | 'notifications'
  | 'explore'
  | 'messages'
  | 'grok'
  | 'compose'
  | 'settings'
  | 'other';

export interface PageDetail {
  kind: PageKind;
  path: string;
  previous: PageKind;
}

const MESSAGES_RE = /^\/(?:i\/chat|messages)(?:\/|$)/;
const GROK_RE = /^\/i\/grok(?:\/|$)/;
const STATUS_RE = /^\/[^/]+\/status\/\d+/;
const STATUS_PATH_RE = /^(\/[^/]+\/status\/\d+)/;
const PROFILE_RE = /^\/[A-Za-z0-9_]{1,20}(?:\/[A-Za-z0-9_-]+)?\/?$/;
const RESERVED_ROOTS = new Set([
  'home',
  'explore',
  'search',
  'notifications',
  'messages',
  'settings',
  'compose',
  'i',
  'hashtag',
  'jobs',
]);

export function classifyPath(pathname: string): PageKind {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (MESSAGES_RE.test(path)) return 'messages';
  if (GROK_RE.test(path)) return 'grok';
  if (path === '/compose' || path.startsWith('/compose/')) return 'compose';
  if (path === '/settings' || path.startsWith('/settings/')) return 'settings';
  if (path === '/home' || path.startsWith('/home/')) return 'home';
  if (path === '/explore' || path.startsWith('/explore/')) return 'explore';
  if (path === '/search' || path.startsWith('/search/') || path.startsWith('/hashtag/')) return 'search';
  if (path === '/notifications' || path.startsWith('/notifications/')) return 'notifications';
  if (STATUS_RE.test(path)) return 'status';
  const root = path.split('/')[1] ?? '';
  if (PROFILE_RE.test(path) && root !== '' && !RESERVED_ROOTS.has(root)) return 'profile';
  return 'other';
}

export function isTimelinePage(kind: PageKind): boolean {
  return (
    kind === 'home' ||
    kind === 'profile' ||
    kind === 'status' ||
    kind === 'search' ||
    kind === 'notifications' ||
    kind === 'explore'
  );
}

const PAGE_EVENT = 'te:page';
const PAGE_ATTR = 'tePage';

let lastPath = '';
let lastKind: PageKind = 'other';
let started = false;

export function currentPageKind(): PageKind {
  const path = location.pathname;
  if (path !== lastPath) {
    lastPath = path;
    lastKind = classifyPath(path);
  }
  return lastKind;
}

export function currentPagePath(): string {
  currentPageKind();
  return lastPath;
}

export function currentStatusPath(): string | null {
  if (currentPageKind() !== 'status') return null;
  return STATUS_PATH_RE.exec(location.pathname)?.[1] ?? null;
}

function publish(): void {
  const path = location.pathname;
  const kind = classifyPath(path);
  const previous = lastKind;
  const changed = kind !== previous || path !== lastPath;
  lastPath = path;
  lastKind = kind;
  try {
    document.documentElement.dataset[PAGE_ATTR] = kind;
  } catch {
  }
  if (!changed) return;
  try {
    document.dispatchEvent(new CustomEvent<PageDetail>(PAGE_EVENT, { detail: { kind, path, previous } }));
  } catch {
  }
}

export function startPageWatch(): void {
  if (started) return;
  started = true;
  publish();
  onRouteChanged(() => publish());
}

export function onPageKindChanged(listener: (detail: PageDetail) => void): () => void {
  const handler = (event: Event): void => {
    const detail = (event as CustomEvent<PageDetail>).detail;
    listener(detail ?? { kind: currentPageKind(), path: currentPagePath(), previous: 'other' });
  };
  document.addEventListener(PAGE_EVENT, handler);
  return () => {
    document.removeEventListener(PAGE_EVENT, handler);
  };
}

export function pagePathChanged(path: string): () => boolean {
  return () => location.pathname !== path;
}

import { CONFIG } from '../config';
import { createToggle } from '../lib/toggle';
import { createFrameQueue } from '../lib/frame-work';
import { onDomChanged } from '../lib/dom-watch';
import { onRouteChanged } from '../lib/spa-route';
import { SEL } from '../lib/selectors';
import './nav-tabs.css';

const ENABLED_ATTR = 'teNavHide';
const ITEM_ATTR = 'teNavHidden';
const ID_PREFIX = 'nav-hide-';
const GROUP = '左栏';

let enabled = CONFIG.nav.hideEnabledByDefault;

interface RowKey {
  attr: 'data-testid' | 'href';
  value: string;
}

const rows = new Map<string, { key: RowKey; hidden: boolean }>();

function keyOf(row: Element): RowKey | null {
  const testid = row.getAttribute('data-testid');
  if (testid) return { attr: 'data-testid', value: testid };
  const href = row.getAttribute('href');
  if (href) return { attr: 'href', value: href };
  return null;
}

function slugOf(key: RowKey): string {
  const raw =
    key.attr === 'data-testid'
      ? key.value.replace(/^AppTabBar_/, '').replace(/_(?:Link|Menu)$/, '')
      : key.value.replace(/^https?:\/\/[^/]+/, '');
  return raw
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
}

function navRows(): Element[] {
  const anchor = document.querySelector(SEL.navTabAnchor);
  const nav = anchor?.closest('nav');
  if (!nav) return [];
  return [...nav.children].filter(
    (child) => child.tagName === 'A' || child.tagName === 'BUTTON',
  );
}

function labelOf(row: Element): string {
  const aria = row.getAttribute('aria-label')?.trim();
  if (aria) return aria;
  return (row.textContent ?? '').trim();
}

function applyToKey(key: RowKey, hidden: boolean): void {
  for (const row of navRows()) {
    if (row.getAttribute(key.attr) !== key.value) continue;
    if (hidden && enabled) (row as HTMLElement).dataset[ITEM_ATTR] = '1';
    else delete (row as HTMLElement).dataset[ITEM_ATTR];
  }
}

const frameQueue = createFrameQueue('nav-tabs');

function scan(): void {
  for (const row of navRows()) {
    const key = keyOf(row);
    if (!key) continue;
    const slug = slugOf(key);
    if (!slug) continue;
    const known = rows.get(slug);
    if (known) {
      if (known.hidden && enabled) (row as HTMLElement).dataset[ITEM_ATTR] = '1';
      else delete (row as HTMLElement).dataset[ITEM_ATTR];
      continue;
    }
    const entry = { key, hidden: false };
    rows.set(slug, entry);
    createToggle({
      id: `${ID_PREFIX}${slug}`,
      group: GROUP,
      label: `隐藏「${labelOf(row)}」`,
      description: '左栏不显示这一项（X 自己的页面与入口不受影响）',
      default: false,
      apply: (hidden) => {
        entry.hidden = hidden;
        applyToKey(entry.key, hidden);
      },
    });
  }
}

function scheduleScan(): void {
  frameQueue.schedule('scan', scan);
}

function mayAffectNav(node: Element): boolean {
  if (node.matches?.(SEL.navTabAnchor) || node.querySelector?.(SEL.navTabAnchor)) return true;
  const nav = node.closest?.('nav');
  if (!nav) return false;
  const anchor = document.querySelector(SEL.navTabAnchor);
  return !!anchor && nav.contains(anchor);
}

function applyEnabled(value: boolean): void {
  enabled = value;
  document.documentElement.dataset[ENABLED_ATTR] = value ? 'on' : 'off';
  for (const entry of rows.values()) applyToKey(entry.key, entry.hidden);
}

export function enableNavTabs(): void {
  createToggle({
    id: 'nav-hide',
    group: GROUP,
    label: '隐藏导航项',
    description: '总开关：下面每一项对应左栏的一个 tab，关掉后左栏恢复原样',
    default: CONFIG.nav.hideEnabledByDefault,
    apply: applyEnabled,
  });

  scan();
  scheduleScan();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleScan, { once: true });
  }
  window.addEventListener('load', scheduleScan, { once: true });

  onDomChanged(({ added, overflow: hadOverflow }) => {
    if (hadOverflow) {
      scheduleScan();
      return;
    }
    for (const node of added) {
      if (mayAffectNav(node)) {
        scheduleScan();
        return;
      }
    }
  });

  onRouteChanged(scheduleScan);
}

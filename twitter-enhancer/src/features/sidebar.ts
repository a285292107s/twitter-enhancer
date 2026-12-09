import { CONFIG } from '../config';
import { createToggle } from '../lib/toggle';
import { setSidebarHidden } from '../lib/gate';
import { onDomChanged, dispatchLayoutEvent } from '../lib/dom-watch';
import { onRouteChanged } from '../lib/spa-route';
import { SEL } from '../lib/selectors';
import './sidebar.css';

const SIDEBAR = SEL.sidebarColumn;

function findSidebar(): HTMLElement | null {
  return document.querySelector<HTMLElement>(SIDEBAR);
}

let anchoredSidebar: HTMLElement | null = null;
let anchoredRow: HTMLElement | null = null;

function resetSidebarAnchor(): void {
  if (anchoredSidebar) {
    anchoredSidebar.style.removeProperty('margin-left');
    anchoredSidebar = null;
  }
  if (anchoredRow) {
    anchoredRow.style.removeProperty('justify-content');
    anchoredRow = null;
  }
}

function applySidebarGap(): void {
  const sidebar = findSidebar();
  const row = sidebar?.parentElement ?? null;
  if (!CONFIG.sidebar.anchorSidebar || hidden || !sidebar || !row) {
    resetSidebarAnchor();
    return;
  }
  row.style.justifyContent = 'flex-start';
  sidebar.style.marginLeft = `${CONFIG.sidebar.gap}px`;
  anchoredSidebar = sidebar;
  anchoredRow = row;
}

let hidden = CONFIG.sidebar.hiddenByDefault;

function applyHidden(value: boolean): void {
  hidden = value;
  setSidebarHidden(value);
  applySidebarGap();
  dispatchLayoutEvent();
}

export function enableSidebar(): void {
  const sidebarToggle = createToggle({
    id: 'sidebar',
    group: '布局',
    label: '隐藏右侧栏',
    description: '开启后隐藏右栏，把横向空间让给主列；关掉则显示右栏并钉在主列右侧 30px',
    shortcut: 'Alt+B',
    default: CONFIG.sidebar.hiddenByDefault,
    apply: applyHidden,
  });

  applySidebarGap();
  window.addEventListener('load', applySidebarGap, { once: true });

  onDomChanged(({ added, overflow: hadOverflow, structural }) => {
    if (hadOverflow || structural) {
      applySidebarGap();
      return;
    }
    for (const node of added) {
      if (node.matches?.(SIDEBAR) || node.querySelector?.(SIDEBAR)) {
        applySidebarGap();
        return;
      }
    }
  });

  onRouteChanged(applySidebarGap);

  document.addEventListener('te:layout', applySidebarGap);

  window.addEventListener('keydown', (event) => {
    if (!event.altKey || event.code !== 'KeyB') return;
    sidebarToggle.toggle();
    event.preventDefault();
  });
}

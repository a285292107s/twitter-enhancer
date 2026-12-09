import { CONFIG } from '../config';
import { createToggle } from '../lib/toggle';
import { createFrameQueue } from '../lib/frame-work';
import { isSidebarHidden, isWideTimeline, setWideTimeline } from '../lib/gate';
import { createWidthUnlocker } from '../lib/unlock-width';
import { onDomChanged, dispatchLayoutEvent } from '../lib/dom-watch';
import { onRouteChanged } from '../lib/spa-route';
import { currentPageKind, onPageKindChanged } from '../lib/page';
import { SEL } from '../lib/selectors';
import './timeline-width.css';

const PRIMARY_COLUMN = SEL.primaryColumn;
const SIDEBAR_COLUMN = SEL.sidebarColumn;
const MIN_WIDTH = 600;
const EDGE = 16;
const WIDTH_GUARD_TOLERANCE = 1;
function isChatRoute(): boolean {
  return currentPageKind() === 'messages';
}

let wide = CONFIG.timelineWide;
let lastEnabled: boolean | null = null;
let lastTarget = 0;
let lastMinWidth = '';
let lastRow: HTMLElement | null = null;
const widenedByUs = new WeakSet<Element>();
let unlocker: ReturnType<typeof createWidthUnlocker> | null = null;

let nativeColumnWidth = 0;

function disableTimelineLayout(row: HTMLElement | null): void {
  if (lastEnabled === false) return;
  if (row) clearRowStyle(row);
  if (lastRow && lastRow !== row) clearRowStyle(lastRow);
  lastRow = null;
  lastTarget = 0;
  lastMinWidth = '';
  lastEnabled = false;
  setWideTimeline(false);
  dispatchLayoutEvent();
}

function clearRowStyle(row: HTMLElement | null): void {
  if (!row) return;
  row.style.removeProperty('min-width');
  row.removeAttribute('data-te-row');
}

function findRowSidebar(row: HTMLElement): HTMLElement | null {
  for (const child of Array.from(row.children)) {
    if (child.matches(SIDEBAR_COLUMN)) return child as HTMLElement;
  }
  return null;
}

function hasRowSidebar(): boolean {
  const primary = document.querySelector<HTMLElement>(PRIMARY_COLUMN);
  const row = primary?.parentElement;
  return !!row && findRowSidebar(row) !== null;
}

function sidebarReservedMargin(sidebar: HTMLElement): number {
  return Number.parseFloat(getComputedStyle(sidebar).marginRight) || 0;
}

function sidebarVisibleOuter(sidebar: HTMLElement): number {
  if (sidebar.getClientRects().length === 0) return 0;
  return sidebar.getBoundingClientRect().width + sidebarReservedMargin(sidebar) + CONFIG.sidebar.gap;
}

function timelineTarget(row: HTMLElement, sidebar: HTMLElement, hidden: boolean): number {
  if (hidden) {
    const rowWidth = row.clientWidth;
    if (rowWidth <= 0) return 0;
    return Math.max(MIN_WIDTH, Math.round(rowWidth - sidebarReservedMargin(sidebar)));
  }
  const available =
    window.innerWidth - row.getBoundingClientRect().left - EDGE - sidebarVisibleOuter(sidebar);
  return Math.max(MIN_WIDTH, Math.min(CONFIG.timelineWidth, Math.round(available)));
}

function writeTimelineLayout(): void {
  const root = document.documentElement;
  const primary = document.querySelector<HTMLElement>(PRIMARY_COLUMN);
  const row = primary?.parentElement ?? null;

  if (isChatRoute()) {
    disableTimelineLayout(row);
    return;
  }

  if (!primary || !row) return;

  const sidebar = findRowSidebar(row);
  if (!sidebar) {
    disableTimelineLayout(row);
    return;
  }

  if (lastRow && lastRow !== row) clearRowStyle(lastRow);

  const hidden = isSidebarHidden();
  const target = timelineTarget(row, sidebar, hidden);
  if (target <= 0) return;

  const primaryWidth = primary.getBoundingClientRect().width;
  if (!isWideTimeline() && primaryWidth > 0) {
    nativeColumnWidth = primaryWidth;
  }
  if (!widenedByUs.has(primary) && primaryWidth > target + WIDTH_GUARD_TOLERANCE) {
    disableTimelineLayout(row);
    return;
  }

  if (!wide || window.innerWidth < CONFIG.timelineBreakpoint) {
    disableTimelineLayout(row);
    return;
  }
  setWideTimeline(true);

  const wantRowStyle = !hidden;
  const minWidth = wantRowStyle ? `${Math.round(target + sidebarVisibleOuter(sidebar))}px` : '';
  const rowStyleChanged = wantRowStyle ? lastRow !== row : lastRow !== null;

  const changed = lastEnabled !== true;
  const geometryChanged = changed || rowStyleChanged || target !== lastTarget || minWidth !== lastMinWidth;
  lastEnabled = true;
  lastTarget = target;
  lastMinWidth = minWidth;
  if (!geometryChanged) return;

  root.style.setProperty('--te-timeline-width', `${target}px`);
  root.dataset.teTimelineWidth = String(target);
  widenedByUs.add(primary);
  if (wantRowStyle) {
    row.style.minWidth = minWidth;
    row.dataset.teRow = '1';
    lastRow = row;
  } else if (lastRow) {
    clearRowStyle(lastRow);
    lastRow = null;
  }

  dispatchLayoutEvent();
}

function applyTimelineLayout(): void {
  writeTimelineLayout();
  unlocker?.sync();
}

export function enableTimelineWidth(): void {
  unlocker = createWidthUnlocker(PRIMARY_COLUMN, {
    lockedRange: CONFIG.lockedWidthRange,
    nativeWidth: () => nativeColumnWidth,
    isActive: isWideTimeline,
  });
  unlocker.start();

  const layoutQueue = createFrameQueue('timeline-width');
  const scheduleLayout = (): void => {
    layoutQueue.schedule('layout', applyTimelineLayout);
  };

  createToggle({
    id: 'timeline-wide',
    group: '布局',
    label: '宽时间线',
    description: '主列铺满 X 内容区；右栏显示时最多放宽到 800px',
    default: CONFIG.timelineWide,
    apply: (value) => {
      wide = value;
      applyTimelineLayout();
    },
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleLayout, { once: true });
  }
  window.addEventListener('load', scheduleLayout, { once: true });
  window.addEventListener('resize', scheduleLayout);
  document.addEventListener('te:layout', scheduleLayout);
  onRouteChanged(() => scheduleLayout());
  onPageKindChanged(() => applyTimelineLayout());

  let hadPrimary = document.querySelector(PRIMARY_COLUMN) !== null;
  let hadSidebar = document.querySelector(SIDEBAR_COLUMN) !== null;
  let hadRowSidebar = hasRowSidebar();
  onDomChanged(({ overflow: hadOverflow, structural }) => {
    const nowPrimary = document.querySelector(PRIMARY_COLUMN) !== null;
    const nowSidebar = document.querySelector(SIDEBAR_COLUMN) !== null;
    const nowRowSidebar = hasRowSidebar();
    const relevant =
      hadOverflow ||
      structural ||
      nowPrimary !== hadPrimary ||
      nowSidebar !== hadSidebar ||
      nowRowSidebar !== hadRowSidebar;
    hadPrimary = nowPrimary;
    hadSidebar = nowSidebar;
    hadRowSidebar = nowRowSidebar;
    if (!relevant) return;
    if (structural) applyTimelineLayout();
    else scheduleLayout();
  });
}

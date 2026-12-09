const TIMELINE_ATTR = 'teTimeline';
const TIMELINE_WIDE = 'wide';
const SIDEBAR_ATTR = 'teSidebar';
const SIDEBAR_ON = 'on';
const SIDEBAR_OFF = 'off';

export function setWideTimeline(wide: boolean): void {
  document.documentElement.dataset[TIMELINE_ATTR] = wide ? TIMELINE_WIDE : 'off';
}

export function isWideTimeline(): boolean {
  return document.documentElement.dataset[TIMELINE_ATTR] === TIMELINE_WIDE;
}

export function setSidebarHidden(hidden: boolean): void {
  document.documentElement.dataset[SIDEBAR_ATTR] = hidden ? SIDEBAR_OFF : SIDEBAR_ON;
}

export function isSidebarHidden(): boolean {
  return document.documentElement.dataset[SIDEBAR_ATTR] === SIDEBAR_OFF;
}

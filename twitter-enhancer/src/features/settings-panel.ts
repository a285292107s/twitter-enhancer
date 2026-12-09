import { CONFIG } from '../config';
import {
  getSettings,
  notifySettingsChanged,
  onSettingsChanged,
  type RangeSetting,
  type SettingItem,
  type ToggleSetting,
} from '../lib/settings';
import { onDomChanged } from '../lib/dom-watch';
import { onRouteChanged } from '../lib/spa-route';
import { waitForElement } from '../lib/wait-for';
import { createStyleSheet } from '../lib/style-sheet';
import { SEL } from '../lib/selectors';
import './settings-panel.css';

const ROOT_CLASS = 'te-settings-root';
const FAB_CLASS = 'te-settings-fab';
const OVERLAY_CLASS = 'te-settings-overlay';
const OPEN_ATTR = 'data-te-settings-open';
const DRAWER_SELECTORS = [SEL.grokDrawer, SEL.chatDrawer];
const LOOK_SOURCE_SELECTORS = [SEL.grokDrawerHeader, `${SEL.chatDrawer} button`];
const FAB_MIN_SIZE = 40;
const FAB_MAX_SIZE = 80;

const fabSheet = createStyleSheet('settings-fab');

function renderFabSheet(): void {
  const { right, fallbackBottom, fab } = CONFIG.settings;
  fabSheet.set(
    '.te-settings-fab{' +
      `right:${right}px;bottom:${fallbackBottom}px;` +
      `width:${fab.size}px;height:${fab.size}px;border-radius:${fab.radius}px;` +
      `--te-set-fab-icon:${fab.iconSize}px;` +
      '}',
  );
}

const GEAR_ICON = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"
       stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3.2"></circle>
    <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6h.09A1.7 1.7 0 0 0 10.12 3.04V3a2 2 0 1 1 4 0v.09A1.7 1.7 0 0 0 15.15 4.6a1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.09a1.7 1.7 0 0 0 1.56 1.03H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.03z"></path>
  </svg>`;

const CLOSE_ICON = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
       stroke-linecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18"></path>
  </svg>`;

let root: HTMLElement | null = null;
let fab: HTMLButtonElement | null = null;
let overlay: HTMLElement | null = null;
let dialog: HTMLElement | null = null;
let opened = false;
let renderedIds = '';

const resizeObserver =
  typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => anchorFab()) : null;
const observedDrawers = new Set<Element>();

function observeDrawers(): void {
  if (!resizeObserver) return;
  for (const el of observedDrawers) resizeObserver.unobserve(el);
  observedDrawers.clear();
  for (const selector of DRAWER_SELECTORS) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    resizeObserver.observe(el);
    observedDrawers.add(el);
  }
}

function findLookSource(): HTMLElement | null {
  for (const selector of LOOK_SOURCE_SELECTORS) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el || el.tagName !== 'BUTTON') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < FAB_MIN_SIZE || rect.width > FAB_MAX_SIZE) continue;
    if (Math.abs(rect.width - rect.height) > 1) continue;
    if (el.matches(':hover')) continue;
    return el;
  }
  return null;
}

function syncFabLook(): void {
  if (!fab) return;
  const { size, radius, iconSize } = CONFIG.settings.fab;
  fab.style.width = `${size}px`;
  fab.style.height = `${size}px`;
  fab.style.borderRadius = `${radius}px`;
  fab.style.setProperty('--te-set-fab-icon', `${iconSize}px`);

  const source = findLookSource();
  if (!source) return;
  const computed = getComputedStyle(source);
  if (!computed.backgroundColor || computed.backgroundColor === 'rgba(0, 0, 0, 0)') return;

  const rect = source.getBoundingClientRect();
  const round = (value: number): number => Math.round(value);
  fab.style.width = `${round(rect.width)}px`;
  fab.style.height = `${round(rect.height)}px`;
  fab.style.borderRadius = computed.borderRadius;
  fab.style.backgroundColor = computed.backgroundColor;
  fab.style.borderWidth = computed.borderTopWidth;
  fab.style.borderStyle = computed.borderTopStyle;
  fab.style.borderColor = computed.borderTopColor;
  fab.style.boxShadow = computed.boxShadow;
  fab.style.color = computed.color;
  const icon = source.querySelector('svg');
  if (icon) {
    const iconRect = icon.getBoundingClientRect();
    if (iconRect.width > 0) fab.style.setProperty('--te-set-fab-icon', `${round(iconRect.width)}px`);
  }
}

function anchorFab(): void {
  if (!fab) return;
  const { right, gap, fallbackBottom } = CONFIG.settings;
  let top = Number.POSITIVE_INFINITY;
  for (const selector of DRAWER_SELECTORS) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) continue;
    if (rect.top < top) top = rect.top;
  }
  fab.style.right = `${right}px`;
  fab.style.bottom = `${Number.isFinite(top) ? Math.round(window.innerHeight - top + gap) : fallbackBottom}px`;
  syncFabLook();
  observeDrawers();
}

function buildFab(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = FAB_CLASS;
  button.title = '页面优化设置';
  button.setAttribute('aria-label', '页面优化设置');
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.innerHTML = GEAR_ICON;
  button.addEventListener('click', () => {
    if (opened) closePanel();
    else openPanel();
  });
  return button;
}

function buildSwitch(item: ToggleSetting): HTMLButtonElement {
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'te-settings-switch';
  toggle.setAttribute('role', 'switch');
  toggle.setAttribute('aria-label', item.label);
  toggle.addEventListener('click', () => {
    item.toggle();
    notifySettingsChanged();
  });
  return toggle;
}

function buildRange(item: RangeSetting): HTMLElement {
  const control = document.createElement('div');
  control.className = 'te-settings-range';

  const readout = document.createElement('span');
  readout.className = 'te-settings-range-value';
  readout.textContent = item.format(item.getValue());

  const input = document.createElement('input');
  input.type = 'range';
  input.className = 'te-settings-range-input';
  input.setAttribute('aria-label', item.label);
  input.min = String(item.min);
  input.max = String(item.max);
  input.step = String(item.step);
  input.value = String(item.getValue());
  input.addEventListener('input', () => {
    item.setValue(Number(input.value));
    notifySettingsChanged();
  });

  control.appendChild(readout);
  control.appendChild(input);
  return control;
}

function buildRow(item: SettingItem): HTMLElement {
  const row = document.createElement('div');
  row.className = 'te-settings-row';
  row.dataset.teSetting = item.id;

  const text = document.createElement('div');
  text.className = 'te-settings-text';

  const label = document.createElement('span');
  label.className = 'te-settings-label';
  label.textContent = item.label;
  if (item.shortcut) {
    const kbd = document.createElement('kbd');
    kbd.className = 'te-settings-kbd';
    kbd.textContent = item.shortcut;
    label.appendChild(kbd);
  }
  text.appendChild(label);

  const desc = document.createElement('span');
  desc.className = 'te-settings-desc';
  desc.textContent = item.description;
  text.appendChild(desc);

  row.appendChild(text);
  row.appendChild(item.kind === 'range' ? buildRange(item) : buildSwitch(item));
  return row;
}

function buildBody(): HTMLElement {
  const body = document.createElement('div');
  body.className = 'te-settings-body';
  const groups = new Map<string, HTMLElement>();
  for (const item of getSettings()) {
    let section = groups.get(item.group);
    if (!section) {
      section = document.createElement('section');
      section.className = 'te-settings-group';
      const title = document.createElement('h3');
      title.className = 'te-settings-group-title';
      title.textContent = item.group;
      section.appendChild(title);
      groups.set(item.group, section);
      body.appendChild(section);
    }
    section.appendChild(buildRow(item));
  }
  return body;
}

function renderRows(): void {
  if (!dialog) return;
  const ids = getSettings()
    .map((item) => item.id)
    .join(',');
  if (ids !== renderedIds) {
    renderedIds = ids;
    const previous = dialog.querySelector('.te-settings-body');
    const body = buildBody();
    if (previous) previous.replaceWith(body);
    else dialog.insertBefore(body, dialog.querySelector('.te-settings-foot'));
  }
  syncRows();
}

function syncRows(): void {
  if (!dialog) return;
  for (const row of dialog.querySelectorAll<HTMLElement>('.te-settings-row')) {
    const item = getSettings().find((candidate) => candidate.id === row.dataset.teSetting);
    if (!item) continue;
    if (item.kind === 'range') {
      const input = row.querySelector<HTMLInputElement>('.te-settings-range-input');
      const readout = row.querySelector<HTMLElement>('.te-settings-range-value');
      if (!input) continue;
      const value = item.getValue();
      input.min = String(item.min);
      input.max = String(item.max);
      input.step = String(item.step);
      input.value = String(value);
      if (readout) readout.textContent = item.format(value);
      row.dataset.teSettingState = String(value);
      continue;
    }
    const toggle = row.querySelector<HTMLButtonElement>('.te-settings-switch');
    if (!toggle) continue;
    const on = item.isEnabled();
    toggle.setAttribute('aria-checked', on ? 'true' : 'false');
    row.dataset.teSettingState = on ? 'on' : 'off';
  }
}

function buildOverlay(): HTMLElement {
  const layer = document.createElement('div');
  layer.className = OVERLAY_CLASS;
  layer.setAttribute(OPEN_ATTR, 'false');
  layer.addEventListener('click', (event) => {
    if (event.target === layer) closePanel();
  });

  const box = document.createElement('div');
  box.className = 'te-settings-dialog';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'te-settings-title');
  box.tabIndex = -1;

  const head = document.createElement('header');
  head.className = 'te-settings-head';
  const heading = document.createElement('div');
  heading.className = 'te-settings-heading';
  const title = document.createElement('h2');
  title.className = 'te-settings-title';
  title.id = 'te-settings-title';
  title.textContent = '设置';
  const sub = document.createElement('p');
  sub.className = 'te-settings-sub';
  sub.textContent = 'Twitter / X 页面优化';
  heading.appendChild(title);
  heading.appendChild(sub);

  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'te-settings-close';
  close.setAttribute('aria-label', '关闭设置');
  close.innerHTML = CLOSE_ICON;
  close.addEventListener('click', () => closePanel());

  head.appendChild(heading);
  head.appendChild(close);

  const foot = document.createElement('p');
  foot.className = 'te-settings-foot';
  foot.textContent = '改动即时生效，并保存在本机（脚本管理器与 localStorage 双写）。';

  box.appendChild(head);
  box.appendChild(foot);
  layer.appendChild(box);

  dialog = box;
  return layer;
}

function openPanel(): void {
  if (!overlay) return;
  renderRows();
  opened = true;
  overlay.setAttribute(OPEN_ATTR, 'true');
  fab?.setAttribute('aria-expanded', 'true');
  dialog?.focus();
}

function closePanel(): void {
  if (!overlay) return;
  opened = false;
  overlay.setAttribute(OPEN_ATTR, 'false');
  fab?.setAttribute('aria-expanded', 'false');
  fab?.focus();
}

export function enableSettingsPanel(): void {
  renderFabSheet();

  const mount = (): void => {
    if (!root?.isConnected) {
      opened = false;
      root = document.createElement('div');
      root.className = ROOT_CLASS;
      fab = buildFab();
      overlay = null;
      dialog = null;
      root.appendChild(fab);
      document.body.appendChild(root);
    }
    if (!overlay) {
      overlay = buildOverlay();
      root.appendChild(overlay);
      renderRows();
    }
    anchorFab();
  };

  void waitForElement('body', { name: 'document.body' }).then((body) => {
    if (body) mount();
  });

  window.addEventListener('resize', anchorFab);
  onRouteChanged(() => anchorFab());
  document.addEventListener('te:layout', anchorFab);

  onDomChanged(() => {
    if (root && !root.isConnected) mount();
  });

  onSettingsChanged(() => renderRows());

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !opened) return;
      event.preventDefault();
      event.stopPropagation();
      closePanel();
    },
    true,
  );
}

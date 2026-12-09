import { CONFIG } from '../config';
import { createToggle } from '../lib/toggle';
import { createFrameQueue } from '../lib/frame-work';
import { onDomChanged } from '../lib/dom-watch';
import { onRouteChanged } from '../lib/spa-route';
import { currentStatusPath } from '../lib/page';
import { onTimelineChanged } from '../lib/timeline';
import { SEL } from '../lib/selectors';
import './content-column.css';

const TWEET_SELECTOR = SEL.tweet;
const TEXT_SELECTOR = SEL.tweetText;
const SNAP_SELECTOR = SEL.scrollSnapList;
const CELL_SELECTOR = SEL.cell;

const CAROUSEL_ATTR = 'teCarousel';
const HERO_ATTR = 'teHero';
const HERO_CELL_ATTR = 'teHeroCell';

const HOST_MAX_DEPTH = 6;

let enabled = CONFIG.column.enabledByDefault;
let carouselIndexOn = CONFIG.column.carouselIndex;

const frameQueue = createFrameQueue('content-column');
let pendingArticles: Set<HTMLElement> | null = null;
let fullScanPending = false;

function runFrameWork(): void {
  if (!enabled) return;
  if (fullScanPending) {
    fullScanPending = false;
    pendingArticles = null;
    scanAll();
    return;
  }
  const batch = pendingArticles;
  pendingArticles = null;
  if (!batch) return;
  for (const article of batch) {
    if (article.isConnected) processArticle(article);
  }
}

function scheduleFullScan(): void {
  fullScanPending = true;
  frameQueue.schedule('work', runFrameWork);
}

function markHero(article: HTMLElement, path: string | null): void {
  if (!path) return;
  let hit = false;
  for (const anchor of article.querySelectorAll('a[href]')) {
    const href = anchor.getAttribute('href');
    if (href && href.split('?')[0] === path) {
      hit = true;
      break;
    }
  }
  if (!hit) return;
  article.dataset[HERO_ATTR] = '1';
  const cell = article.closest<HTMLElement>(CELL_SELECTOR);
  if (cell) cell.dataset[HERO_CELL_ATTR] = '1';
}

function clearHeroMarks(): void {
  for (const el of document.querySelectorAll<HTMLElement>('[data-te-hero]')) {
    delete el.dataset[HERO_ATTR];
  }
  for (const el of document.querySelectorAll<HTMLElement>('[data-te-hero-cell]')) {
    delete el.dataset[HERO_CELL_ATTR];
  }
}

function findCarouselHost(list: HTMLElement): HTMLElement | null {
  const stop = list.closest('article');
  let node = list.parentElement;
  for (let depth = 0; node && node !== document.body && node !== stop && depth < HOST_MAX_DEPTH; depth += 1) {
    if (node.offsetWidth >= CONFIG.media.lockWidth && !node.querySelector(TEXT_SELECTOR)) return node;
    node = node.parentElement;
  }
  return null;
}

const wiredLists = new WeakSet<HTMLElement>();

function updateCarouselIndex(list: HTMLElement, host: HTMLElement): void {
  const tiles = list.children;
  if (tiles.length < 2) return;
  const listRect = list.getBoundingClientRect();
  const rtl = getComputedStyle(list).direction === 'rtl';
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let i = 0; i < tiles.length; i += 1) {
    const rect = tiles[i].getBoundingClientRect();
    const distance = rtl ? Math.abs(rect.right - listRect.right) : Math.abs(rect.left - listRect.left);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }
  const label = `${best + 1}/${tiles.length}`;
  if (host.dataset[CAROUSEL_ATTR] !== label) host.dataset[CAROUSEL_ATTR] = label;
}

function scheduleCarouselIndex(list: HTMLElement, host: HTMLElement): void {
  frameQueue.schedule(list, () => {
    if (enabled && carouselIndexOn && host.isConnected) updateCarouselIndex(list, host);
  });
}

function markCarousel(article: HTMLElement): void {
  if (!carouselIndexOn) return;
  const list = article.querySelector<HTMLElement>(SNAP_SELECTOR);
  if (!list || list.children.length < 2) return;
  const host = findCarouselHost(list);
  if (!host) return;
  if (!wiredLists.has(list)) {
    wiredLists.add(list);
    list.addEventListener('scroll', () => scheduleCarouselIndex(list, host), { passive: true });
  }
  scheduleCarouselIndex(list, host);
}

function processArticle(article: HTMLElement): void {
  markHero(article, currentStatusPath());
  markCarousel(article);
}

function scanAll(): void {
  clearHeroMarks();
  const path = currentStatusPath();
  for (const article of document.querySelectorAll<HTMLElement>(TWEET_SELECTOR)) {
    markHero(article, path);
    markCarousel(article);
  }
}

function collectArticles(added: Element[], into: Set<HTMLElement>): void {
  for (const node of added) {
    if (!node.isConnected) continue;
    if (node.matches?.(TWEET_SELECTOR)) into.add(node as HTMLElement);
    else {
      const owner = node.closest?.(TWEET_SELECTOR);
      if (owner) into.add(owner as HTMLElement);
    }
    for (const article of node.querySelectorAll?.(TWEET_SELECTOR) ?? []) {
      into.add(article as HTMLElement);
    }
  }
}

function clearMarks(): void {
  const selector = '[data-te-hero],[data-te-hero-cell],[data-te-carousel]';
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    delete el.dataset[HERO_ATTR];
    delete el.dataset[HERO_CELL_ATTR];
    delete el.dataset[CAROUSEL_ATTR];
  }
}

function clearCarouselIndex(): void {
  for (const el of document.querySelectorAll<HTMLElement>('[data-te-carousel]')) {
    delete el.dataset[CAROUSEL_ATTR];
  }
}

function applyTokens(): void {
  document.documentElement.style.setProperty('--te-action-gap', `${CONFIG.column.actionGap}px`);
}

function applyEnabled(value: boolean): void {
  enabled = value;
  document.documentElement.dataset.teColumn = value ? 'on' : 'off';
  if (value) scheduleFullScan();
  else clearMarks();
}

function applyCarouselIndex(value: boolean): void {
  carouselIndexOn = value;
  document.documentElement.dataset.teCarouselIndex = value ? 'on' : 'off';
  if (value) scheduleFullScan();
  else clearCarouselIndex();
}

export function enableContentColumn(): void {
  applyTokens();
  createToggle({
    id: 'content-column',
    group: '内容',
    label: '内容列排版',
    description: '操作栏收进 764px 版心、焦点帖加结构分隔',
    default: CONFIG.column.enabledByDefault,
    apply: applyEnabled,
  });
  createToggle({
    id: 'carousel-index',
    group: '内容',
    label: '轮播序号',
    description: '多图轮播右上角显示 3/4 角标（本脚本新增的元素，X 原生没有）',
    default: CONFIG.column.carouselIndex,
    apply: applyCarouselIndex,
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleFullScan, { once: true });
  }
  window.addEventListener('load', scheduleFullScan, { once: true });

  onDomChanged(({ added, overflow: hadOverflow }) => {
    if (!enabled) return;
    if (hadOverflow) {
      scheduleFullScan();
      return;
    }
    if (added.length === 0) return;
    if (!pendingArticles) pendingArticles = new Set();
    collectArticles(added, pendingArticles);
    frameQueue.schedule('work', runFrameWork);
  });

  document.addEventListener('te:layout', () => {
    if (enabled) scheduleFullScan();
  });
  onRouteChanged(() => {
    if (enabled) scheduleFullScan();
  });
  onTimelineChanged(() => {
    if (enabled) scheduleFullScan();
  });
}

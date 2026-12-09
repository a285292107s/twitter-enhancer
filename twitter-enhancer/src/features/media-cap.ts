import { CONFIG } from '../config';
import { createToggle } from '../lib/toggle';
import { createFrameQueue } from '../lib/frame-work';
import { isWideTimeline } from '../lib/gate';
import { onDomChanged } from '../lib/dom-watch';
import { onRouteChanged } from '../lib/spa-route';
import { markScriptSized, unmarkScriptSized } from '../lib/script-sized';
import { SEL } from '../lib/selectors';

const MEDIA_SELECTOR = `${SEL.tweetPhoto},${SEL.videoPlayer}`;
const CAROUSEL_SCOPE = SEL.scrollSnapList;
const FLAG = 'teMediaCapped';
const OBSERVED = 'teMediaObserved';
const FLAG_SELECTOR = '[data-te-media-capped]';
const FIT = 'teMediaFit';
const FIT_SELECTOR = '[data-te-media-fit]';
const RESIZE_TOLERANCE = 10;
const RECONCILE_DEBOUNCE = 120;
const CROP_TOLERANCE = 4;

let locked = CONFIG.media.cap;
let fitEnabled = CONFIG.media.fit;
const inlineOriginals = new WeakMap<HTMLElement, Map<string, string>>();

function writeInline(el: HTMLElement, property: string, value: string): void {
  let record = inlineOriginals.get(el);
  if (!record) {
    record = new Map();
    inlineOriginals.set(el, record);
  }
  if (!record.has(property)) record.set(property, el.style.getPropertyValue(property));
  el.style.setProperty(property, value);
}

function restoreInline(el: HTMLElement): void {
  const record = inlineOriginals.get(el);
  if (!record) return;
  for (const [property, value] of record) {
    if (value === '') el.style.removeProperty(property);
    else el.style.setProperty(property, value);
  }
  inlineOriginals.delete(el);
  if (el.getAttribute('style') === '') el.removeAttribute('style');
}

function isActive(): boolean {
  if (!isWideTimeline()) return false;
  const primary = document.querySelector<HTMLElement>(SEL.primaryColumn);
  return !!primary && primary.clientWidth > CONFIG.media.minActiveColumnWidth;
}

function heightBudget(): number {
  const { maxHeight, minHeight, chromeAllowance } = CONFIG.media;
  const budget = Math.max(minHeight, Math.min(maxHeight, window.innerHeight - chromeAllowance));
  if (document.documentElement.dataset.teMediaBudget !== String(budget)) {
    document.documentElement.dataset.teMediaBudget = String(budget);
  }
  return budget;
}

let reconcileTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleReconcile(): void {
  if (reconcileTimer !== null) return;
  reconcileTimer = setTimeout(() => {
    reconcileTimer = null;
    reconcileMediaCap();
  }, RECONCILE_DEBOUNCE);
}

const frameQueue = createFrameQueue('media-cap');
const pendingSeeds = new Set<Element>();

function queueSeed(el: Element): void {
  if (!el.isConnected) return;
  pendingSeeds.add(el);
  frameQueue.schedule('seeds', runFrameWork);
}

function runFrameWork(): void {
  if (!locked || !isActive()) return;
  const seeds = [...pendingSeeds];
  pendingSeeds.clear();
  for (const seed of seeds) {
    if (seed.isConnected && seed instanceof HTMLElement) reconcileSeed(seed);
  }
}

function intrinsicSize(el: HTMLElement): { width: number; height: number } | null {
  let best: { width: number; height: number } | null = null;
  const consider = (width: number, height: number): void => {
    if (!(width > 0) || !(height > 0)) return;
    if (!best || width * height > best.width * best.height) best = { width, height };
  };
  for (const image of el.querySelectorAll('img')) {
    consider(image.naturalWidth, image.naturalHeight);
  }
  for (const video of el.querySelectorAll('video')) {
    consider(video.videoWidth, video.videoHeight);
  }
  return best;
}

function soleMedia(host: HTMLElement): HTMLElement | null {
  if (!fitEnabled) return null;
  const medias = [...host.querySelectorAll<HTMLElement>(MEDIA_SELECTOR)];
  if (medias.length === 0) return null;
  const outer = medias.filter((m) => !medias.some((other) => other !== m && other.contains(m)));
  if (outer.length !== 1) return null;
  const media = outer[0];
  if (media.closest(CAROUSEL_SCOPE)) return null;
  return intrinsicSize(media) ? media : null;
}

function planFit(host: HTMLElement, budget: number): { media: HTMLElement; width: number; height: number } | null {
  const media = soleMedia(host);
  if (!media) return null;
  const size = intrinsicSize(media);
  if (!size) return null;
  const rowWidth = host.offsetWidth;
  if (rowWidth <= 0) return null;
  const aspectHeight = (rowWidth * size.height) / size.width;
  if (aspectHeight <= budget) return null;
  const height = Math.max(1, Math.round(budget));
  const width = Math.round((height * size.width) / size.height);
  if (width <= 0 || width >= rowWidth) return null;
  return { media, width, height };
}

function mediaWrappers(host: HTMLElement, media: HTMLElement): HTMLElement[] {
  const wrappers: HTMLElement[] = [];
  let el = media.parentElement;
  while (el && el !== host && wrappers.length < 24) {
    wrappers.push(el);
    el = el.parentElement;
  }
  return el === host ? wrappers : [];
}

function innerWrappers(media: HTMLElement): HTMLElement[] {
  const wrappers: HTMLElement[] = [];
  for (const inner of media.querySelectorAll<HTMLElement>(MEDIA_SELECTOR)) {
    if (inner.closest(CAROUSEL_SCOPE)) continue;
    const chain: HTMLElement[] = [];
    let el = inner.parentElement;
    while (el && el !== media && chain.length < 24) {
      if (hasContentSibling(el, inner)) break;
      chain.push(el);
      el = el.parentElement;
    }
    if (el === media) wrappers.push(...chain);
  }
  return wrappers;
}

function hasContentSibling(container: HTMLElement, carrier: Element): boolean {
  for (const child of container.children) {
    if (child.contains(carrier)) continue;
    if (child.matches(MEDIA_SELECTOR)) continue;
    if ((child.textContent ?? '').trim().length > 0) return true;
    for (const image of child.querySelectorAll('img,video')) {
      if (!image.closest(MEDIA_SELECTOR)) return true;
    }
  }
  return false;
}

function applyFit(
  run: HTMLElement[],
  wrappers: HTMLElement[],
  plan: { media: HTMLElement; width: number; height: number },
): void {
  const { media, width, height } = plan;
  const pinBox = (el: HTMLElement): void => {
    writeInline(el, 'width', `${width}px`);
    writeInline(el, 'height', `${height}px`);
    writeInline(el, 'max-width', 'none');
    writeInline(el, 'max-height', 'none');
    el.dataset[FIT] = '1';
    markScriptSized(el);
  };
  for (const box of [media, ...media.querySelectorAll<HTMLElement>(MEDIA_SELECTOR)]) {
    pinBox(box);
  }
  for (const el of [...wrappers, ...innerWrappers(media)]) {
    if (/calc|%/.test(el.style.paddingBottom ?? '')) {
      writeInline(el, 'padding-bottom', '0px');
    }
    pinBox(el);
  }
  for (const el of run) {
    writeInline(el, 'width', `${width}px`);
    writeInline(el, 'max-width', 'none');
    el.dataset[FIT] = '1';
    markScriptSized(el);
  }
}

function clearFit(el: HTMLElement): void {
  restoreInline(el);
  delete el.dataset[FIT];
  unmarkScriptSized(el);
}

function unlockHost(host: HTMLElement): void {
  restoreInline(host);
  delete host.dataset[FLAG];
  delete host.dataset[OBSERVED];
  resizeObserver?.unobserve(host);
  for (const fitted of host.querySelectorAll<HTMLElement>(FIT_SELECTOR)) clearFit(fitted);
  if (host.matches(FIT_SELECTOR)) clearFit(host);
}

function reconcileSeed(seed: HTMLElement): void {
  if (!locked || !isActive()) return;
  const flagged = seed.closest<HTMLElement>(FLAG_SELECTOR);
  const media = seed.matches(MEDIA_SELECTOR) ? seed : seed.querySelector<HTMLElement>(MEDIA_SELECTOR);
  const chain: HTMLElement[] = [];
  let el: HTMLElement | null = flagged;
  while (el && el !== document.body && el.dataset[FLAG]) {
    chain.push(el);
    el = el.parentElement;
  }
  for (const item of chain) unlockHost(item);
  const host = (media ? findHost(media) : null) ?? (flagged?.isConnected ? flagged : null);
  if (host) applyCap(host);
}

function findHost(el: Element): HTMLElement | null {
  if (el.closest(SEL.articleReadView)) return null;
  if (el.closest(SEL.mediaViewer)) return null;
  let p = el.parentElement;
  while (p && p !== document.body) {
    const carousel = p.closest(CAROUSEL_SCOPE);
    if (carousel && carousel !== p) {
      p = p.parentElement;
      continue;
    }
    if (p.offsetWidth >= CONFIG.media.lockWidth) {
      if (!p.querySelector(SEL.tweetText) && !hasContentSibling(p, el)) return p;
    }
    p = p.parentElement;
  }
  return null;
}

function contentBottomAfterClamp(host: HTMLElement): number {
  const top = host.getBoundingClientRect().top;
  let bottom = 0;
  for (const media of host.querySelectorAll(MEDIA_SELECTOR)) {
    const rect = media.getBoundingClientRect();
    if (rect.width <= 0) continue;
    if (rect.bottom - top > bottom) bottom = rect.bottom - top;
  }
  return Math.round(bottom);
}

function applyCap(host: HTMLElement): void {
  if (!locked || !isActive()) return;
  if (host.closest(FLAG_SELECTOR)) return;
  if (host.querySelector(FIT_SELECTOR) && !soleMedia(host)) {
    scheduleReconcile();
    return;
  }
  const natural = host.offsetHeight;
  if (natural === 0) return;
  if (natural > window.innerHeight * 2.5) return;
  const budget = heightBudget();

  const run: HTMLElement[] = [host];
  let p = host.parentElement;
  while (p && p !== document.body && run.length < 10) {
    const te = p.getAttribute('data-testid');
    if (p.tagName === 'ARTICLE' || te === 'cellInnerDiv') break;
    if (te === 'primaryColumn' || te === 'sidebarColumn') break;
    if (p.querySelector(SEL.tweetText)) break;
    if (p.querySelector(SEL.actionBar)) {
      break;
    }
    if (hasContentSibling(p, host)) break;
    run.push(p);
    p = p.parentElement;
  }

  const writeChain = (height: number, width: number | null): void => {
    for (const el of run) {
      writeInline(el, 'height', `${height}px`);
      writeInline(el, 'max-height', 'none');
      if (/calc|%/.test(el.style.paddingBottom ?? '')) {
        writeInline(el, 'padding-bottom', '0px');
      }
      if (width !== null) {
        writeInline(el, 'width', `${width}px`);
        writeInline(el, 'max-width', 'none');
        markScriptSized(el);
      }
      el.dataset[FLAG] = '1';
    }
  };

  const plan = planFit(host, budget);
  if (plan) {
    const wrappers = mediaWrappers(host, plan.media);
    writeChain(plan.height, plan.width);
    applyFit(run, wrappers, plan);
    if (contentBottomAfterClamp(host) > plan.height + CROP_TOLERANCE) {
      for (const el of run) unlockHost(el);
      return;
    }
    observeHost(host);
    return;
  }

  if (natural <= budget) {
    if (host.dataset[FLAG]) unlockHost(host);
    return;
  }
  if (host.dataset[FLAG]) return;

  writeChain(budget, null);
  if (contentBottomAfterClamp(host) > budget + CROP_TOLERANCE) {
    for (const el of run) unlockHost(el);
    return;
  }
  observeHost(host);
}

function observeHost(host: HTMLElement): void {
  if (resizeObserver && !host.dataset[OBSERVED]) {
    resizeObserver.observe(host);
    host.dataset[OBSERVED] = String(Math.round(host.offsetWidth));
  }
}

function onHostResize(host: HTMLElement): void {
  if (!locked || !isActive()) return;
  const width = Math.round(host.offsetWidth);
  const last = Number(host.dataset[OBSERVED] ?? -1);
  if (Number.isFinite(last) && Math.abs(width - last) < RESIZE_TOLERANCE) return;
  scheduleReconcile();
}

const resizeObserver =
  typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver((entries) => {
        for (const entry of entries) onHostResize(entry.target as HTMLElement);
      })
    : null;

function reconcileMediaCap(): void {
  if (!locked || !isActive()) {
    resetMediaCap();
    return;
  }
  resetMediaCap();
  for (const media of document.querySelectorAll(MEDIA_SELECTOR)) {
    if (!media.isConnected) continue;
    const host = findHost(media);
    if (!host) continue;
    applyCap(host);
  }
  for (const host of document.querySelectorAll<HTMLElement>(FLAG_SELECTOR)) {
    host.dataset[OBSERVED] = String(Math.round(host.offsetWidth));
  }
}

function collectSeeds(nodes: Element[]): void {
  for (const node of nodes) {
    if (!node.isConnected) continue;
    if (node.matches(MEDIA_SELECTOR)) pendingSeeds.add(node);
    for (const media of node.querySelectorAll(MEDIA_SELECTOR)) {
      if (media.isConnected) pendingSeeds.add(media);
    }
  }
  if (pendingSeeds.size > 0) frameQueue.schedule('seeds', runFrameWork);
}

function resetMediaCap(): void {
  for (const el of document.querySelectorAll(FLAG_SELECTOR)) {
    unlockHost(el as HTMLElement);
  }
  for (const el of document.querySelectorAll<HTMLElement>(FIT_SELECTOR)) {
    clearFit(el);
  }
}

export function enableMediaCap(): void {
  createToggle({
    id: 'media-cap',
    group: '内容',
    label: '媒体高度钳制',
    description: `超高竖图 / 轮播压到 ${CONFIG.media.maxHeight}px 内，一屏看全`,
    default: CONFIG.media.cap,
    apply: (value) => {
      locked = value;
      reconcileMediaCap();
    },
  });
  createToggle({
    id: 'media-fit',
    group: '内容',
    label: '单图等比',
    description: '超预算的单图按比例缩到预算内并居中，不裁切、不压扁（关：只压高度）',
    default: CONFIG.media.fit,
    apply: (value) => {
      fitEnabled = value;
      reconcileMediaCap();
    },
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', reconcileMediaCap, { once: true });
  }
  window.addEventListener('load', reconcileMediaCap, { once: true });

  onDomChanged(({ added, overflow: hadOverflow }) => {
    if (!locked || !isActive()) return;
    if (hadOverflow) {
      scheduleReconcile();
      return;
    }
    if (added.length === 0) return;
    collectSeeds(added);
  });

  const onLayout = (): void => {
    if (locked) scheduleReconcile();
  };
  document.addEventListener('te:layout', onLayout);
  onRouteChanged(onLayout);

  const onMediaLoad = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (!(target instanceof HTMLImageElement || target instanceof HTMLVideoElement)) return;
    if (!locked || !isActive()) return;
    const seed =
      target.closest<HTMLElement>(MEDIA_SELECTOR) ?? target.closest<HTMLElement>(FLAG_SELECTOR);
    if (seed) queueSeed(seed);
  };
  document.addEventListener('load', onMediaLoad, true);
  document.addEventListener('loadeddata', onMediaLoad, true);
  window.addEventListener('resize', scheduleReconcile);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && locked) scheduleReconcile();
  });
}

import { CONFIG } from '../config';
import { createRange } from '../lib/range';
import { createToggle } from '../lib/toggle';
import { createFrameQueue } from '../lib/frame-work';
import { onRouteChanged } from '../lib/spa-route';
import { onTimelineChanged } from '../lib/timeline';
import { SEL } from '../lib/selectors';
import './carousel-hover.css';

const ARROW_SELECTOR = `${SEL.carouselPrevButton},${SEL.carouselNextButton}`;
const ROW_MAX_DEPTH = 6;
const MAX_FRAME_MS = 50;
const STUCK_FRAMES = 3;
const CLAMP_TOLERANCE = 1.5;

const FREE_ATTR = 'teCarouselFree';
const SCROLLING_ATTR = 'teCarouselScrolling';
const FREE_SELECTOR = '[data-te-carousel-free]';
const SCROLLING_SELECTOR = '[data-te-carousel-scrolling]';
const ENABLED_ATTR = 'teCarouselHover';
const SPEED_ATTR = 'teCarouselSpeed';

let enabled = CONFIG.carousel.hoverScroll;
let speed = CONFIG.carousel.hoverSpeed;

interface HoverScroll {
  list: HTMLElement;
  wrapper: HTMLElement;
  direction: 1 | -1;
  rtl: boolean;
}

let active: HoverScroll | null = null;
let lastTime = 0;
let target = 0;
let stuckFrames = 0;

const frameQueue = createFrameQueue('carousel-hover');

function findScrollList(wrapper: Element): HTMLElement | null {
  let node = wrapper.parentElement;
  for (let depth = 0; node && node !== document.body && depth < ROW_MAX_DEPTH; depth += 1) {
    const list = node.querySelector<HTMLElement>(SEL.scrollSnapList);
    if (list && list.children.length > 1) return list;
    node = node.parentElement;
  }
  return null;
}

function stop(): void {
  lastTime = 0;
  stuckFrames = 0;
  if (!active) return;
  delete active.list.dataset[SCROLLING_ATTR];
  active = null;
}

function clearMarks(): void {
  for (const el of document.querySelectorAll<HTMLElement>(FREE_SELECTOR)) {
    delete el.dataset[FREE_ATTR];
  }
  for (const el of document.querySelectorAll<HTMLElement>(SCROLLING_SELECTOR)) {
    delete el.dataset[SCROLLING_ATTR];
  }
}

function step(): void {
  const current = active;
  if (!current || !enabled) {
    stop();
    return;
  }
  if (!current.wrapper.isConnected) {
    stop();
    return;
  }
  const now = performance.now();
  const elapsed = lastTime === 0 ? 0 : Math.min(now - lastTime, MAX_FRAME_MS);
  lastTime = now;
  target += (current.direction * (current.rtl ? -1 : 1) * speed * elapsed) / 1000;
  current.list.scrollLeft = target;
  if (Math.abs(current.list.scrollLeft - target) <= CLAMP_TOLERANCE) {
    stuckFrames = 0;
  } else {
    stuckFrames += 1;
    if (stuckFrames >= STUCK_FRAMES) {
      stop();
      return;
    }
  }
  frameQueue.schedule('step', step);
}

function start(wrapper: HTMLElement): void {
  if (!enabled) return;
  const list = findScrollList(wrapper);
  if (!list) return;
  stop();
  list.dataset[FREE_ATTR] = '1';
  list.dataset[SCROLLING_ATTR] = '1';
  active = {
    list,
    wrapper,
    direction: wrapper.matches(SEL.carouselNextButton) ? 1 : -1,
    rtl: getComputedStyle(list).direction === 'rtl',
  };
  target = list.scrollLeft;
  lastTime = 0;
  stuckFrames = 0;
  frameQueue.schedule('step', step);
}

function onPointerOver(event: Event): void {
  if (!enabled) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  const wrapper = target.closest<HTMLElement>(ARROW_SELECTOR);
  if (!wrapper || wrapper === active?.wrapper) return;
  start(wrapper);
}

function onPointerOut(event: MouseEvent): void {
  const current = active;
  if (!current) return;
  const target_ = event.target;
  if (!(target_ instanceof Element) || !target_.closest(ARROW_SELECTOR)) return;
  const related = event.relatedTarget;
  if (related instanceof Node && current.wrapper.contains(related)) return;
  stop();
}

function applyEnabled(value: boolean): void {
  enabled = value;
  document.documentElement.dataset[ENABLED_ATTR] = value ? 'on' : 'off';
  if (!value) {
    stop();
    clearMarks();
  }
}

function applySpeed(value: number): void {
  speed = value;
  document.documentElement.dataset[SPEED_ATTR] = String(value);
}

export function enableCarouselHover(): void {
  const { hoverScroll, hoverSpeed, speedRange, speedStep } = CONFIG.carousel;
  createToggle({
    id: 'carousel-hover',
    group: '内容',
    label: '轮播悬停滚动',
    description: '鼠标停在竖图轮播的左右箭头上时缓慢滚动（点击箭头仍是 X 原生的跳一张）',
    default: hoverScroll,
    apply: applyEnabled,
  });
  createRange({
    id: 'carousel-hover-speed',
    group: '内容',
    label: '悬停滚动速度',
    description: '上面的开关生效时，鼠标停在箭头上每一秒滚过的像素',
    default: hoverSpeed,
    min: speedRange[0],
    max: speedRange[1],
    step: speedStep,
    format: (value) => `${value} px/s`,
    apply: applySpeed,
  });

  document.addEventListener('mouseover', onPointerOver);
  document.addEventListener('mouseout', onPointerOut);

  onRouteChanged(stop);
  onTimelineChanged(stop);
}

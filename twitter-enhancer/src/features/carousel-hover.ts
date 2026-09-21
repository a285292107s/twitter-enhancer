/**
 * 多图轮播的悬停滚动。
 *
 * ## 为什么做
 *
 * 推文里有多张竖图时，X 把媒体行做成「一屏一张」的横向轮播，两侧浮出圆形左右箭头，
 * **点一下跳一张**。想连看几张就得反复对准箭头点击，鼠标一动就点空。本模块把箭头改成
 * 「鼠标停在上面就按设置里的速度缓慢滚动」：移开即停，滚到头自然停住；
 * 点击路径完全不动（X 自己的 click 仍然负责跳一张）。
 *
 * ## 真机实测（2026-09-21，headless 独立 profile `x-te`，1440 视口）
 *
 * - 箭头是 `div[data-testid="ScrollSnap-{prev,next}ButtonWrapper"]`，内含 X 自己的
 *   `<button aria-label="上一个 / 下一步">`；**这一方向没得滚时按钮带 `disabled` +
 *   `aria-disabled="true"`**（2 图并排、两格都在视口内时就是这种状态）。
 * - 两个箭头与滚动列表同在一个行容器里（从箭头的 `parentElement` 子树里就能查到
 *   `ScrollSnap-List`），因此「从箭头向上找第一个含列表的祖先」即可拿到列表。
 * - 列表的吸附来自 CSS：`scroll-snap-type: x mandatory`（X 只写内联 `scroll-padding`，
 *   有时还有负 margin / padding 让首尾露出邻居）；计算出的 `scroll-behavior` 是 `auto`。
 *
 * ## 判据只用「位置有没有推进」，不用 X 的 disabled
 *
 * 上面那条 `disabled` 是 X **自己算出来的派生值**（它量完滚动范围才写），布局重测、
 * 首屏未测量、虚拟列表换层时都可能滞后 —— 拿它当门禁的代价是「本来能滚的方向被静默跳过」，
 * 而用户看到的就是「悬停了却不动」。所以这里只用**本地事实**：目标位置由我们自己按速度累计，
 * 到头时浏览器会把 `scrollLeft` 钳在两端 —— 实际位置连续几帧追不上目标就收手（`STUCK_FRAMES`）。
 * 两种写法在「滚到头」时表现一致，差别只在 X 的状态说谎时 —— 那种情况下位置判据是对的。
 * （点击路径本来也不经过 X 的那个状态：按钮真的 disabled 时，浏览器不会派发点击。）
 *
 * 用「目标 vs 实际」而不是「最近两帧的差值」判到头：后者与刷新率有关 ——
 * 120Hz 屏上 40px/s 每帧只走 0.3px，会被当成「没动」。目标累计与帧率、与浏览器是否
 * 返回亚像素位置都无关。
 *
 * ## 为什么悬停期间要临时关掉吸附（见 features/carousel-hover.css）
 *
 * 吸附容器会把程序化滚动拉回吸附点：每帧走 2px 的连续滚动攒不出「一张图」的距离，
 * 松手瞬间被吸回去，表现为原地抖动。所以悬停期间给**列表**打上
 * `data-te-carousel-scrolling`，由 CSS 用 `!important` 把吸附与 `scroll-behavior` 一起压掉
 * （X 的吸附是样式表里的普通声明；哪天它改成内联，`!important` 仍然成立）。
 * `scroll-behavior` 一并压成 `auto`：X 现在是 `auto`，若以后改用 `smooth`，每帧一次的程序化
 * 滚动会各自起一段平滑动画、互相打断。
 *
 * ## 吸附：这个功能只管一件事 —— 别让吸附把位置吸回去
 *
 * X 的轮播是 `scroll-snap-type: x mandatory` 的吸附容器。缓慢滚动的位移通常远小于半张图
 * （120px/s 走 1 秒才 120px，一张图 400–600px），只要吸附还在，浏览器就会把列表吸到
 * **最近的**吸附点 —— 也就是起点那一张，刚滚的距离全丢。
 *
 * 走过半格再把吸附交回去，也只是让它「补完」到下一张：**位置仍然不是用户停下的地方**。
 * 用户 2026-09-21 的第二条反馈把语义说清楚了：**开了悬停滚动，就不该再有「吸到最近」**。
 * 所以现在的规则是：**悬停滚动过的列表不再吸附** —— 给列表打常驻标记
 * `data-te-carousel-free`，由 CSS 在开关门控下用 `!important` 压掉 `scroll-snap-type`；
 * 位置停在哪就是哪，既不回退、也不会被补完。
 *
 * 代价是那个列表的**原生交互**也不再吸附（鼠标拖动 / 滚轮停在哪算哪；X 自己箭头点击的落点
 * 由它自己算，只是不再有吸附校正）。这正是这个开关的语义：想要 X 原来的吸附手感就把它关掉
 * （CSS 门控挂在 `html[data-te-carousel-hover='on']` 下，一关即失效；JS 同时把自己写下的标记
 * 全部清掉，不留痕）。
 *
 * 标记是**惰性**的：只有被悬停滚动过的列表才会被标记，没碰过的轮播保持 X 原生吸附 ——
 * 本模块因此不需要任何 DOM 扫描，与「不新建观察器」那条一致。
 *
 * 驱动期间另有一个**瞬时**标记 `data-te-carousel-scrolling`，它只负责把 `scroll-behavior`
 * 压成 `auto`（X 现在是 `auto`，防它以后改用 `smooth`：每帧一次的程序化滚动会各自起一段
 * 平滑动画、互相打断）；松手就摘掉，免得连 X 自己的点击跳转也变成瞬时。
 *
 * ## 监听策略（为什么不逐个绑箭头）
 *
 * 箭头是 X 的 React 节点，会被重渲染、也会在两端被摘掉。按「挂在具体节点上的监听
 * 必须跟着节点生命周期走」那条不变量，绑定式写法必然要重绑 —— 所以这里用 document 上的
 * 两条**事件委托**（`mouseover` / `mouseout`，各一条，与节点身份无关）。
 * 帧循环每帧自查两件事：开关还开着、箭头还在文档里 —— 任一不成立就收手。
 * 鼠标压着箭头不放时 X 把按钮摘掉（滚到头会这样）是最常见的一种，
 * 没有这道自查，循环会抱着一个死节点一直转。
 *
 * 速度写成 `html[data-te-carousel-speed]`，与 media-cap 写 `teMediaBudget` 同一类出口：
 * 验证脚本读它，不必在门禁里复算一次「设置 → 生效值」。
 */
import { CONFIG } from '../config';
import { createRange } from '../lib/range';
import { createToggle } from '../lib/toggle';
import { createFrameQueue } from '../lib/frame-work';
import { onRouteChanged } from '../lib/spa-route';
import { onTimelineChanged } from '../lib/timeline';
import { SEL } from '../lib/selectors';
import './carousel-hover.css';

const ARROW_SELECTOR = `${SEL.carouselPrevButton},${SEL.carouselNextButton}`;
/** 从箭头向上找列表的最大层数（防在异常 DOM 上爬太远） */
const ROW_MAX_DEPTH = 6;
/**
 * 单帧最大步进时长（ms）：后台标签页回来 / 主线程卡顿时相邻两帧的时间戳可能差很远，
 * 钳住它，别让一次补偿把画面一下滑出很远。
 */
const MAX_FRAME_MS = 50;
/**
 * 连续多少帧「实际位置追不上目标」就认为这一方向到头了。
 * 每帧最多推进 MAX_FRAME_MS，所以最坏 ≈150ms 收手 —— 用户感觉就是「滚到头停住」。
 */
const STUCK_FRAMES = 3;
/**
 * 「追上了」的容差（px）：浏览器可能把 scrollLeft 取整（亚像素滚动），
 * 1px 以内的差不算没追上；真的被钳在两端时差值会一帧比一帧大，很快超过它。
 */
const CLAMP_TOLERANCE = 1.5;

/** 常驻标记：这个列表的吸附由我们接管（悬停滚动用过它 —— 位置停在哪就是哪） */
const FREE_ATTR = 'teCarouselFree';
/** 瞬时标记：正在被我们驱动（额外压掉 scroll-behavior，松手即摘） */
const SCROLLING_ATTR = 'teCarouselScrolling';
/**
 * 两个标记的属性选择器：`dataset` 的驼峰会转成连字符
 * （`teCarouselFree` → `data-te-carousel-free`），所以这里必须写成连字符形式。
 */
const FREE_SELECTOR = '[data-te-carousel-free]';
const SCROLLING_SELECTOR = '[data-te-carousel-scrolling]';
/** 开关门控属性（写在 html 上，与其它功能同一套约定） */
const ENABLED_ATTR = 'teCarouselHover';
/** 生效速度（px/s），写在 html 上供验证脚本读取 */
const SPEED_ATTR = 'teCarouselSpeed';

/** 开关与速度的当前值 —— 与 createToggle / createRange 同步的镜像 */
let enabled = CONFIG.carousel.hoverScroll;
let speed = CONFIG.carousel.hoverSpeed;

/** 当前正在滚的那一条（同一时刻只有一条：鼠标只能停在一个箭头上） */
interface HoverScroll {
  list: HTMLElement;
  /** 箭头包装层：判断指针是否还在它里面 */
  wrapper: HTMLElement;
  /** +1 = 向右（下一个），-1 = 向左（上一个）—— 箭头自己的语义方向 */
  direction: 1 | -1;
  /**
   * 容器是否 RTL（X 的轮播在 RTL 下是镜像的）：RTL 里「下一张」= `scrollLeft` 变小。
   * 判据与内容列排版的轮播序号同一套（`getComputedStyle(list).direction`）。
   */
  rtl: boolean;
}

let active: HoverScroll | null = null;
let lastTime = 0;
/**
 * 我们自己累计的**目标位置**（px）：每帧按速度推进，然后写进 `scrollLeft`。
 * 累计而不是「读回来再加」：读回来的值可能被浏览器取整，慢速滚动时会被取整吃掉
 * （120Hz 屏 + 40px/s 每帧只有 0.3px）。到头时目标会一直跑在实际位置前面 ——
 * 「追不上」就是到头了的判据（见文件头）。
 */
let target = 0;
/** 连续「追不上目标」的帧数（判这一方向到头，见文件头） */
let stuckFrames = 0;

/**
 * 帧循环用共享的帧队列（`lib/frame-work.ts`）：一次只排一步，走完再排下一帧 ——
 * 同帧合并与「没有 requestAnimationFrame 时退回 setTimeout」都由它负责，
 * 不为了一个动画循环再抄一遍回退逻辑。
 */
const frameQueue = createFrameQueue('carousel-hover');

/**
 * 从箭头向上找「第一个含轮播列表的祖先」，再取那层里的列表。
 * 判据是结构（祖先里有没有列表），不按尺寸 / 位置猜：箭头与列表同在行容器里，
 * 而单图帖、纯文帖里根本没有箭头，所以不存在「找错列表」的场景。
 */
function findScrollList(wrapper: Element): HTMLElement | null {
  let node = wrapper.parentElement;
  for (let depth = 0; node && node !== document.body && depth < ROW_MAX_DEPTH; depth += 1) {
    const list = node.querySelector<HTMLElement>(SEL.scrollSnapList);
    // 多图才谈得上滚：只有一格时箭头本就不该出现，真出现了也不接管
    if (list && list.children.length > 1) return list;
    node = node.parentElement;
  }
  return null;
}

/** 收手：停掉帧循环并摘掉**瞬时**标记（常驻的不吸附标记与位置都留着） */
function stop(): void {
  lastTime = 0;
  stuckFrames = 0;
  if (!active) return;
  delete active.list.dataset[SCROLLING_ATTR];
  active = null;
}

/**
 * 清掉自己写下的全部标记（关掉开关时用）。
 * 常驻标记让列表不再吸附，是「开关开着」的语义 —— 关掉就该一点痕迹都不留，
 * 而不是留着等哪天再被谁读出来（CSS 门控也会同时失效，但标记本身也该清）。
 */
function clearMarks(): void {
  for (const el of document.querySelectorAll<HTMLElement>(FREE_SELECTOR)) {
    delete el.dataset[FREE_ATTR];
  }
  for (const el of document.querySelectorAll<HTMLElement>(SCROLLING_SELECTOR)) {
    delete el.dataset[SCROLLING_ATTR];
  }
}

/** 帧任务：推进一帧的滚动，然后排下一帧（收手后队列里那一项会被这次调用直接丢掉） */
function step(): void {
  const current = active;
  if (!current || !enabled) {
    stop();
    return;
  }
  // 箭头被 React 重渲染摘掉 → 收手（位置留在原地，常驻标记还在），别抱着一个死节点一直转
  if (!current.wrapper.isConnected) {
    stop();
    return;
  }
  const now = performance.now();
  const elapsed = lastTime === 0 ? 0 : Math.min(now - lastTime, MAX_FRAME_MS);
  lastTime = now;
  target += (current.direction * (current.rtl ? -1 : 1) * speed * elapsed) / 1000;
  current.list.scrollLeft = target;
  // 到头了没有：浏览器把 scrollLeft 钳在两端时，实际位置会一直落在目标后面（见文件头）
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

/** 指针进入某个箭头：换方向 / 开始滚动 */
function start(wrapper: HTMLElement): void {
  if (!enabled) return;
  const list = findScrollList(wrapper);
  if (!list) return;
  stop();
  // 常驻标记：这个列表从此不吸附（位置停在哪就是哪，见文件头）。
  // 幂等 —— 再悬停同一个列表只是重新点一次。
  list.dataset[FREE_ATTR] = '1';
  list.dataset[SCROLLING_ATTR] = '1';
  active = {
    list,
    wrapper,
    direction: wrapper.matches(SEL.carouselNextButton) ? 1 : -1,
    rtl: getComputedStyle(list).direction === 'rtl',
  };
  // 目标从当前位置起算：我们只按速度推进自己这一份目标，不每帧读回来重新起算
  target = list.scrollLeft;
  lastTime = 0;
  stuckFrames = 0;
  frameQueue.schedule('step', step);
}

/** 事件委托：进入箭头（含在箭头内部移动，那一次不换方向也不重启） */
function onPointerOver(event: Event): void {
  if (!enabled) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  const wrapper = target.closest<HTMLElement>(ARROW_SELECTOR);
  if (!wrapper || wrapper === active?.wrapper) return;
  start(wrapper);
}

/**
 * 事件委托：离开箭头。只在**指针真的离开了箭头**时收手 ——
 * `relatedTarget` 还在箭头内部（从按钮移到包装层的内边距）不算离开，
 * 为空（移出窗口）算离开。移动方向由紧跟着到达的 `mouseover` 负责重新开始。
 * 收手只停循环：位置留在原地、常驻标记也留着（不再吸附，见文件头）。
 */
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
  // 开关：默认值 / 存储读取 / 写盘 / 面板登记与刷新全部交给 createToggle 与 createRange
  // （见 lib/toggle.ts 与 lib/range.ts）。注册顺序就是面板里的行序：开关在前、速度在后。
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

  // SPA 导航 / 时间线整层替换：手里的列表已经不在文档里，收手就够了 ——
  // 常驻标记跟着节点走（节点被换掉即自然消失），新渲染的轮播保持 X 原生吸附，直到被悬停过
  onRouteChanged(stop);
  onTimelineChanged(stop);
}

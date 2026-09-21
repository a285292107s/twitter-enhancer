/**
 * 左侧导航栏逐项隐藏。
 *
 * 需求（用户）：设置里为左栏每个 tab 加一个「是否隐藏」开关 —— 原版的左栏把一堆入口摊在
 * 一列里，用不到的（探索 / 通知 / 关注 / 私信…）也没法收起来。
 *
 * ## 真机实测（2026-09-21，headless 独立 profile `x-te`，zh-CN）
 *
 * - 每个 tab 都是**主 nav 的直接子节点**（实测两次视口：1280×720 时 10 行、1400×1300 时 11 行
 *   —— X 按可用高度决定露出多少行，所以**行的集合是动态的**），行高 50、计算值 `display: flex`
 *   —— **行本身就是那个 `<a>` / `<button>`**，没有额外的包裹层，隐藏只需 `display: none`。
 * - **行的 testid 不统一，有的行甚至没有**（这是第一版漏项的原因，2026-09-21 用户指出）：
 *   | 行 | testid | href |
 *   | --- | --- | --- |
 *   | 主页 / 探索 / 通知 / 关注 / 聊天 / 个人资料 | `AppTabBar_*` | `/home`、`/explore`… |
 *   | Grok | **无** | `/i/grok` |
 *   | 历史 | **无** | `/i/history` |
 *   | 创作者工作室 | **无** | `/i/jf/creators/studio` |
 *   | Premium | `premium-signup-tab`（不是 `AppTabBar_` 前缀） | `/i/premium_sign_up` |
 *   | 更多 | `AppTabBar_More_Menu`（`<button>`） | 无 |
 *   **结论**：锚 testid 前缀抓不全（会漏 Grok / 历史 / 创作者工作室…）。现在按**结构**发现 ——
 *   取「含 `AppTabBar_*` 锚点的那个 `<nav>`」（用锚点只是为了定位这条导航列），
 *   它的 `<a>` / `<button>` 子节点就是全部行；行的身份回退 `data-testid` → `href`。
 * - 导航列外面还有两个入口（发帖 `SideNav_NewTweet_Button`、底部账号切换
 *   `SideNav_AccountSwitcher_Button`），它们**不是 nav 的子节点**，结构判据天然排除。
 * - 「更多」打开后是一个 `[role="menu"]` 浮层，那些项（列表 / 社群 / 商业 / 广告 / 设置和隐私…）
 *   在 nav **外面**、属于菜单而不是导航行 —— 不在本功能射程内（`更多` 那一行本身可以隐藏）。
 *
 * ## 三条设计取舍
 *
 * 1. **面板行从 DOM 发现，不在配置里写清单**：行集合随账号 / 语言 / 灰度 / **视口高度**变，
 *    写死的清单必然与真机漂。每行注册一个 `createToggle`，id 用行身份派生的 slug
 *    （`AppTabBar_Home_Link` → `nav-hide-home`、`/i/grok` → `nav-hide-i-grok`）——
 *    slug 与界面语言无关；有 testid 的优先用 testid，这样「个人资料」那一行的 key 不会
 *    变成账号 handle（改一次 handle 就会多出一份配置）。
 *    面板行**动态**长出来：设置注册表变了 id 列表，面板的 `renderRows` 就重建开关行
 *    （见 features/settings-panel.ts）。首次扫描同步做一次（它不做测量）：面板按
 *    「分组首次出现的位置」排组，同步登记才能让「左栏」这一组落在总开关该在的位置。
 * 2. **只写一个属性 + 一条静态 CSS 规则，不碰导航条容器**：`lib/selectors.ts` 与
 *    `features/sidebar.ts` 里那条不变量说的是「别覆盖左导航条的 fixed 定位与宽度」——
 *    这里只是把用户点名的**行**从布局里去掉，容器一个字节都不碰。
 * 3. **不新建观察器**：发现新行与「X 重渲染后把标记补回去」都挂在 dom-watch 的共享批次上。
 *    补打的判据只有一条：已登记的行身份 ↔ 它当前的取值（重渲染会换掉节点，标记随之消失，
 *    但用户的选择在存储里，下一批就补回来）。
 *
 * 面板行会**动态**长出来：`registerSetting` 变了列表，设置面板的 `renderRows` 检测到 id 变化
 * 就重建开关行（见 features/settings-panel.ts）—— 所以打开着面板时新发现的行也会出现。
 */
import { CONFIG } from '../config';
import { createToggle } from '../lib/toggle';
import { createFrameQueue } from '../lib/frame-work';
import { onDomChanged } from '../lib/dom-watch';
import { onRouteChanged } from '../lib/spa-route';
import { SEL } from '../lib/selectors';
import './nav-tabs.css';

/** 总开关门控属性（写在 html 上，与其它功能同一套约定） */
const ENABLED_ATTR = 'teNavHide';
/** 被打上「隐藏」标记的导航行（CSS 据此 display: none） */
const ITEM_ATTR = 'teNavHidden';
/** 面板 id / 存储 key 的前缀：`nav-hide-home` → `twitter-enhancer:nav-hide-home` */
const ID_PREFIX = 'nav-hide-';
/** 面板分组名（左栏相关的东西放一组，与「布局 / 内容」并列） */
const GROUP = '左栏';

/** 总开关当前值 —— 与 createToggle 同步的镜像 */
let enabled = CONFIG.nav.hideEnabledByDefault;

/**
 * 行的身份：优先 `data-testid`（X 的测试锚点），没有就退回 `href`。
 * 两者都与界面语言无关；有 testid 时优先用它，是为了让「个人资料」那一行不把账号 handle
 * 写进存储 key（改一次 handle 就会多出一份配置）。
 */
interface RowKey {
  attr: 'data-testid' | 'href';
  value: string;
}

/** 已登记的行：slug → 它的身份与当前取值（扫描时按它把标记补回去） */
const rows = new Map<string, { key: RowKey; hidden: boolean }>();

/**
 * 取一行元素的身份；两个属性都没有时返回 null —— 造不出稳定 key 的行不接管
 * （真机上没出现过：行要么有 testid，要么有 href）。
 */
function keyOf(row: Element): RowKey | null {
  const testid = row.getAttribute('data-testid');
  if (testid) return { attr: 'data-testid', value: testid };
  const href = row.getAttribute('href');
  if (href) return { attr: 'href', value: href };
  return null;
}

/**
 * 身份 → slug（面板 id 与存储 key 都用它）：
 * `AppTabBar_Home_Link` → `home`、`AppTabBar_DirectMessage_Link` → `direct-message`、
 * `premium-signup-tab` → `premium-signup-tab`、`/i/jf/creators/studio` → `i-jf-creators-studio`。
 */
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

/**
 * 左导航列的全部行：**按结构取** —— 含 `AppTabBar_*` 锚点的那个 `<nav>`（锚点只用来定位
 * 这条导航列）的直接子节点里，`<a>` / `<button>` 就是行。
 *
 * 为什么不能按 testid 前缀取行：真机上 Grok（`/i/grok`）、历史（`/i/history`）、
 * 创作者工作室（`/i/jf/creators/studio`）**没有 testid**，Premium 的 testid 也不带
 * `AppTabBar_` 前缀 —— 只锚前缀会漏掉它们（2026-09-21 用户反馈）。
 * 行数还随视口高度变（1280×720 实测 10 行、1400×1300 实测 11 行），所以扫描是幂等的增量发现。
 */
function navRows(): Element[] {
  const anchor = document.querySelector(SEL.navTabAnchor);
  const nav = anchor?.closest('nav');
  if (!nav) return [];
  return [...nav.children].filter(
    (child) => child.tagName === 'A' || child.tagName === 'BUTTON',
  );
}

/**
 * 面板上显示的行名：优先 `aria-label`（X 自己给的、本地化的名字），退回行内可见文字。
 * 不用可见文字打头：通知那一行的角标数字会混进 textContent（`通知3`）。
 */
function labelOf(row: Element): string {
  const aria = row.getAttribute('aria-label')?.trim();
  if (aria) return aria;
  return (row.textContent ?? '').trim();
}

/**
 * 把某个身份的行标记写成 / 摘掉。
 * 按 `navRows()` 遍历再比属性值（而不是拼 `[data-testid="…"]` 选择器）：
 * 选择器只有一个来源，动态拼一个出来会让「选择器登记在 lib/selectors.ts」这条失效。
 * 同时匹配多行是有意的 —— 窄屏 / 宽屏下 X 可能各渲染一份导航。
 */
function applyToKey(key: RowKey, hidden: boolean): void {
  for (const row of navRows()) {
    if (row.getAttribute(key.attr) !== key.value) continue;
    if (hidden && enabled) (row as HTMLElement).dataset[ITEM_ATTR] = '1';
    else delete (row as HTMLElement).dataset[ITEM_ATTR];
  }
}

/** 帧队列：DOM 批次回调只排一次扫描（同帧合并 / 无 rAF 回退见 lib/frame-work.ts） */
const frameQueue = createFrameQueue('nav-tabs');

/**
 * 扫描左栏：新行就注册一行开关，已登记的按当前取值把标记补回去（X 重渲染会换掉节点，
 * 标记写在节点上，会随旧节点一起消失）。
 */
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
    // 新行：登记一行开关。createToggle 会先用默认值（不隐藏）apply 一次，
    // 再异步读存储 —— 用户以前隐藏过它的话，读到就把标记补上。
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

/**
 * DOM 批次里的一个节点是否可能改变「导航列的行集合」。
 *
 * 不能只看 `AppTabBar_*` 锚点：**没有 testid 的行**（Grok / 历史 / 创作者工作室）晚到时
 * 节点里根本没有锚点，那一批就会被漏掉。所以判据是「这个节点落在那条导航列里」——
 * 导航列由锚点定位（`nav.contains(anchor)`），与行有没有 testid 无关。
 */
function mayAffectNav(node: Element): boolean {
  if (node.matches?.(SEL.navTabAnchor) || node.querySelector?.(SEL.navTabAnchor)) return true;
  const nav = node.closest?.('nav');
  if (!nav) return false;
  const anchor = document.querySelector(SEL.navTabAnchor);
  return !!anchor && nav.contains(anchor);
}

/** 总开关：关掉 = 所有导航行立刻回来（标记全摘，配置照旧留着） */
function applyEnabled(value: boolean): void {
  enabled = value;
  document.documentElement.dataset[ENABLED_ATTR] = value ? 'on' : 'off';
  for (const entry of rows.values()) applyToKey(entry.key, entry.hidden);
}

export function enableNavTabs(): void {
  // 总开关先建：它决定 applyEnabled 的初始值，随后那次 scan 才知道该不该打标记
  createToggle({
    id: 'nav-hide',
    group: GROUP,
    label: '隐藏导航项',
    description: '总开关：下面每一项对应左栏的一个 tab，关掉后左栏恢复原样',
    default: CONFIG.nav.hideEnabledByDefault,
    apply: applyEnabled,
  });

  // 首次扫描**同步**做一次：它不做任何测量，只是查一遍锚点、把开关行登记下来 ——
  // 面板按「分组首次出现的位置」排组，同步登记才能让「左栏」这一组落在总开关该在的位置，
  // 而不是等下一帧才冒出来、被排到面板末尾。
  // 再排一次帧任务兜底：X 是先挂 app shell、后渲染导航（脚本可能更早就位），
  // 那时同步这一次什么也查不到，晚到的那一批由它补上。
  scan();
  scheduleScan();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleScan, { once: true });
  }
  window.addEventListener('load', scheduleScan, { once: true });

  // 增量：新行出现 / X 重渲染换掉导航节点都从共享的新增节点池里来。
  // overflow 说明单批新增超上限、池可能丢节点：直接整扫一次。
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

  // SPA 导航会重挂 app shell：导航节点整棵换新，标记要在新节点上补回来
  onRouteChanged(scheduleScan);
}

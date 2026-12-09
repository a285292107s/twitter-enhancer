import { readFileSync } from 'node:fs';
import {
  budgetOf,
  createWindow,
  expect,
  HTML,
  openSettings,
  press,
  rangeState,
  report,
  script,
  setRange,
  settingState,
  sleep,
  toggleSetting,
} from './harness.mjs';

const w1 = createWindow();
w1.eval(script);
await sleep(120);

const q = (id) => w1.document.getElementById(id);
expect('时间线容器（max-width:600px，内含 cellInnerDiv）应被解锁', q('timeline').dataset.teWidthUnlocked, 'max');
expect('推文内部的 600px 盒子不再被解锁（按角色，不按尺寸）', q('tweet').dataset.teWidthUnlocked, undefined);
expect('avatar（48px）不应被误伤', q('avatar').dataset.teWidthUnlocked, undefined);
expect(
  '主列铺满内容区（980 = 行 1050 − 右栏保留的右边距 70）',
  w1.document.documentElement.style.getPropertyValue('--te-timeline-width'),
  '980px',
);

const root1 = w1.document.documentElement;
expect('主题已检测（写 html[data-te-theme]）', ['light', 'dim', 'dark'].includes(String(root1.dataset.teTheme)), true);
expect('宽时间线默认开启', root1.dataset.teTimeline, 'wide');
expect('铺满内容区时不撑开三栏行', w1.document.getElementById('row').style.minWidth, '');
expect('铺满内容区时不给行打补偿标记', w1.document.getElementById('row').dataset.teRow, undefined);
expect('右侧栏默认隐藏', root1.dataset.teSidebar, 'off');
expect('右栏隐藏时不改写行对齐', q('row').style.justifyContent, '');

expect('推文新样式已移除（不写 data-te-ui）', root1.dataset.teUi, undefined);
expect('推文留白已移除（不写 data-te-density）', root1.dataset.teDensity, undefined);
expect('导航条搜索框已移除（不写 data-te-search）', root1.dataset.teSearch, undefined);
expect('短帖大字号已移除（不写 data-te-caption-scale）', root1.dataset.teCaptionScale, undefined);
expect('左栏不再插入搜索宿主', Boolean(w1.document.querySelector('.te-search-host')), false);
expect('正文令牌不再注入（随推文新样式一并移除）', root1.style.getPropertyValue('--te-body-size'), '');
expect('行长令牌不再注入', root1.style.getPropertyValue('--te-measure'), '');

const w3 = createWindow();
w3.localStorage.setItem('twitter-enhancer:sidebar', 'false');
w3.eval(script);
await sleep(120);
const root3 = w3.document.documentElement;
const row3 = w3.document.getElementById('row');
expect('按存储恢复为显示右栏', root3.dataset.teSidebar, 'on');
expect('显示右栏时行改为左对齐锚定', row3.style.justifyContent, 'flex-start');

press(w3, 'KeyB');
await sleep(60);
expect('Alt+B 隐藏右栏', root3.dataset.teSidebar, 'off');
expect('隐藏后还原 X 原生行对齐（不做居中补偿）', row3.style.justifyContent, '');

press(w3, 'KeyB');
await sleep(60);
expect('再次 Alt+B 恢复右栏', root3.dataset.teSidebar, 'on');
expect('恢复后重新锚定为左对齐', row3.style.justifyContent, 'flex-start');

const HTML_SETTINGS = `<!doctype html><html><head></head><body>
  <div id="logoRow"><a href="/home" aria-label="X">logo</a></div>
  <nav aria-label="Primary">
    <a data-testid="AppTabBar_Home_Link" href="/home" aria-label="主页">主页</a>
    <a data-testid="AppTabBar_Explore_Link" href="/explore" aria-label="探索">探索</a>
    <a href="/i/grok" aria-label="Grok">Grok</a>
    <a data-testid="premium-signup-tab" href="/i/premium_sign_up" aria-label="Premium">Premium</a>
    <a data-testid="AppTabBar_Profile_Link" href="/somebody" aria-label="个人资料">个人资料</a>
    <button data-testid="AppTabBar_More_Menu" aria-label="更多菜单项" type="button">更多</button>
  </nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%"><div id="timeline" style="max-width:600px"><div id="tweet" style="width:600px">tweet</div></div></div>
    </div>
    <div data-testid="sidebarColumn"><form role="search"><input data-testid="SearchBox_Search_Input" /></form></div>
  </div>
  <div data-testid="GrokDrawer"><button data-testid="GrokDrawerHeader" aria-label="Grok">Grok</button></div>
</body></html>`;

const w5 = createWindow(HTML_SETTINGS);
const menu5 = new Map();
let menuId5 = 1;
w5.GM_registerMenuCommand = (label, fn) => {
  const id = menuId5++;
  menu5.set(id, { label, fn });
  return id;
};
w5.GM_unregisterMenuCommand = (id) => menu5.delete(id);
w5.eval(script);
await sleep(120);

expect('不再注册油猴菜单开关', menu5.size, 0);
const fab5 = w5.document.querySelector('.te-settings-fab');
expect('右下角出现设置按钮', Boolean(fab5), true);
expect('设置按钮有可访问名称', fab5?.getAttribute('aria-label'), '页面优化设置');
expect('设置按钮距右边与 Grok 按钮同列（20px）', fab5?.style.right, '20px');
expect('设置按钮落在 Grok 按钮上方（抽屉上缘 − 12px）', fab5?.style.bottom, '194px');
expect('设置按钮与 Grok 按钮同尺寸（55×55）', `${fab5?.style.width}x${fab5?.style.height}`, '55pxx55px');
expect('设置按钮圆角与 Grok 按钮一致（16px）', fab5?.style.borderRadius, '16px');
expect('设置按钮内的图标为 32px（与 X 按钮图标同大）', fab5?.style.getPropertyValue('--te-set-fab-icon'), '32px');

const overlay5 = w5.document.querySelector('.te-settings-overlay');
expect('弹窗默认关闭', overlay5?.getAttribute('data-te-settings-open'), 'false');

fab5.click();
await sleep(30);
expect('点击设置按钮打开弹窗', overlay5?.getAttribute('data-te-settings-open'), 'true');
expect('打开后按钮标记为展开', fab5.getAttribute('aria-expanded'), 'true');
const dialog5 = overlay5.querySelector('.te-settings-dialog');
expect('弹窗带对话框语义', dialog5?.getAttribute('role'), 'dialog');
expect('弹窗标题为「设置」', w5.document.getElementById('te-settings-title')?.textContent, '设置');

const EXPECTED_SETTINGS = [
  'timeline-wide',
  'sidebar',
  'nav-hide',
  'nav-hide-home',
  'nav-hide-explore',
  'nav-hide-i-grok',
  'nav-hide-premium-signup-tab',
  'nav-hide-profile',
  'nav-hide-more',
  'media-cap',
  'media-fit',
  'content-column',
  'carousel-index',
  'carousel-hover',
  'carousel-hover-speed',
];
const EXPECTED_GROUPS = ['布局', '左栏', '内容'];

const rows5 = [...w5.document.querySelectorAll('.te-settings-row')];
const panelIds = rows5.map((row) => row.dataset.teSetting);
const registered5 = w5.__twitterEnhancer.settings();
const expectedPanelIds = [];
for (const group of [...new Set(registered5.map((item) => item.group))]) {
  for (const item of registered5) if (item.group === group) expectedPanelIds.push(item.id);
}
expect(
  '面板的每一行都由设置注册表推导（同分组同序、无遗漏无重复）',
  panelIds.join(','),
  expectedPanelIds.join(','),
);
expect(
  '面板登记的开关与预期词汇表一致（新增 / 删除开关要改 EXPECTED_SETTINGS）',
  [...panelIds].sort().join(','),
  [...EXPECTED_SETTINGS].sort().join(','),
);
expect(
  '同组开关合并到一个小标题下',
  [...w5.document.querySelectorAll('.te-settings-group-title')].map((t) => t.textContent).join(','),
  EXPECTED_GROUPS.join(','),
);
expect('宽时间线开关初始为开', settingState(w5, 'timeline-wide'), 'true');
expect('隐藏右侧栏开关初始为开（右栏默认隐藏，面板与存储同向）', settingState(w5, 'sidebar'), 'true');
expect('内容列排版开关初始为开', settingState(w5, 'content-column'), 'true');
expect('单图等比开关初始为开', settingState(w5, 'media-fit'), 'true');
expect('轮播序号开关初始为开', settingState(w5, 'carousel-index'), 'true');
expect('轮播悬停滚动开关初始为开', settingState(w5, 'carousel-hover'), 'true');
const speedRow5 = w5.document.querySelector('.te-settings-row[data-te-setting="carousel-hover-speed"]');
const speedInput5 = speedRow5?.querySelector('.te-settings-range-input');
expect('速度行渲染成滑条（不是开关）', speedInput5?.type, 'range');
expect(
  '速度滑条的上下限 / 步进来自 CONFIG.carousel.speedRange 与 speedStep',
  `${speedInput5?.min}-${speedInput5?.max}/${speedInput5?.step}`,
  '40-400/20',
);
expect('速度行读数来自设置项的 format', speedRow5?.querySelector('.te-settings-range-value')?.textContent, '120 px/s');
expect('速度行状态记的是当前值', rangeState(w5, 'carousel-hover-speed'), '120');
expect('开关的可访问角色为 switch', rows5[0].querySelector('.te-settings-switch')?.getAttribute('role'), 'switch');

let everyRowWorks = true;
for (const row of rows5) {
  const id = row.dataset.teSetting;
  const item = registered5.find((candidate) => candidate.id === id);
  if (item?.kind === 'range') {
    const before = rangeState(w5, id);
    const input = setRange(w5, id, Number(row.querySelector('.te-settings-range-input').max));
    await sleep(30);
    const moved = rangeState(w5, id);
    input.value = String(before);
    input.dispatchEvent(new w5.Event('input', { bubbles: true }));
    await sleep(30);
    if (moved === before || rangeState(w5, id) !== before) everyRowWorks = false;
    continue;
  }
  const before = settingState(w5, id);
  toggleSetting(w5, id);
  await sleep(30);
  const toggled = settingState(w5, id);
  toggleSetting(w5, id);
  await sleep(30);
  const restored = settingState(w5, id);
  if (toggled === before || restored !== before) everyRowWorks = false;
}
expect(
  '每一行的控件都能改值并复位（面板行都接上了功能）',
  `${rows5.length}:${everyRowWorks}`,
  `${EXPECTED_SETTINGS.length}:true`,
);

toggleSetting(w5, 'sidebar');
await sleep(30);
expect('关掉「隐藏右侧栏」后右栏显示', w5.document.documentElement.dataset.teSidebar, 'on');
expect('开关状态刷新为关', settingState(w5, 'sidebar'), 'false');
expect('开关行状态标记同步', w5.document.querySelector('[data-te-setting="sidebar"]').dataset.teSettingState, 'off');

toggleSetting(w5, 'timeline-wide');
await sleep(30);
expect('关闭宽时间线后属性转为 off', w5.document.documentElement.dataset.teTimeline, 'off');
expect('关闭宽时间线后行样式被清空', w5.document.getElementById('row').style.minWidth, '');
expect('宽时间线开关状态刷新为关', settingState(w5, 'timeline-wide'), 'false');
toggleSetting(w5, 'timeline-wide');
await sleep(30);
expect('再次点击恢复宽时间线', w5.document.documentElement.dataset.teTimeline, 'wide');
expect('宽时间线开关状态刷新为开', settingState(w5, 'timeline-wide'), 'true');

press(w5, 'KeyB');
await sleep(30);
expect('Alt+B 隐藏右栏', w5.document.documentElement.dataset.teSidebar, 'off');
expect('面板中「隐藏右侧栏」开关同步为开', settingState(w5, 'sidebar'), 'true');
press(w5, 'KeyB');
await sleep(30);
expect('Alt+B 再次恢复右栏', w5.document.documentElement.dataset.teSidebar, 'on');
expect('面板中开关同步为关', settingState(w5, 'sidebar'), 'false');

const escape5 = new w5.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
w5.dispatchEvent(escape5);
await sleep(30);
expect('Esc 关闭弹窗', overlay5.getAttribute('data-te-settings-open'), 'false');
expect('Esc 关闭后按钮标记复位', fab5.getAttribute('aria-expanded'), 'false');
expect('Esc 已阻止默认行为（不惊动 X 自己的浮层）', escape5.defaultPrevented, true);

openSettings(w5);
await sleep(30);
overlay5.dispatchEvent(new w5.MouseEvent('click', { bubbles: true }));
await sleep(30);
expect('点击遮罩关闭弹窗', overlay5.getAttribute('data-te-settings-open'), 'false');

openSettings(w5);
await sleep(30);
w5.document.querySelector('.te-settings-close').click();
await sleep(30);
expect('点击关闭按钮关闭弹窗', overlay5.getAttribute('data-te-settings-open'), 'false');

const HTML_NO_DRAWER = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="rowNoDrawer" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px"></div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;
const w5b = createWindow(HTML_NO_DRAWER);
w5b.eval(script);
await sleep(120);
expect(
  '无抽屉容器的页面用固定偏移（79+55+12=146）',
  w5b.document.querySelector('.te-settings-fab')?.style.bottom,
  '146px',
);
const fab5b = w5b.document.querySelector('.te-settings-fab');
expect(
  '无 X 悬浮按钮可镜像时仍用兜底尺寸 55×55',
  `${fab5b?.style.width}x${fab5b?.style.height}`,
  '55pxx55px',
);

const HTML_RAIL = `<!doctype html><html><head></head><body>
  <div id="rail" style="position:fixed;left:320px;right:1310px">
    <div id="logoRow"><h1><a href="/home" aria-label="X">logo</a></h1></div>
    <div><nav aria-label="Primary"><a href="/home">主页</a><a href="/explore">探索</a></nav></div>
  </div>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px"></div>
    <div data-testid="sidebarColumn"><form role="search"><input data-testid="SearchBox_Search_Input" /></form></div>
  </div>
</body></html>`;

const w9 = createWindow(HTML_RAIL);
w9.eval(script);
await sleep(120);
const rail9 = w9.document.getElementById('rail');
const row9 = w9.document.getElementById('row');
const sb9 = w9.document.querySelector('[data-testid="sidebarColumn"]');
expect('左栏原生 left 未被改写', rail9.style.left, '320px');
expect('左栏原生 right 未被放开', rail9.style.right, '1310px');
expect('左栏宽度未被钉死', rail9.style.width, '');
expect('右栏隐藏时不动右栏外边距', sb9.style.marginLeft, '');
expect('右栏隐藏时不改写行对齐（交回 X 原生）', row9.style.justifyContent, '');

const w10 = createWindow(HTML_RAIL);
w10.localStorage.setItem('twitter-enhancer:sidebar', 'false');
w10.eval(script);
await sleep(120);
const rail10 = w10.document.getElementById('rail');
const row10 = w10.document.getElementById('row');
const sb10 = w10.document.querySelector('[data-testid="sidebarColumn"]');
expect('右栏显示时依然不碰左导航条', rail10.style.left, '320px');
expect('右栏显示时三栏行改为左对齐', row10.style.justifyContent, 'flex-start');
expect('右栏紧贴主列右侧（固定 30px）', sb10.style.marginLeft, '30px');

const wTabs = createWindow();
wTabs.eval(script);
await sleep(200);
const tabsRoot = wTabs.document.documentElement;
const tabItemOf = (testid) => wTabs.document.querySelector(`[data-testid="${testid}"]`);
const homeItem = tabItemOf('AppTabBar_Home_Link');
const exploreItem = tabItemOf('AppTabBar_Explore_Link');

expect('隐藏导航项总开关默认开启（门控属性）', tabsRoot.dataset.teNavHide, 'on');
expect(
  '发现 tab 并注册成设置行（home，slug 由 testid 派生）',
  Boolean(wTabs.document.querySelector('.te-settings-row[data-te-setting="nav-hide-home"]')),
  true,
);
expect(
  '发现 tab 并注册成设置行（explore）',
  Boolean(wTabs.document.querySelector('.te-settings-row[data-te-setting="nav-hide-explore"]')),
  true,
);
expect(
  '行名用 X 自己给的名字（aria-label，本地化）',
  wTabs.document.querySelector('.te-settings-row[data-te-setting="nav-hide-home"] .te-settings-label')
    ?.textContent,
  '隐藏「主页」',
);
expect('默认不隐藏任何一行', `${homeItem.dataset.teNavHidden}/${exploreItem.dataset.teNavHidden}`, 'undefined/undefined');

const navRowCount = () =>
  wTabs.document.querySelectorAll('nav[aria-label="Primary"] > a, nav[aria-label="Primary"] > button')
    .length;
const registeredNavRows = () =>
  wTabs.__twitterEnhancer
    .settings()
    .map((item) => item.id)
    .filter((id) => id.startsWith('nav-hide-') && id !== 'nav-hide');
expect('注册的行数 = nav 里 <a>/<button> 子节点数（不漏不重）', registeredNavRows().length, navRowCount());
expect(
  '没有 testid 的行也被发现（Grok：slug 由 href 派生）',
  registeredNavRows().includes('nav-hide-i-grok'),
  true,
);
expect(
  'testid 不是 AppTabBar_ 前缀的行也被发现（Premium）',
  registeredNavRows().includes('nav-hide-premium-signup-tab'),
  true,
);
expect('非链接行也被发现（更多是 button）', registeredNavRows().includes('nav-hide-more'), true);

toggleSetting(wTabs, 'nav-hide-home');
await sleep(30);
expect('打开后对应行被打上标记', homeItem.dataset.teNavHidden, '1');
expect('只影响点名的那一行', exploreItem.dataset.teNavHidden, undefined);
expect('CSS 门控下这一行真的不显示', wTabs.getComputedStyle(homeItem).display, 'none');

homeItem.remove();
const freshHome = wTabs.document.createElement('a');
freshHome.setAttribute('data-testid', 'AppTabBar_Home_Link');
freshHome.setAttribute('href', '/home');
freshHome.setAttribute('aria-label', '主页');
freshHome.textContent = '主页';
wTabs.document.querySelector('nav').appendChild(freshHome);
await sleep(220);
expect('X 换掉节点后标记被补回（用户的选择在存储里）', freshHome.dataset.teNavHidden, '1');

toggleSetting(wTabs, 'nav-hide-home');
await sleep(30);
expect('关掉这一项后标记摘掉', freshHome.dataset.teNavHidden, undefined);
toggleSetting(wTabs, 'nav-hide-explore');
await sleep(30);
expect('再隐藏第二项', exploreItem.dataset.teNavHidden, '1');
toggleSetting(wTabs, 'nav-hide');
await sleep(30);
expect('关掉总开关后门控属性转 off', tabsRoot.dataset.teNavHide, 'off');
expect('关掉总开关后所有行恢复（标记全摘）', exploreItem.dataset.teNavHidden, undefined);
toggleSetting(wTabs, 'nav-hide');
await sleep(30);
expect('重新打开总开关后按各项自己的选择恢复', exploreItem.dataset.teNavHidden, '1');
toggleSetting(wTabs, 'nav-hide-explore');
await sleep(30);

const grokItem = wTabs.document.querySelector('a[href="/i/grok"]');
const premiumItem = wTabs.document.querySelector('a[href="/i/premium_sign_up"]');
toggleSetting(wTabs, 'nav-hide-i-grok');
await sleep(30);
expect('没有 testid 的行能真的隐藏（Grok）', grokItem.dataset.teNavHidden, '1');
expect('只影响点名的那一行（Premium 不动）', premiumItem.dataset.teNavHidden, undefined);
toggleSetting(wTabs, 'nav-hide-premium-signup-tab');
await sleep(30);
expect('testid 非前缀的那一行也能隐藏（Premium）', premiumItem.dataset.teNavHidden, '1');
expect(
  'nav 外面的 logo 始终不算一行（没被标记）',
  wTabs.document.querySelector('a[aria-label="X"]').dataset.teNavHidden,
  undefined,
);
toggleSetting(wTabs, 'nav-hide-i-grok');
toggleSetting(wTabs, 'nav-hide-premium-signup-tab');
await sleep(30);

const wTabs2 = createWindow();
wTabs2.localStorage.setItem('twitter-enhancer:nav-hide-explore', 'true');
wTabs2.eval(script);
await sleep(220);
expect(
  '按存储恢复某一项的隐藏状态',
  wTabs2.document.querySelector('[data-testid="AppTabBar_Explore_Link"]').dataset.teNavHidden,
  '1',
);
expect(
  '没配过的项不会被误隐藏',
  wTabs2.document.querySelector('[data-testid="AppTabBar_Home_Link"]').dataset.teNavHidden,
  undefined,
);

const w15 = createWindow();
w15.eval(script);
await sleep(120);
const theme15 = w15.document.documentElement.dataset.teTheme;
expect('透明背景回退系统偏好而非误判暗色', theme15 === 'dark', false);
expect('透明背景下主题已写入（light）', theme15, 'light');

const w18 = createWindow();
w18.eval(script);
await sleep(150);
const timeline18 = w18.document.getElementById('timeline');
const lateLocked = w18.document.createElement('div');
lateLocked.id = 'lateLocked';
lateLocked.style.width = '600px';
lateLocked.innerHTML = '<div data-testid="cellInnerDiv">late tweet</div>';
timeline18.appendChild(lateLocked);
await sleep(200);
expect('滚动新增的 600px 内容容器被解锁', lateLocked.dataset.teWidthUnlocked, 'fixed');
expect('既有解锁标记未被打乱', timeline18.dataset.teWidthUnlocked, 'max');

const HTML_RAIL2 = HTML_RAIL.replace(
  '<div id="row" style="display:flex">',
  '<div id="row2" style="display:flex">',
);
const w11 = createWindow(HTML_RAIL2);
const SIDEBAR_SHOWN_MIN_WIDTH = '800px';
w11.localStorage.setItem('twitter-enhancer:sidebar', 'false');
w11.eval(script);
await sleep(120);
const row11a = w11.document.getElementById('row2');
expect('初始状态行被撑开', row11a.style.minWidth, SIDEBAR_SHOWN_MIN_WIDTH);
expect('初始状态右栏已锚定', w11.document.querySelector('[data-testid="sidebarColumn"]').style.marginLeft, '30px');

const row11b = w11.document.createElement('div');
row11b.id = 'row2-new';
row11b.style.display = 'flex';
const primary11b = w11.document.createElement('div');
primary11b.setAttribute('data-testid', 'primaryColumn');
primary11b.style.width = '800px';
row11b.appendChild(primary11b);
const sidebar11 = w11.document.querySelector('[data-testid="sidebarColumn"]');
sidebar11.style.marginLeft = '';
row11b.appendChild(sidebar11);
w11.document.getElementById('row2').replaceWith(row11b);
await sleep(0);
const row11b2 = w11.document.getElementById('row2-new');
expect(
  '重挂行后同一任务内即重新撑开（不等 120ms 节流）',
  row11b2.style.minWidth,
  SIDEBAR_SHOWN_MIN_WIDTH,
);
expect(
  '重挂行后同一任务内右栏锚点即重新写入',
  w11.document.querySelector('[data-testid="sidebarColumn"]').style.marginLeft,
  '30px',
);
expect('重挂行后左导航条依然不被改写', w11.document.getElementById('rail').style.left, '320px');
w11.history.pushState({}, '', '/explore');
await sleep(120);
expect('路由广播后行仍被撑开', row11b2.style.minWidth, SIDEBAR_SHOWN_MIN_WIDTH);
expect(
  '路由广播后右栏锚点保持',
  w11.document.querySelector('[data-testid="sidebarColumn"]').style.marginLeft,
  '30px',
);

const w19 = createWindow();
w19.eval(script);
await sleep(150);
const oldPrimary19 = w19.document.querySelector('[data-testid="primaryColumn"]');
const newPrimary19 = w19.document.createElement('div');
newPrimary19.setAttribute('data-testid', 'primaryColumn');
newPrimary19.style.width = '800px';
const newWrap19 = w19.document.createElement('div');
newWrap19.style.width = '100%';
const newLocked19 = w19.document.createElement('div');
newLocked19.id = 'newLocked';
newLocked19.style.width = '600px';
newLocked19.innerHTML = '<div data-testid="cellInnerDiv">new tweet</div>';
newWrap19.appendChild(newLocked19);
newPrimary19.appendChild(newWrap19);
oldPrimary19.replaceWith(newPrimary19);
await sleep(400);
expect(
  '主列被替换后新主列内的锁宽容器被解锁',
  newLocked19.dataset.teWidthUnlocked,
  'fixed',
);

const HTML_MEDIA = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a><a href="/explore">探索</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div id="mcWrap" data-w="718" data-h="900" style="padding-bottom: calc(100% - 4px)">
          <div id="mcRegion" data-w="718" data-h="774">
            <div data-testid="tweetPhoto">图片</div>
          </div>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wMedia = createWindow(HTML_MEDIA);
wMedia.eval(script);
await sleep(180);
const regionM = wMedia.document.getElementById('mcRegion');
const wrapM = wMedia.document.getElementById('mcWrap');
expect('宽列超高媒体行宿主被钳制', regionM.dataset.teMediaCapped, '1');
expect('宿主 layout 高度压到预算', regionM.style.height, `${budgetOf(wMedia)}px`);
expect('只改高度、不加 transform（避免双重缩放）', regionM.style.transform, '');
expect('纯包裹层一并压到预算', wrapM.style.height, `${budgetOf(wMedia)}px`);
expect('包裹层也打上钳制标记', wrapM.dataset.teMediaCapped, '1');
expect('百分比 padding 比例盒的 padding 归零', wrapM.style.paddingBottom, '0px');

toggleSetting(wMedia, 'media-cap');
await sleep(30);
expect('面板关闭媒体钳制后宿主解锁', regionM.dataset.teMediaCapped, undefined);
expect('面板关闭媒体钳制后清除 height', regionM.style.height, '');
expect('面板关闭媒体钳制后还原包裹层原始 padding', wrapM.style.paddingBottom, 'calc(100% - 4px)');
expect('媒体钳制开关状态刷新为关', settingState(wMedia, 'media-cap'), 'false');
toggleSetting(wMedia, 'media-cap');
await sleep(30);
expect('面板重新开启后媒体再次被钳制', regionM.dataset.teMediaCapped, '1');
expect('媒体钳制开关状态刷新为开', settingState(wMedia, 'media-cap'), 'true');

regionM.setAttribute('data-w', '300');
regionM.setAttribute('data-h', '300');
wrapM.setAttribute('data-w', '300');
wrapM.setAttribute('data-h', '300');
wMedia.document.dispatchEvent(new wMedia.CustomEvent('te:layout'));
await sleep(300);
expect('媒体回落到预算内自动解锁', regionM.dataset.teMediaCapped, undefined);
expect('包裹层同步解锁', wrapM.dataset.teMediaCapped, undefined);
expect('解锁后清除 height', regionM.style.height, '');
expect('解锁后清除包裹层 height', wrapM.style.height, '');
expect('解锁后还原包裹层原始 padding', wrapM.style.paddingBottom, 'calc(100% - 4px)');

const HTML_CAROUSEL = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div id="contentColumn" style="width:600px">
          <div data-testid="cellInnerDiv">
            <div id="carouselTweet" style="width:600px">
              <div data-testid="ScrollSnap-List">
                <div id="carouselCell" style="width:562px">轮播格（宽度来自媒体比例）</div>
                <div data-testid="tweetPhoto"><img id="carouselImg" style="width:560px" /></div>
              </div>
              <div id="lockedInTweet" style="width:600px">轮播推文里轮播之外的写死容器</div>
              <div id="fixed562Outside" style="width:562px">轮播之外的写死 562px</div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wCar = createWindow(HTML_CAROUSEL);
wCar.eval(script);
await sleep(220);
expect(
  '轮播格（562px，正好落在锁宽区间内）不被打解锁标记',
  wCar.document.getElementById('carouselCell').dataset.teWidthUnlocked,
  undefined,
);
expect(
  '轮播格内的 tweetPhoto / img 不被打解锁标记',
  wCar.document.getElementById('carouselImg').dataset.teWidthUnlocked,
  undefined,
);
expect(
  '轮播之外写死 562px 的容器也不解锁（在内容单元内部，按角色排除）',
  wCar.document.getElementById('fixed562Outside').dataset.teWidthUnlocked,
  undefined,
);
expect(
  '内容单元（cellInnerDiv）内部的推文容器不解锁',
  wCar.document.getElementById('carouselTweet').dataset.teWidthUnlocked,
  undefined,
);
expect(
  '内容单元内部、轮播之外的写死容器同样不解锁',
  wCar.document.getElementById('lockedInTweet').dataset.teWidthUnlocked,
  undefined,
);
expect(
  '承载内容单元的列容器（600px）才被解锁',
  wCar.document.getElementById('contentColumn').dataset.teWidthUnlocked,
  'fixed',
);

const wOver = createWindow();
wOver.eval(script);
await sleep(150);
const tlOver = wOver.document.getElementById('timeline');
const fragOver = wOver.document.createDocumentFragment();
let burstLocked;
for (let i = 0; i < 3002; i += 1) {
  const d = wOver.document.createElement('div');
  if (i === 0) {
    d.id = 'burstLocked';
    d.style.width = '600px';
    d.innerHTML = '<div data-testid="cellInnerDiv"></div>';
    burstLocked = d;
  }
  fragOver.appendChild(d);
}
tlOver.appendChild(fragOver);
await sleep(700);
expect('溢出后新增的锁宽元素被整树补扫命中', burstLocked.dataset.teWidthUnlocked, 'fixed');
expect('溢出补扫不打乱既有解锁标记', wOver.document.getElementById('timeline').dataset.teWidthUnlocked, 'max');

const HTML_MEDIA_LATE = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a><a href="/explore">探索</a></nav>
  <div id="rowLate" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%"></div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wML = createWindow(HTML_MEDIA_LATE);
wML.eval(script);
await sleep(150);
const colLate = wML.document.querySelector('[data-testid="primaryColumn"] > div');
const cellA = wML.document.createElement('div');
cellA.setAttribute('data-testid', 'cellInnerDiv');
cellA.id = 'cellA';
const wrapA = wML.document.createElement('div');
wrapA.id = 'wrapA';
wrapA.setAttribute('data-w', '718');
wrapA.setAttribute('data-h', '900');
const photoA = wML.document.createElement('div');
photoA.setAttribute('data-testid', 'tweetPhoto');
photoA.textContent = '图A';
wrapA.appendChild(photoA);
cellA.appendChild(wrapA);
const cellB = wML.document.createElement('div');
cellB.setAttribute('data-testid', 'cellInnerDiv');
cellB.id = 'cellB';
const wrapB = wML.document.createElement('div');
wrapB.id = 'wrapB';
wrapB.setAttribute('data-w', '718');
wrapB.setAttribute('data-h', '900');
const photoB = wML.document.createElement('div');
photoB.setAttribute('data-testid', 'tweetPhoto');
photoB.textContent = '图B';
wrapB.appendChild(photoB);
cellB.appendChild(wrapB);
colLate.appendChild(cellA);
colLate.appendChild(cellB);
await sleep(450);
expect('滚动新增的媒体宿主 A 被增量钳制', wrapA.dataset.teMediaCapped, '1');
expect('滚动新增的媒体宿主 B 被增量钳制', wrapB.dataset.teMediaCapped, '1');
expect('增量钳制只改宿主 layout height', wrapA.style.height, `${budgetOf(wML)}px`);

const imgA = wML.document.createElement('img');
imgA.id = 'imgA';
wrapA.appendChild(imgA);
wrapA.setAttribute('data-h', '300');
imgA.dispatchEvent(new wML.Event('load', { bubbles: true }));
await sleep(250);
expect('宿主 A 图片回落预算内后解锁', wrapA.dataset.teMediaCapped, undefined);
expect('宿主 A 解锁后清除 height', wrapA.style.height, '');
expect('宿主 B 不受 A 的加载影响仍保持钳制', wrapB.dataset.teMediaCapped, '1');
expect('宿主 B 高度仍为预算', wrapB.style.height, `${budgetOf(wML)}px`);

const HTML_CHAT = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a><a href="/explore">探索</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" data-w="1187" style="width:1187px">
      <div id="chatPane" style="width:100%">
        <div id="chatLocked" style="width:600px">会话</div>
      </div>
    </div>
  </div>
</body></html>`;

const wChat = createWindow(HTML_CHAT, 'https://x.com/i/chat/pin/new');
wChat.eval(script);
await sleep(220);
expect('X Chat 路由下不启用宽主列', wChat.document.documentElement.dataset.teTimeline, 'off');
expect('X Chat 路由下不写宽度变量', wChat.document.documentElement.dataset.teTimelineWidth, undefined);
expect('X Chat 路由下不撑开三栏行', wChat.document.getElementById('row').style.minWidth, '');
expect(
  'X Chat 下解锁器停摆（原生 1187 双栏不被改写）',
  wChat.document.getElementById('chatLocked').dataset.teWidthUnlocked,
  undefined,
);

const HTML_GROK = HTML_CHAT.replace('data-w="1187" style="width:1187px"', 'data-w="980" style="width:980px"');
const wGrok = createWindow(HTML_GROK, 'https://x.com/i/grok');
wGrok.eval(script);
await sleep(220);
expect('Grok 页（行里没有右栏）不启用宽主列', wGrok.document.documentElement.dataset.teTimeline, 'off');
expect('Grok 页不写宽度变量', wGrok.document.documentElement.dataset.teTimelineWidth, undefined);
expect('Grok 页解锁器停摆（原生 980 单栏不被改写）', wGrok.document.getElementById('chatLocked').dataset.teWidthUnlocked, undefined);

const HTML_WIDE_COLUMN = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a><a href="/explore">探索</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" data-w="1400" style="width:1400px"></div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;
const wWide = createWindow(HTML_WIDE_COLUMN);
wWide.eval(script);
await sleep(220);
expect('三栏页但主列原生已宽于目标时不收窄', wWide.document.documentElement.dataset.teTimeline, 'off');
expect('主列原生已宽于目标时不写宽度变量', wWide.document.documentElement.dataset.teTimelineWidth, undefined);

const wTimeline = createWindow();
wTimeline.eval(script);
await sleep(220);
expect('时间线页原生 600px 仍正常放宽', wTimeline.document.documentElement.dataset.teTimeline, 'wide');
expect('时间线页宽度变量为 980px', wTimeline.document.documentElement.style.getPropertyValue('--te-timeline-width'), '980px');

const wGate = createWindow();
wGate.eval(script);
await sleep(200);
expect('门控前置：宽列开启时既有元素已解锁', wGate.document.getElementById('timeline').dataset.teWidthUnlocked, 'max');

toggleSetting(wGate, 'timeline-wide');
await sleep(60);
expect('关闭宽列后既有解锁标记被撤销', wGate.document.getElementById('timeline').dataset.teWidthUnlocked, undefined);

const tlGate = wGate.document.getElementById('timeline');
const lateGate = wGate.document.createElement('div');
lateGate.id = 'lateGate';
lateGate.style.width = '600px';
lateGate.innerHTML = '<div data-testid="cellInnerDiv">late tweet while off</div>';
tlGate.appendChild(lateGate);
await sleep(320);
expect('关闭宽列后新增锁宽元素不被打标记', lateGate.dataset.teWidthUnlocked, undefined);
expect('关闭宽列后既有元素仍无标记', wGate.document.getElementById('timeline').dataset.teWidthUnlocked, undefined);

toggleSetting(wGate, 'timeline-wide');
await sleep(420);
expect('重新开启宽列后新增元素被整树补扫解锁', lateGate.dataset.teWidthUnlocked, 'fixed');
expect('重新开启宽列后既有元素恢复标记', wGate.document.getElementById('timeline').dataset.teWidthUnlocked, 'max');

const wNav = createWindow();
wNav.eval(script);
await sleep(200);
expect('导航前宽列已开启', wNav.document.documentElement.dataset.teTimeline, 'wide');
expect('导航前主列已铺满内容区（980）', wNav.document.documentElement.dataset.teTimelineWidth, '980');

wNav.history.pushState({}, '', '/i/chat');
await sleep(160);
expect('SPA 导航到 X Chat 后撤销宽列', wNav.document.documentElement.dataset.teTimeline, 'off');
expect('SPA 导航到 X Chat 后清掉行的 min-width', wNav.document.getElementById('row').style.minWidth, '');
expect('SPA 导航到 X Chat 后解锁标记被撤销', wNav.document.getElementById('timeline').dataset.teWidthUnlocked, undefined);

wNav.history.pushState({}, '', '/home');
await sleep(160);
expect('导航回时间线后恢复宽列', wNav.document.documentElement.dataset.teTimeline, 'wide');
expect('导航回时间线后主列重新铺满内容区', wNav.document.documentElement.dataset.teTimelineWidth, '980');
expect('导航回时间线后重新解锁', wNav.document.getElementById('timeline').dataset.teWidthUnlocked, 'max');

const wGrokNav = createWindow(HTML_RAIL2);
wGrokNav.eval(script);
await sleep(200);
expect('导航前（/home）宽列已开启', wGrokNav.document.documentElement.dataset.teTimeline, 'wide');

const grokRow = wGrokNav.document.createElement('div');
grokRow.id = 'row-grok';
grokRow.style.display = 'flex';
const grokPrimary = wGrokNav.document.createElement('div');
grokPrimary.setAttribute('data-testid', 'primaryColumn');
grokPrimary.setAttribute('data-w', '980');
grokPrimary.style.width = '980px';
grokRow.appendChild(grokPrimary);
wGrokNav.document.getElementById('row2').replaceWith(grokRow);
wGrokNav.history.pushState({}, '', '/i/grok');
await sleep(120);
expect('导航到 Grok 后撤销宽列', wGrokNav.document.documentElement.dataset.teTimeline, 'off');
const grokLocked = wGrokNav.document.createElement('div');
grokLocked.id = 'grokLocked';
grokLocked.style.width = '600px';
grokPrimary.appendChild(grokLocked);
await sleep(240);
expect('Grok 页解锁器停摆（新增锁宽容器不被打标记）', grokLocked.dataset.teWidthUnlocked, undefined);

const homeRow = wGrokNav.document.createElement('div');
homeRow.id = 'row-home';
homeRow.style.display = 'flex';
homeRow.setAttribute('data-w', '1050');
const homePrimary = wGrokNav.document.createElement('div');
homePrimary.setAttribute('data-testid', 'primaryColumn');
homePrimary.style.width = '600px';
homeRow.appendChild(homePrimary);
const homeSidebar = wGrokNav.document.createElement('div');
homeSidebar.setAttribute('data-testid', 'sidebarColumn');
homeSidebar.style.marginRight = '70px';
homeRow.appendChild(homeSidebar);
grokRow.replaceWith(homeRow);
wGrokNav.history.pushState({}, '', '/home');
await sleep(160);
expect('导航回 /home 后恢复宽列', wGrokNav.document.documentElement.dataset.teTimeline, 'wide');
expect('导航回 /home 后主列重新铺满内容区（980）', wGrokNav.document.documentElement.dataset.teTimelineWidth, '980');

const HTML_FIT = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div id="fitWrap" data-w="896" data-h="891" style="padding-bottom: 99.44%">
          <div id="fitHost" data-w="896" data-h="891">
            <div id="fitPhoto" data-testid="tweetPhoto" style="margin: 0px"><img id="fitImg" /></div>
          </div>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wFit = createWindow(HTML_FIT);
const fitImg = wFit.document.getElementById('fitImg');
Object.defineProperty(fitImg, 'naturalWidth', { configurable: true, value: 900 });
Object.defineProperty(fitImg, 'naturalHeight', { configurable: true, value: 895 });
wFit.eval(script);
await sleep(200);
const fitHost = wFit.document.getElementById('fitHost');
const fitPhoto = wFit.document.getElementById('fitPhoto');
expect('单图超预算时宿主仍被钳制', fitHost.dataset.teMediaCapped, '1');
expect('fit 模式按原比例缩宽度', fitPhoto.style.width, `${Math.round((budgetOf(wFit) * 900) / 895)}px`);
expect('fit 模式高度取满预算', fitPhoto.style.height, `${budgetOf(wFit)}px`);
expect('fit 模式宿主收到与图片同宽（不再比图片大）', fitHost.style.width, `${Math.round((budgetOf(wFit) * 900) / 895)}px`);
expect(
  'fit 标记同时打在图片容器与宿主上（解锁器据此放过它们）',
  `${fitPhoto.dataset.teMediaFit}/${fitHost.dataset.teMediaFit}`,
  '1/1',
);

const wUnlock = createWindow(HTML_FIT);
const unlockImg = wUnlock.document.getElementById('fitImg');
Object.defineProperty(unlockImg, 'naturalWidth', { configurable: true, value: 900 });
Object.defineProperty(unlockImg, 'naturalHeight', { configurable: true, value: 895 });
const makeColumn = (id, marked) => {
  const el = wUnlock.document.createElement('div');
  el.id = id;
  el.style.width = '608px';
  el.innerHTML = '<div data-testid="cellInnerDiv"></div>';
  if (marked) el.dataset.teScriptSized = '1';
  wUnlock.document.querySelector('[data-testid="primaryColumn"]').appendChild(el);
};
makeColumn('unlockControlMarked', true);
makeColumn('unlockControlPlain', false);
wUnlock.eval(script);
await sleep(260);
expect(
  '解锁器放过 fit 过的图片容器（宽度是媒体比例，不是容器上限）',
  wUnlock.document.getElementById('fitPhoto').dataset.teWidthUnlocked,
  undefined,
);
expect(
  '解锁器放过 fit 过的宿主',
  wUnlock.document.getElementById('fitHost').dataset.teWidthUnlocked,
  undefined,
);
expect(
  '带脚本自写标记的列容器不解锁（禁止自反馈）',
  wUnlock.document.getElementById('unlockControlMarked').dataset.teWidthUnlocked,
  undefined,
);
expect(
  '同结构、无脚本自写标记的列容器照旧解锁（判据是标记，不是宽度）',
  wUnlock.document.getElementById('unlockControlPlain').dataset.teWidthUnlocked,
  'fixed',
);

toggleSetting(wFit, 'media-fit');
await sleep(60);
expect('关闭单图等比后清除图片内联宽度', fitPhoto.style.width, '');
expect('关闭单图等比后宿主宽度也还原', fitHost.style.width, '');
expect('关闭单图等比后清除 fit 标记', fitPhoto.dataset.teMediaFit, undefined);
expect('关闭单图等比后宿主仍被钳制（旧行为）', fitHost.dataset.teMediaCapped, '1');
expect('单图等比开关状态刷新为关', settingState(wFit, 'media-fit'), 'false');
toggleSetting(wFit, 'media-fit');
await sleep(60);
expect('重新开启单图等比后再次等比缩宽度', fitPhoto.style.width, `${Math.round((budgetOf(wFit) * 900) / 895)}px`);
expect('单图等比开关状态刷新为开', settingState(wFit, 'media-fit'), 'true');

const HTML_FIT_CAROUSEL = HTML_FIT.replace(
  '<div id="fitPhoto" data-testid="tweetPhoto" style="margin: 0px"><img id="fitImg" /></div>',
  `<div data-testid="ScrollSnap-List">
     <div data-testid="tweetPhoto"><img id="fitImg" /></div>
     <div data-testid="tweetPhoto"><img id="fitImg2" /></div>
   </div>`,
);
const wFitCar = createWindow(HTML_FIT_CAROUSEL);
const carImg = wFitCar.document.getElementById('fitImg');
Object.defineProperty(carImg, 'naturalWidth', { configurable: true, value: 900 });
Object.defineProperty(carImg, 'naturalHeight', { configurable: true, value: 895 });
wFitCar.eval(script);
await sleep(200);
expect(
  '轮播里不做单图等比（否则会破坏 X 自己的比例重排）',
  wFitCar.document.querySelector('[data-te-media-fit]'),
  null,
);

const HTML_VIEWER = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div role="dialog" id="viewerRoot" data-w="1090" data-h="852">
          <div id="viewerSlot" data-w="1090" data-h="852">
            <div id="viewerPhoto" data-testid="tweetPhoto" data-w="1090" data-h="852"><img id="viewerImg" /></div>
          </div>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;
const wViewer = createWindow(HTML_VIEWER);
const viewerImg = wViewer.document.getElementById('viewerImg');
Object.defineProperty(viewerImg, 'naturalWidth', { configurable: true, value: 512 });
Object.defineProperty(viewerImg, 'naturalHeight', { configurable: true, value: 768 });
wViewer.eval(script);
await sleep(200);
const viewerPhoto = wViewer.document.getElementById('viewerPhoto');
expect('全屏媒体查看器里的媒体不打单图等比标记', viewerPhoto.dataset.teMediaFit, undefined);
expect('全屏媒体查看器里的媒体不打钳制标记', viewerPhoto.closest('[data-te-media-capped]'), null);
expect('全屏媒体查看器里的媒体不被写内联宽度', viewerPhoto.style.width, '');

const HTML_COLUMN = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div data-testid="cellInnerDiv" id="heroCell">
          <article data-testid="tweet" id="tweetHero">
            <div data-testid="User-Name">作者</div>
            <div data-testid="tweetText"><img alt="☀️" /><img alt="🌱" /></div>
            <div id="carouselRow" data-w="978">
              <div data-testid="ScrollSnap-List" id="snapList">
                <div data-w="291" id="tile1"></div>
                <div data-w="291" id="tile2"></div>
                <div data-w="291" id="tile3"></div>
              </div>
            </div>
            <div role="group"><div data-testid="reply"></div><div data-testid="views"></div></div>
            <a href="/alice/status/111">时间</a>
          </article>
        </div>
        <div data-testid="cellInnerDiv" id="shortCell">
          <article data-testid="tweet" id="tweetShort">
            <div data-testid="tweetText">太强了</div>
            <a href="/bob/status/222">时间</a>
          </article>
        </div>
        <div data-testid="cellInnerDiv" id="longCell">
          <article data-testid="tweet" id="tweetLong">
            <div data-testid="tweetText">${'长'.repeat(40)}</div>
            <a href="/carol/status/333">时间</a>
          </article>
        </div>
        <div data-testid="cellInnerDiv" id="mediaCell">
          <article data-testid="tweet" id="tweetMedia">
            <div data-testid="tweetPhoto">图</div>
            <a href="/dave/status/444">时间</a>
          </article>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wCol = createWindow(HTML_COLUMN, 'https://x.com/alice/status/111');
wCol.eval(script);
await sleep(220);
const colRoot = wCol.document.documentElement;
const tweetHero = wCol.document.getElementById('tweetHero');
expect('内容列排版默认开启', colRoot.dataset.teColumn, 'on');
expect('焦点帖被标记（URL 里的那条）', tweetHero.dataset.teHero, '1');
expect('焦点帖的单元格被标记（CSS 据此去掉下边界线）', wCol.document.getElementById('heroCell').dataset.teHeroCell, '1');
expect('回复不会被标成焦点帖', wCol.document.getElementById('tweetShort').dataset.teHero, undefined);
expect('多图轮播写出序号（1/3）', wCol.document.getElementById('carouselRow').dataset.teCarousel, '1/3');
expect('单图帖不写轮播序号', wCol.document.getElementById('mediaCell').dataset.teCarousel, undefined);
expect('不再写内容语义分类（短帖大字号已移除）', tweetHero.dataset.teCaption, undefined);

toggleSetting(wCol, 'content-column');
await sleep(60);
expect('关闭内容列排版后属性转为 off', colRoot.dataset.teColumn, 'off');
expect('关闭后清除焦点帖标记', tweetHero.dataset.teHero, undefined);
expect('关闭后清除单元格标记', wCol.document.getElementById('heroCell').dataset.teHeroCell, undefined);
expect('关闭后清除轮播序号', wCol.document.getElementById('carouselRow').dataset.teCarousel, undefined);
expect('内容列排版开关状态刷新为关', settingState(wCol, 'content-column'), 'false');
toggleSetting(wCol, 'content-column');
await sleep(60);
expect('重新开启后焦点帖标记恢复', tweetHero.dataset.teHero, '1');
expect('内容列排版开关状态刷新为开', settingState(wCol, 'content-column'), 'true');

expect('轮播序号门控属性默认开启', colRoot.dataset.teCarouselIndex, 'on');
toggleSetting(wCol, 'carousel-index');
await sleep(60);
expect('关闭轮播序号后角标属性被清掉', wCol.document.getElementById('carouselRow').dataset.teCarousel, undefined);
expect('关闭轮播序号不影响焦点帖标记', tweetHero.dataset.teHero, '1');
expect('轮播序号门控属性转为 off', colRoot.dataset.teCarouselIndex, 'off');
expect('轮播序号开关状态刷新为关', settingState(wCol, 'carousel-index'), 'false');
toggleSetting(wCol, 'carousel-index');
await sleep(60);
expect('重新开启后角标恢复', wCol.document.getElementById('carouselRow').dataset.teCarousel, '1/3');
expect('轮播序号门控属性恢复为 on', colRoot.dataset.teCarouselIndex, 'on');

const HTML_CAROUSEL_HOST = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div id="carRow" data-w="978" data-h="900" style="padding-bottom: 90%">
          <div data-testid="ScrollSnap-List" id="carList" data-w="978" data-h="900">
            <div id="carBox" data-w="591" data-h="900">
              <div data-testid="tweetPhoto" id="carPhoto" data-w="591" data-h="900"><img id="carImg" /></div>
            </div>
            <div id="carBox2" data-w="591" data-h="900">
              <div data-testid="tweetPhoto" data-w="591" data-h="900"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wCarHost = createWindow(HTML_CAROUSEL_HOST);
const carHostImg = wCarHost.document.getElementById('carImg');
Object.defineProperty(carHostImg, 'naturalWidth', { configurable: true, value: 900 });
Object.defineProperty(carHostImg, 'naturalHeight', { configurable: true, value: 895 });
wCarHost.eval(script);
await sleep(220);
const carHostList = wCarHost.document.getElementById('carList');
const carHostBox = wCarHost.document.getElementById('carBox');
expect('轮播列表自身作为行宿主被钳制', carHostList.dataset.teMediaCapped, '1');
expect('轮播列表被压到预算高度', carHostList.style.height, `${budgetOf(wCarHost)}px`);
expect('轮播格（宽 591 ≥ lockWidth）不被单独当成宿主', carHostBox.dataset.teMediaCapped, undefined);
expect(
  '轮播里的媒体不参与单图等比',
  wCarHost.document.querySelectorAll('[data-te-media-fit]').length,
  0,
);
expect('轮播列表外层（比例盒）一并压到预算', wCarHost.document.getElementById('carRow').style.height, `${budgetOf(wCarHost)}px`);

const HTML_CAROUSEL_ONE = HTML_CAROUSEL_HOST.replace(
  '<div id="carBox2" data-w="591" data-h="900">\n              <div data-testid="tweetPhoto" data-w="591" data-h="900"></div>\n            </div>',
  '',
);
const wCarOne = createWindow(HTML_CAROUSEL_ONE);
const carOneImg = wCarOne.document.getElementById('carImg');
Object.defineProperty(carOneImg, 'naturalWidth', { configurable: true, value: 900 });
Object.defineProperty(carOneImg, 'naturalHeight', { configurable: true, value: 895 });
wCarOne.eval(script);
await sleep(220);
expect(
  '单格轮播（逐格渲染中间态）也不进 fit',
  wCarOne.document.querySelectorAll('[data-te-media-fit]').length,
  0,
);
expect('单格轮播仍按行宿主钳制', wCarOne.document.getElementById('carList').dataset.teMediaCapped, '1');

const installScrollStub = (list, contentWidth, rtl = false) => {
  const distance = Math.max(0, contentWidth - list.clientWidth);
  const [min, max] = rtl ? [-distance, 0] : [0, distance];
  let value = 0;
  Object.defineProperty(list, 'scrollLeft', {
    configurable: true,
    get: () => value,
    set: (next) => {
      value = Math.min(Math.max(next, min), max);
    },
  });
};

const HTML_HOVER = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div data-testid="cellInnerDiv">
          <article data-testid="tweet">
            <div id="hoverRow" data-w="978" data-h="900">
              <div data-testid="ScrollSnap-prevButtonWrapper" id="hoverPrev">
                <button aria-label="上一个" disabled aria-disabled="true">‹</button>
              </div>
              <div data-testid="ScrollSnap-List" id="hoverList" data-w="600" data-h="900">
                <div data-testid="tweetPhoto" data-w="600" data-h="900"></div>
                <div data-testid="tweetPhoto" data-w="600" data-h="900"></div>
                <div data-testid="tweetPhoto" data-w="600" data-h="900"></div>
              </div>
              <div data-testid="ScrollSnap-nextButtonWrapper" id="hoverNext">
                <button aria-label="下一步">›</button>
              </div>
            </div>
            <div id="hoverSpareRow" data-w="978">
              <div data-testid="ScrollSnap-List" id="hoverSpare" data-w="600">
                <div data-testid="tweetPhoto" data-w="600" data-h="900"></div>
                <div data-testid="tweetPhoto" data-w="600" data-h="900"></div>
              </div>
            </div>
            <a href="/alice/status/111">时间</a>
          </article>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wHover = createWindow(HTML_HOVER);
const hoverRoot = wHover.document.documentElement;
const hoverList = wHover.document.getElementById('hoverList');
const hoverPrev = wHover.document.getElementById('hoverPrev');
const hoverNext = wHover.document.getElementById('hoverNext');
const hoverOver = (wrapper) =>
  wrapper
    .querySelector('button')
    .dispatchEvent(new wHover.MouseEvent('mouseover', { bubbles: true }));
const hoverOut = (wrapper) =>
  wrapper.dispatchEvent(
    new wHover.MouseEvent('mouseout', { bubbles: true, relatedTarget: wHover.document.body }),
  );

installScrollStub(hoverList, 1800);
wHover.eval(script);
await sleep(200);

expect('轮播悬停滚动默认开启（门控属性）', hoverRoot.dataset.teCarouselHover, 'on');
expect('生效速度 = CONFIG 的默认速度', hoverRoot.dataset.teCarouselSpeed, '120');

hoverOver(hoverNext);
expect('悬停箭头时列表被打上瞬时标记（正在驱动）', hoverList.dataset.teCarouselScrolling, '1');
expect('悬停过的列表被标成常驻「不吸附」（位置停在哪就是哪）', hoverList.dataset.teCarouselFree, '1');
await sleep(240);
expect('悬停期间列表缓慢向右滚动', hoverList.scrollLeft > 0, true);

hoverOut(hoverNext);
await sleep(60);
const stoppedAt = hoverList.scrollLeft;
await sleep(180);
expect('移开箭头后停止滚动（位置不回退）', hoverList.scrollLeft, stoppedAt);
expect('移开后摘掉瞬时标记（平滑滚动交回 X）', hoverList.dataset.teCarouselScrolling, undefined);
expect('移开后常驻「不吸附」标记仍在（位置不会被吸走）', hoverList.dataset.teCarouselFree, '1');

expect('没碰过的轮播不被标成不吸附', wHover.document.getElementById('hoverSpare').dataset.teCarouselFree, undefined);

hoverList.scrollLeft = 400;
hoverPrev.querySelector('button').removeAttribute('disabled');
hoverPrev.querySelector('button').setAttribute('aria-disabled', 'false');
hoverOver(hoverPrev);
await sleep(240);
expect('悬停「上一个」箭头时向左滚动', hoverList.scrollLeft < 400, true);
hoverOut(hoverPrev);

hoverList.scrollLeft = 0;
hoverNext.querySelector('button').setAttribute('disabled', '');
hoverOver(hoverNext);
await sleep(220);
expect(
  '箭头 disabled 但列表能滚时照旧滚动（不拿 X 的派生状态当门）',
  hoverList.scrollLeft > 0,
  true,
);
hoverOut(hoverNext);
hoverNext.querySelector('button').removeAttribute('disabled');

hoverList.scrollLeft = 1200;
hoverOver(hoverNext);
await sleep(260);
expect('滚到头（位置不再推进）后自动收手', hoverList.scrollLeft, 1200);
hoverList.scrollLeft = 600;
await sleep(150);
expect('收手后循环真的停了（不再把位置拽回目标）', hoverList.scrollLeft, 600);
expect('到头收手也摘掉瞬时标记', hoverList.dataset.teCarouselScrolling, undefined);
hoverOut(hoverNext);
hoverList.scrollLeft = 0;

setRange(wHover, 'carousel-hover-speed', 400);
await sleep(30);
expect('滑条改速度后生效值跟着变', hoverRoot.dataset.teCarouselSpeed, '400');
hoverOver(hoverNext);
await sleep(240);
const fast = hoverList.scrollLeft;
hoverOut(hoverNext);
setRange(wHover, 'carousel-hover-speed', 40);
await sleep(30);
hoverList.scrollLeft = 0;
hoverOver(hoverNext);
await sleep(240);
const slow = hoverList.scrollLeft;
hoverOut(hoverNext);
expect('速度快时同一段时间滚得更远（400 vs 40 px/s）', fast > slow * 2, true);

toggleSetting(wHover, 'carousel-hover');
await sleep(60);
expect('关闭后门控属性转为 off', hoverRoot.dataset.teCarouselHover, 'off');
expect('关闭后清掉常驻「不吸附」标记（吸附交回 X）', hoverList.dataset.teCarouselFree, undefined);
hoverList.scrollLeft = 0;
hoverOver(hoverNext);
await sleep(200);
expect('关闭后悬停箭头不再滚动', hoverList.scrollLeft, 0);
expect('关闭后不写瞬时标记', hoverList.dataset.teCarouselScrolling, undefined);
expect('关闭后也不写常驻标记', hoverList.dataset.teCarouselFree, undefined);
hoverOut(hoverNext);

expect(
  '速度写回存储（与开关同一套 key 前缀）',
  wHover.localStorage.getItem('twitter-enhancer:carousel-hover-speed'),
  '40',
);

const wHover2 = createWindow(HTML_HOVER);
wHover2.localStorage.setItem('twitter-enhancer:carousel-hover-speed', '300');
wHover2.eval(script);
await sleep(200);
expect(
  '按存储恢复速度（数值项也能 hydrate）',
  wHover2.document.documentElement.dataset.teCarouselSpeed,
  '300',
);
expect('面板滑条显示存储里的值', rangeState(wHover2, 'carousel-hover-speed'), '300');

const wRtl = createWindow(
  HTML_HOVER.replace('id="hoverList" data-w="600"', 'id="hoverList" style="direction:rtl" data-w="600"'),
);
const rtlList = wRtl.document.getElementById('hoverList');
const rtlNext = wRtl.document.getElementById('hoverNext');
const rtlPrev = wRtl.document.getElementById('hoverPrev');
const rtlOver = (wrapper) =>
  wrapper.querySelector('button').dispatchEvent(new wRtl.MouseEvent('mouseover', { bubbles: true }));
const rtlOut = (wrapper) =>
  wrapper.dispatchEvent(
    new wRtl.MouseEvent('mouseout', { bubbles: true, relatedTarget: wRtl.document.body }),
  );
installScrollStub(rtlList, 1800, true);
wRtl.eval(script);
await sleep(200);
expect('RTL 容器的方向判据来自计算样式', wRtl.getComputedStyle(rtlList).direction, 'rtl');
rtlOver(rtlNext);
await sleep(240);
expect('RTL 下悬停「下一个」向负方向滚（scrollLeft 变小）', rtlList.scrollLeft < 0, true);
rtlOut(rtlNext);
rtlPrev.querySelector('button').removeAttribute('disabled');
const rtlBefore = rtlList.scrollLeft;
rtlOver(rtlPrev);
await sleep(240);
expect('RTL 下悬停「上一个」滚回来（scrollLeft 变大）', rtlList.scrollLeft > rtlBefore, true);
rtlOut(rtlPrev);

const HTML_ARTICLE = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div data-testid="cellInnerDiv">
          <article data-testid="tweet">
            <div id="artShell" data-w="978" data-h="24000">
              <article data-testid="twitterArticleReadView" data-w="978" data-h="24000">
                <div id="artRich" data-testid="twitterArticleRichTextView" data-w="978" data-h="24000">
                  <div id="artBody" data-w="978" data-h="23930">整篇正文（真机 158 个块）
                    <div id="artFig" data-w="978" data-h="653">
                      <div data-testid="tweetPhoto" id="artPhoto" data-w="978" data-h="653"><img id="artImg" /></div>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </article>
        </div>
        <div data-testid="cellInnerDiv">
          <article data-testid="tweet">
            <div data-testid="tweetText">回复正文</div>
            <div id="replyRow" data-w="978" data-h="900">
              <div data-testid="tweetPhoto" data-w="978" data-h="900"></div>
            </div>
          </article>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wArt = createWindow(HTML_ARTICLE);
const artImg = wArt.document.getElementById('artImg');
Object.defineProperty(artImg, 'naturalWidth', { configurable: true, value: 900 });
Object.defineProperty(artImg, 'naturalHeight', { configurable: true, value: 1200 });
wArt.eval(script);
await sleep(220);
const artBody = wArt.document.getElementById('artBody');
const artFig = wArt.document.getElementById('artFig');
expect('长文正文容器（整篇正文）不被写入预算高度', artBody.style.height, '');
expect('长文正文容器不被当成媒体行宿主', artBody.dataset.teMediaCapped, undefined);
expect('长文正文容器不被写入宽度（不进 fit）', artBody.style.width, '');
expect('长文正文视图内的其它层也不被写高度', wArt.document.getElementById('artRich').style.height, '');
expect('长文正文视图本身不被写高度', wArt.document.querySelector('[data-testid="twitterArticleReadView"]').style.height, '');
expect('长文正文里的图片行不被钉尺寸', `${artFig.style.width}|${artFig.style.height}`, '|');
expect('长文正文里没有任何 fit 标记', wArt.document.querySelectorAll('[data-te-media-fit]').length, 0);
expect('普通推文的媒体行仍被钳制（反向对照）', wArt.document.getElementById('replyRow').dataset.teMediaCapped, '1');

const HTML_LONG_MEDIA = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div data-testid="cellInnerDiv">
          <article data-testid="tweet">
            <div data-testid="tweetText" data-w="946" data-h="432">长推文正文</div>
            <div id="mediaBlock" data-w="946" data-h="1054">
              <div id="photoRow" data-w="946" data-h="512">
                <div data-testid="tweetPhoto" id="longPhoto" data-w="946" data-h="512"><img id="longImg" /></div>
              </div>
              <div id="cardBlock" data-w="946" data-h="538">引用 宝玉 ·文章 腾讯学堂：AI 原生思维<img id="cardImg" /></div>
            </div>
          </article>
        </div>
        <div data-testid="cellInnerDiv">
          <article data-testid="tweet">
            <div data-testid="tweetText" data-w="946" data-h="200">另一条推文</div>
            <div id="mediaBlock2" data-w="946" data-h="1054">
              <div id="photoRow2" data-w="400" data-h="512">
                <div data-testid="tweetPhoto" id="narrowPhoto" data-w="400" data-h="512"><img id="narrowImg" /></div>
              </div>
              <div id="cardBlock2" data-w="946" data-h="538">引用卡片<img id="cardImg2" /></div>
            </div>
          </article>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wLong = createWindow(HTML_LONG_MEDIA);
for (const [id, w, h] of [['longImg', 513, 679], ['cardImg', 900, 360], ['narrowImg', 513, 679], ['cardImg2', 900, 360]]) {
  const img = wLong.document.getElementById(id);
  Object.defineProperty(img, 'naturalWidth', { configurable: true, value: w });
  Object.defineProperty(img, 'naturalHeight', { configurable: true, value: h });
}
wLong.eval(script);
await sleep(240);
const mediaBlock = wLong.document.getElementById('mediaBlock');
const cardBlock = wLong.document.getElementById('cardBlock');
const photoRow = wLong.document.getElementById('photoRow');
expect('媒体行自身仍按等比钉住（反向对照）', photoRow.style.height, `${budgetOf(wLong)}px`);
expect('并排着卡片的媒体块不被写高度', mediaBlock.style.height, '');
expect('并排着卡片的媒体块不被写宽度（不被压瘪）', mediaBlock.style.width, '');
expect('并排着卡片的媒体块不打钳制标记', mediaBlock.dataset.teMediaCapped, undefined);
expect('并排着卡片的媒体块不打等比标记', mediaBlock.dataset.teMediaFit, undefined);
expect('卡片自己不被钉尺寸', `${cardBlock.style.width}|${cardBlock.style.height}`, '|');
expect(
  '窄媒体行不把并排卡片的容器当宿主（无任何标记）',
  wLong.document.querySelectorAll('#mediaBlock2 [data-te-media-capped],#mediaBlock2 [data-te-media-fit]').length,
  0,
);

const HTML_LATE_CONTENT = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div id="lateContainer" style="max-width:600px"></div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wLate = createWindow(HTML_LATE_CONTENT);
wLate.eval(script);
await sleep(200);
expect(
  '容器先出现时（内部还没内容）不打标记',
  wLate.document.getElementById('lateContainer').dataset.teWidthUnlocked,
  undefined,
);
const lateCell = wLate.document.createElement('div');
lateCell.setAttribute('data-testid', 'cellInnerDiv');
lateCell.innerHTML = '<article data-testid="tweet">hi</article>';
wLate.document.getElementById('lateContainer').appendChild(lateCell);
await sleep(320);
expect(
  '内容到达后列容器被补上解锁标记（祖先链补扫）',
  wLate.document.getElementById('lateContainer').dataset.teWidthUnlocked,
  'max',
);

const HTML_VIDEO = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div id="vidWrap" data-w="896" data-h="540" style="padding-bottom: 55.3279%">
          <div id="vidHost" data-w="896" data-h="540">
            <div id="vidPhoto" data-testid="tweetPhoto" data-w="896" data-h="540" style="margin: 0px">
              <img id="vidIcon" />
              <div data-testid="videoPlayer" id="vidPlayer"><video id="vidEl"></video></div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wVideo = createWindow(HTML_VIDEO);
const vidIcon = wVideo.document.getElementById('vidIcon');
Object.defineProperty(vidIcon, 'naturalWidth', { configurable: true, value: 240 });
Object.defineProperty(vidIcon, 'naturalHeight', { configurable: true, value: 240 });
const vidEl = wVideo.document.getElementById('vidEl');
Object.defineProperty(vidEl, 'videoWidth', { configurable: true, value: 1200 });
Object.defineProperty(vidEl, 'videoHeight', { configurable: true, value: 1000 });
wVideo.eval(script);
await sleep(240);
const vidPhoto = wVideo.document.getElementById('vidPhoto');
const vidHost = wVideo.document.getElementById('vidHost');
expect('GIF 帖：行高正好等于预算时依然进入等比', vidPhoto.dataset.teMediaFit, '1');
expect('等比按视频固有比例算宽度', vidPhoto.style.width, `${Math.round((budgetOf(wVideo) * 1200) / 1000)}px`);
expect('等比高度取预算', vidPhoto.style.height, `${budgetOf(wVideo)}px`);
expect('宿主与媒体同宽', vidHost.style.width, `${Math.round((budgetOf(wVideo) * 1200) / 1000)}px`);
expect('媒体链整条收窄（含外层比例盒）', wVideo.document.getElementById('vidWrap').style.width, `${Math.round((budgetOf(wVideo) * 1200) / 1000)}px`);
expect(
  '盒内嵌套的播放器被一起钉成同一尺寸',
  `${wVideo.document.getElementById('vidPlayer').style.width}×${wVideo.document.getElementById('vidPlayer').style.height}`,
  `${Math.round((budgetOf(wVideo) * 1200) / 1000)}px×${budgetOf(wVideo)}px`,
);

toggleSetting(wVideo, 'media-fit');
await sleep(60);
expect(
  '关闭等比后嵌套播放器的内联尺寸还原',
  wVideo.document.getElementById('vidPlayer').getAttribute('style'),
  null,
);

const HTML_WIDE_MEDIA = HTML_VIDEO.replace('data-w="896" data-h="540"', 'data-w="896" data-h="300"')
  .replace('<div data-testid="videoPlayer"><video id="vidEl"></video></div>', '');
const wWideMedia = createWindow(HTML_WIDE_MEDIA);
const wideIcon = wWideMedia.document.getElementById('vidIcon');
Object.defineProperty(wideIcon, 'naturalWidth', { configurable: true, value: 1200 });
Object.defineProperty(wideIcon, 'naturalHeight', { configurable: true, value: 600 });
wWideMedia.eval(script);
await sleep(240);
expect(
  '宽图（896/2 = 448 ≤ 预算）不参与等比，交回 X 满宽',
  wWideMedia.document.getElementById('vidPhoto').style.width,
  '',
);

const HTML_POSTER_MISMATCH = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div data-testid="cellInnerDiv" data-w="978" data-h="1000">
          <div id="pmOuter" data-w="944" data-h="944">
            <div id="pmPhoto" data-testid="tweetPhoto" data-w="944" data-h="944">
              <div id="pmBox" data-w="944" data-h="944">
                <div id="pmClip" data-w="944" data-h="944" style="overflow: hidden">
                  <div id="pmRatio" data-w="944" data-h="944" style="padding-bottom: 100%"></div>
                  <div id="pmAbs" data-w="944" data-h="944" style="position: absolute; top: 0px; left: 0px; right: 0px; bottom: 0px">
                    <div data-testid="placementTracking" id="pmTrack" data-w="944" data-h="944" style="position: absolute; top: 0px; left: 0px; right: 0px; bottom: 0px">
                      <div data-testid="videoPlayer" id="pmPlayer" data-w="944" data-h="944"><video id="pmVideo"></video></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const wPoster = createWindow(HTML_POSTER_MISMATCH);
const pmVideo = wPoster.document.getElementById('pmVideo');
Object.defineProperty(pmVideo, 'videoWidth', { configurable: true, value: 1080 });
Object.defineProperty(pmVideo, 'videoHeight', { configurable: true, value: 1920 });
wPoster.eval(script);
await sleep(240);
const pmBudget = budgetOf(wPoster);
const pmWidth = `${Math.round((pmBudget * 1080) / 1920)}px`;
const pmEl = (id) => wPoster.document.getElementById(id);
expect(
  '封面比例 ≠ 视频比例：媒体盒按视频固有比例钉住',
  `${pmEl('pmPhoto').style.width}×${pmEl('pmPhoto').style.height}`,
  `${pmWidth}×${pmBudget}px`,
);
for (const id of ['pmBox', 'pmClip', 'pmAbs', 'pmTrack']) {
  expect(
    `封面比例 ≠ 视频比例：「${id}」被一起钉到预算高（不再裁播放器）`,
    pmEl(id).style.height,
    `${pmBudget}px`,
  );
}
expect(
  '封面比例 ≠ 视频比例：盒内播放器被钉成同一尺寸',
  `${pmEl('pmPlayer').style.width}×${pmEl('pmPlayer').style.height}`,
  `${pmWidth}×${pmBudget}px`,
);
expect(
  '封面比例 ≠ 视频比例：媒体盒之上的包裹层仍按宽度收（同一条链）',
  pmEl('pmOuter').style.width,
  pmWidth,
);
toggleSetting(wPoster, 'media-fit');
await sleep(60);
expect('关闭等比后裁剪层保留 X 自己的 overflow', pmEl('pmClip').style.overflow, 'hidden');
expect(
  '关闭等比后 X 的兄弟比例盒原样保留（我们从不碰它）',
  pmEl('pmRatio').getAttribute('style'),
  'padding-bottom: 100%',
);
expect('关闭等比后等比标记从媒体盒内清掉', pmEl('pmPhoto').dataset.teMediaFit, undefined);

const wGrow = createWindow(HTML_FIT);
const growImg = wGrow.document.getElementById('fitImg');
Object.defineProperty(growImg, 'naturalWidth', { configurable: true, value: 900 });
Object.defineProperty(growImg, 'naturalHeight', { configurable: true, value: 895 });
wGrow.eval(script);
await sleep(240);
expect('初始为单图：进入等比', wGrow.document.getElementById('fitPhoto').dataset.teMediaFit, '1');
const growPhoto = wGrow.document.createElement('div');
growPhoto.setAttribute('data-testid', 'tweetPhoto');
growPhoto.id = 'growPhoto';
growPhoto.style.cssText = 'width:100%;height:100%';
growPhoto.innerHTML = '<img id="growImg2" />';
wGrow.document.getElementById('fitHost').appendChild(growPhoto);
await sleep(500);
expect('轮播成型后不再按单图等比（等比重排交给 X）', wGrow.document.getElementById('fitPhoto').dataset.teMediaFit, undefined);
expect('轮播成型后行仍被钳制', wGrow.document.getElementById('fitHost').dataset.teMediaCapped, '1');
expect(
  '整行不再残留任何 fit 尺寸',
  wGrow.document.querySelectorAll('[data-te-media-fit]').length,
  0,
);
expect('新加入的那张图不被当成等比目标', growPhoto.dataset.teMediaFit, undefined);

const wSpa = createWindow();
wSpa.eval(script);
await sleep(200);
expect('SPA 前：列容器已解锁', wSpa.document.getElementById('timeline').dataset.teWidthUnlocked, 'max');
const spaOldPrimary = wSpa.document.querySelector('[data-testid="primaryColumn"]');
const spaNewPrimary = wSpa.document.createElement('div');
spaNewPrimary.setAttribute('data-testid', 'primaryColumn');
spaNewPrimary.setAttribute('data-w', '980');
spaNewPrimary.innerHTML =
  '<div style="width:100%"><div id="timeline2" style="max-width:600px"><div data-testid="cellInnerDiv">hi</div></div></div>';
spaOldPrimary.replaceWith(spaNewPrimary);
wSpa.history.pushState({}, '', '/indiezhou');
await sleep(400);
expect('SPA 后：新主列里的列容器仍被解锁（判据区间没被自己的宽度带偏）', wSpa.document.getElementById('timeline2').dataset.teWidthUnlocked, 'max');

const HTML_SHRINK = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div id="shrinkRow" data-w="978" data-h="891">
          <div id="shrinkCard" data-w="219" data-h="510" style="width: 218.875px; height: 510px; max-width: 180px;">
            <div id="shrinkInner" data-w="219" data-h="510">
              <div id="shrinkPhoto" data-testid="tweetPhoto" data-w="219" data-h="510" style="margin: 0px"><img id="shrinkImg" /></div>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;
const wShrink = createWindow(HTML_SHRINK);
const shrinkImg = wShrink.document.getElementById('shrinkImg');
Object.defineProperty(shrinkImg, 'naturalWidth', { configurable: true, value: 292 });
Object.defineProperty(shrinkImg, 'naturalHeight', { configurable: true, value: 680 });
wShrink.eval(script);
await sleep(220);
const shrinkRow = wShrink.document.getElementById('shrinkRow');
const shrinkCard = wShrink.document.getElementById('shrinkCard');
const shrinkInner = wShrink.document.getElementById('shrinkInner');
const shrinkPhoto = wShrink.document.getElementById('shrinkPhoto');
const shrinkWidth = Math.round((budgetOf(wShrink) * 292) / 680);
expect('窄媒体（竖长图）的宿主被抬到整行并钳制', shrinkRow.dataset.teMediaCapped, '1');
expect(
  '等比尺寸按整行宽 × 固有比例判定（不被 219 宽的包裹层带偏）',
  `${shrinkPhoto.style.width}×${shrinkPhoto.style.height}`,
  `${shrinkWidth}px×${budgetOf(wShrink)}px`,
);
expect(
  '媒体到宿主之间每一层包裹都钉到同一尺寸（容器与图片闭合，无溢出）',
  [shrinkPhoto, shrinkInner, shrinkCard].map((el) => `${el.style.width}×${el.style.height}`).join(','),
  Array(3).fill(`${shrinkWidth}px×${budgetOf(wShrink)}px`).join(','),
);
expect(
  '中间包裹层也带 fit 标记（解锁器与解锁路径都覆盖到它们）',
  `${shrinkCard.dataset.teMediaFit}/${shrinkInner.dataset.teMediaFit}`,
  '1/1',
);
expect('解除了 X 内联 max-width 的宽度上限（否则宽度被卡住、图片溢出）', shrinkCard.style.maxWidth, 'none');
expect('媒体盒上的 max-width 上限也解除', shrinkPhoto.style.maxWidth, 'none');
expect('解除了 X 内联 max-height 的高度上限', shrinkCard.style.maxHeight, 'none');
toggleSetting(wShrink, 'media-fit');
await sleep(80);
expect('关闭等比后 X 的内联比例盒宽度逐字还原', shrinkCard.style.width, '218.875px');
expect('关闭等比后 X 的内联比例盒高度逐字还原', shrinkCard.style.height, '510px');
expect('关闭等比后 X 的内联 max-width 逐字还原', shrinkCard.style.maxWidth, '180px');
expect(
  '关闭等比后媒体保留自己的其它内联样式（整条 style 快照回写）',
  shrinkPhoto.style.margin,
  '0px',
);
expect(
  '关闭等比后中间包裹层不再带 fit 标记',
  `${shrinkCard.dataset.teMediaFit}/${shrinkInner.dataset.teMediaFit}`,
  'undefined/undefined',
);

const HTML_SHAPE = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home" aria-label="X">logo</a></nav>
  <div id="shapeRow" data-w="978" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div style="width:100%">
        <div data-testid="cellInnerDiv" id="shapeCell">
          <article data-testid="tweet" id="shapeTweet">
            <div data-testid="socialContext">某某转推</div>
            <div id="shapeCols" style="display:flex">
              <div data-testid="Tweet-User-Avatar" id="shapeAvatar"><img id="shapeAvatarImg" /></div>
              <div id="shapeBody">
                <div data-testid="User-Name">作者 <span>@alice</span> <time datetime="2026-09-15T00:00:00Z">9月15日</time></div>
                <div data-testid="tweetText">正文文本</div>
                <div id="shapeMedia" data-w="976" data-h="549">
                  <div id="shapeRatio" data-w="976" data-h="549" style="padding-bottom: 56.25%">
                    <div data-testid="tweetPhoto" id="shapePhoto" data-w="600" data-h="549"><img id="shapeImg" /></div>
                  </div>
                </div>
                <div role="group" id="shapeActions"><div data-testid="reply"></div><div data-testid="like"></div></div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn"></div>
  </div>
</body></html>`;

const structureSignature = (root) => {
  const parts = [];
  for (const el of root.querySelectorAll('*')) {
    const chain = [];
    for (let n = el.parentElement; n && n !== root.parentElement; n = n.parentElement) {
      chain.push(n.id || n.tagName);
    }
    parts.push(`${el.id || el.tagName}:${el.className}:${chain.join('<')}`);
  }
  return parts.join('|');
};

const wShape = createWindow(HTML_SHAPE);
const shapeTweet = wShape.document.getElementById('shapeTweet');
const shapeImg = wShape.document.getElementById('shapeImg');
Object.defineProperty(shapeImg, 'naturalWidth', { configurable: true, value: 1200 });
Object.defineProperty(shapeImg, 'naturalHeight', { configurable: true, value: 675 });
const shapeBefore = structureSignature(shapeTweet);
const shapeChildCount = shapeTweet.querySelectorAll('*').length;

wShape.eval(script);
await sleep(220);

const sameStructure = structureSignature(shapeTweet) === shapeBefore;
expect('排版契约：脚本没有改动推文里的节点拓扑（祖先链逐字相同）', sameStructure, true);
expect('排版契约：推文内元素数量不变（没有插入自建卡片壳）', shapeTweet.querySelectorAll('*').length, shapeChildCount);
expect(
  '排版契约的反向对照：媒体链已被钳制（说明脚本确实跑到了这一条）',
  wShape.document.getElementById('shapeRatio').dataset.teMediaCapped ? '1' : '未命中',
  '1',
);
expect(
  '排版契约的反向对照：主题已检测（皮肤层确实跑到了）',
  ['light', 'dim', 'dark'].includes(String(wShape.document.documentElement.dataset.teTheme)),
  true,
);

const inject = async (window, wait = 140) => {
  window.eval(script);
  await sleep(wait);
  return window.__twitterEnhancer;
};

const wPage = createWindow(HTML, 'https://x.com/home');
const pageEvents = [];
wPage.document.addEventListener('te:page', (event) => pageEvents.push(event.detail));
const pageApi = await inject(wPage);

expect('启动时页面类型写在 html[data-te-page]', wPage.document.documentElement.dataset.tePage, 'home');
expect('启动即派发过一次 te:page', pageEvents.length >= 1, true);
expect('分类：首页', pageApi.classifyPath('/home'), 'home');
expect('分类：个人主页', pageApi.classifyPath('/jack'), 'profile');
expect('分类：个人主页标签页', pageApi.classifyPath('/jack/media'), 'profile');
expect('分类：详情页（带 /photo/1 后缀）', pageApi.classifyPath('/jack/status/123/photo/1'), 'status');
expect('分类：搜索页', pageApi.classifyPath('/search'), 'search');
expect('分类：话题页也归搜索', pageApi.classifyPath('/hashtag/abc'), 'search');
expect('分类：通知页', pageApi.classifyPath('/notifications'), 'notifications');
expect('分类：X Chat 子路由', pageApi.classifyPath('/i/chat/123'), 'messages');
expect('分类：私信根路径（会 302 到 /i/chat）', pageApi.classifyPath('/messages'), 'messages');
expect('分类：Grok 单栏页', pageApi.classifyPath('/i/grok'), 'grok');
expect('分类：设置页', pageApi.classifyPath('/settings/display'), 'settings');
expect('分类：保留路径不会被当成个人主页', pageApi.classifyPath('/i/history'), 'other');
expect('时间线类页面：首页', pageApi.isTimelinePage('home'), true);
expect('时间线类页面：详情页', pageApi.isTimelinePage('status'), true);
expect('时间线类页面：X Chat 不是', pageApi.isTimelinePage('messages'), false);
expect('时间线类页面：Grok 不是', pageApi.isTimelinePage('grok'), false);

wPage.history.pushState({}, '', '/jack');
await sleep(30);
expect('导航后页面类型更新为 profile', wPage.document.documentElement.dataset.tePage, 'profile');
expect('页面类型变化派发 te:page（带新类型）', pageEvents.at(-1)?.kind, 'profile');
expect('te:page 带上前一个类型', pageEvents.at(-1)?.previous, 'home');
wPage.history.pushState({}, '', '/jack/status/456');
await sleep(30);
expect('导航到详情页后类型更新为 status', wPage.document.documentElement.dataset.tePage, 'status');
expect('停留在同一类型时不重复派发（导航前后同页）', (() => {
  const before = pageEvents.length;
  wPage.history.pushState({}, '', '/jack/status/456?s=1');
  return pageEvents.length === before;
})(), true);

let probeCount = 0;
const pendingWait = pageApi.waitFor(
  () => {
    probeCount += 1;
    return null;
  },
  { name: 'verify-stopIf', stopIf: () => wPage.location.pathname !== '/jack/status/456' },
);
wPage.history.pushState({}, '', '/i/grok');
expect('stopIf 命中时放弃等待（resolve null）', await pendingWait, null);
const probesAtAbort = probeCount;
expect('放弃前确实探测过', probesAtAbort >= 1, true);
await sleep(150);
expect('放弃后不再继续轮询（探测次数停在放弃那一刻）', probeCount, probesAtAbort);

const lateTarget = wPage.document.createElement('div');
lateTarget.id = 'verify-late-target';
const foundLate = pageApi.waitForElement('#verify-late-target', { name: 'verify-late' });
wPage.document.body.appendChild(lateTarget);
expect('waitForElement 在元素出现后返回它', (await foundLate)?.id, 'verify-late-target');

const neverFound = pageApi.waitForElement('#verify-never-target', { name: 'verify-timeout', timeout: 40 });
expect('超时后放弃（resolve null）', await neverFound, null);

const HTML_TIMELINE = `<!doctype html><html><head></head><body>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" data-w="980" style="width:980px">
      <section>
        <h1>主页</h1>
        <div aria-label="时间线"><div id="timeline-placeholder"></div></div>
      </section>
    </div>
    <div data-testid="sidebarColumn" style="margin-right:70px"></div>
  </div>
</body></html>`;

const wTl = createWindow(HTML_TIMELINE, 'https://x.com/home');
const timelineEvents = [];
wTl.document.addEventListener('te:timeline', (event) => timelineEvents.push(event.detail));
const tlApi = await inject(wTl);
const tlState = () => wTl.document.documentElement.dataset.teTimelineState;

expect('占位层期间状态为 placeholder', tlState(), 'placeholder');
expect('占位层不被当成时间线（不派发 te:timeline）', timelineEvents.length, 0);
expect('占位层期间 getTimelineRoot() 为空', tlApi.getTimelineRoot(), null);

const realTimeline = wTl.document.createElement('div');
realTimeline.id = 'timeline-real';
realTimeline.setAttribute('style', 'max-width:600px');
realTimeline.innerHTML = '<div data-testid="cellInnerDiv"><article data-testid="tweet">hi</article></div>';
wTl.document.getElementById('timeline-placeholder').replaceWith(realTimeline);
await sleep(240);
expect('真实层替换占位层后状态为 ready', tlState(), 'ready');
expect('真实层替换占位层后派发一次 te:timeline', timelineEvents.length, 1);
expect('首次派发的 reason 为 appeared', timelineEvents[0]?.reason, 'appeared');
expect('派发的 root 是真实滚动层', timelineEvents[0]?.root?.id, 'timeline-real');
expect('getTimelineRoot() 同步到真实层', tlApi.getTimelineRoot()?.id, 'timeline-real');

const tabTimeline = wTl.document.createElement('div');
tabTimeline.id = 'timeline-tab2';
tabTimeline.setAttribute('style', 'max-width:600px');
tabTimeline.innerHTML = '<div data-testid="cellInnerDiv"><article data-testid="tweet">tab2</article></div>';
realTimeline.replaceWith(tabTimeline);
await sleep(240);
expect('标签页切换（整层替换）再派发一次', timelineEvents.length, 2);
expect('整层替换的 reason 为 replaced', timelineEvents[1]?.reason, 'replaced');
expect('替换后的 root 是新滚动层', tlApi.getTimelineRoot()?.id, 'timeline-tab2');

const HTML_TIMELINE_LEGACY = `<!doctype html><html><head></head><body>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" data-w="980" style="width:980px">
      <div aria-label="时间线">
        <div id="legacy-scroller" style="max-width:600px">
          <div data-testid="cellInnerDiv"><article data-testid="tweet">legacy</article></div>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn" style="margin-right:70px"></div>
  </div>
</body></html>`;
const wTlLegacy = createWindow(HTML_TIMELINE_LEGACY, 'https://x.com/home');
const legacyApi = await inject(wTlLegacy);
expect('旧结构（无 section/h1 包装）也能解析到滚动层', legacyApi.getTimelineRoot()?.id, 'legacy-scroller');
expect('旧结构下状态为 ready', wTlLegacy.document.documentElement.dataset.teTimelineState, 'ready');

const wTlLeave = createWindow(HTML_TIMELINE, 'https://x.com/home');
const leaveEvents = [];
wTlLeave.document.addEventListener('te:timeline', (event) => leaveEvents.push(event.detail));
await inject(wTlLeave);
expect('切走前处于占位层等待', wTlLeave.document.documentElement.dataset.teTimelineState, 'placeholder');
wTlLeave.history.pushState({}, '', '/i/chat');
await sleep(60);
wTlLeave.document.getElementById('row').remove();
await sleep(240);
expect('离开时间线页（主列消失）后状态归零为 none', wTlLeave.document.documentElement.dataset.teTimelineState, 'none');
expect('占位层期间切走：全程没有派发过时间线事件', leaveEvents.length, 0);

const fabSheet = w1.document.querySelector('style[data-te-style="settings-fab"]');
const fabCss = fabSheet?.textContent ?? '';
expect('设置按钮几何由运行时样式表提供', fabSheet !== null, true);
expect('样式表宽度来自 CONFIG.settings.fab.size', fabCss.includes('width:55px'), true);
expect('样式表高度来自 CONFIG.settings.fab.size', fabCss.includes('height:55px'), true);
expect('样式表圆角来自 CONFIG.settings.fab.radius', fabCss.includes('border-radius:16px'), true);
expect('样式表图标大小来自 CONFIG.settings.fab.iconSize', fabCss.includes('--te-set-fab-icon:32px'), true);
expect(
  '样式表兜底位置来自 CONFIG.settings（right / fallbackBottom）',
  fabCss.includes('right:20px') && fabCss.includes('bottom:146px'),
  true,
);
const staticSheet = [...w1.document.querySelectorAll('head style')].find(
  (el) => el.getAttribute('data-te-style') == null && el.textContent.includes('.te-settings-fab'),
);
const fabRule = staticSheet?.sheet
  ? [...staticSheet.sheet.cssRules].find((rule) => rule.selectorText === '.te-settings-fab')
  : null;
expect('静态 CSS 里不再重复写按钮几何（width 交给样式表）', fabRule?.style.width ?? '', '');
expect('静态 CSS 保留不随配置变化的观感（position: fixed）', fabRule?.style.position ?? '', 'fixed');

const cssText = [...w1.document.querySelectorAll('head style')]
  .map((el) => el.textContent ?? '')
  .join('\n');
const cssBlocks = cssText
  .split('}')
  .map((chunk) => {
    const at = chunk.lastIndexOf('{');
    return at === -1 ? null : { selector: chunk.slice(0, at), body: chunk.slice(at + 1) };
  })
  .filter(Boolean);
expect('样式表文本已按 选择器{声明} 拆块（防断言空转）', cssBlocks.length > 30, true);
expect(
  '内容列排版真的带声明（不只是写了个门控属性）',
  cssBlocks.some((block) => /data-te-column/.test(block.selector) && /max-width/.test(block.body)),
  true,
);
expect(
  '共享令牌层还在（间距梯与版心写在 :root 里）',
  cssBlocks.some((block) => block.selector.includes(':root') && /--te-spine:\s*764px/.test(block.body)),
  true,
);
const dividerRules = cssBlocks.filter(
  (block) => /cellInnerDiv/.test(block.selector) && /border-bottom(?!-color)/.test(block.body),
);
expect(
  '没有整格自绘的分隔线规则（X 的线在 cellInnerDiv 的子元素上，两条相邻 = 2px 双线）',
  dividerRules.length,
  0,
);
const linkCardRules = cssBlocks.filter(
  (block) => /role=link/.test(block.selector) && !block.selector.includes('focus-visible'),
);
expect('不再有引用卡片规则（它同时会命中名字行的 1em 认证徽章）', linkCardRules.length, 0);
expect(
  '不再有 share / views 死选择器（现版本这两个 testid 不存在）',
  /\[data-testid=(?:share|views)\]/.test(cssText),
  false,
);
expect('推文留白已移除（样式里不再有 data-te-density）', cssText.includes('data-te-density'), false);
expect('推文新样式已移除（样式里不再有 data-te-ui）', cssText.includes('data-te-ui'), false);
expect('短帖大字号已移除（样式里不再有 data-te-caption）', cssText.includes('data-te-caption'), false);
expect('导航条搜索框已移除（样式里不再有 .te-search）', cssText.includes('.te-search'), false);
expect('轮播角标仍挂在 data-te-carousel-index 下', cssText.includes('data-te-carousel-index'), true);
const regionRuleBlocks = cssBlocks.filter(
  (block) =>
    /primaryColumn/.test(block.selector) &&
    /:has\(\s*>\s*section\[role=['"]?region['"]?\]\s*\)/.test(block.selector),
);
expect(
  '时间线滚动层外框由静态 CSS 放宽（不再依赖解锁器打标记的时序）',
  regionRuleBlocks.some(
    (block) =>
      /width:\s*100%\s*!important/.test(block.body) &&
      /max-width:\s*100%\s*!important/.test(block.body) &&
      /min-width:\s*0\s*!important/.test(block.body),
  ),
  true,
);
expect(
  '该静态规则全部挂在宽列门控下（关掉开关 / 非时间线页面不受影响）',
  regionRuleBlocks.length > 0 && regionRuleBlocks.every((block) => /data-te-timeline/.test(block.selector)),
  true,
);

const HTML_REGION = `<!doctype html><html><head></head><body>
  <nav aria-label="Primary"><a href="/home">主页</a></nav>
  <div id="row" style="display:flex">
    <div data-testid="primaryColumn" style="width:800px">
      <div id="wrapHome" style="width:100%">
        <div id="capHome" style="width:600px;max-width:600px">
          <section role="region" aria-labelledby="accessible-list-0">
            <div><div data-testid="cellInnerDiv">tweet</div></div>
          </section>
        </div>
      </div>
      <div id="wrapProfile" style="width:100%">
        <div><div>
          <div id="capProfile" style="width:600px;max-width:600px">
            <section role="region" aria-labelledby="accessible-list-1">
              <div><div data-testid="cellInnerDiv">tweet</div></div>
            </section>
          </div>
        </div></div>
      </div>
    </div>
    <div data-testid="sidebarColumn">
      <div id="capOutside" style="width:600px;max-width:600px">
        <section role="region" aria-labelledby="accessible-list-9"><div>侧栏内容</div></section>
      </div>
    </div>
  </div>
</body></html>`;
const wRegion = createWindow(HTML_REGION);
wRegion.eval(script);
await sleep(220);
const REGION_RULE_SEL = regionRuleBlocks[0]
  ? regionRuleBlocks[0].selector.trim().replace(/^html\[[^\]]*\]\s*/, '')
  : '';
expect(
  '从构建产物里读到了该静态规则的选择器（防夹具与规则脱节）',
  /primaryColumn/.test(REGION_RULE_SEL) &&
    /:has\(\s*>\s*section\[role=['"]?region['"]?\]\s*\)/.test(REGION_RULE_SEL),
  true,
);
const regionSelHits = REGION_RULE_SEL
  ? [...wRegion.document.querySelectorAll(REGION_RULE_SEL)]
  : [];
expect(
  '产物里的选择器命中两种页面形态的时间线外框（/home 深度 2 与个人主页深度 4 都中）',
  regionSelHits.map((el) => el.id).sort().join(','),
  'capHome,capProfile',
);
expect(
  '主列之外的同名结构不被波及（规则作用域是主列）',
  regionSelHits.includes(wRegion.document.getElementById('capOutside')),
  false,
);
expect(
  '夹具确实复现了「X 写死 600px」的那两层',
  ['capHome', 'capProfile']
    .map((id) => wRegion.document.getElementById(id).style.maxWidth)
    .join(','),
  '600px,600px',
);
expect(
  '悬停滚动过的轮播永久关掉吸附（!important，挂在开关门控下）',
  cssBlocks.some(
    (block) =>
      /data-te-carousel-free/.test(block.selector) &&
      /scroll-snap-type:\s*none\s*!important/.test(block.body),
  ),
  true,
);
expect(
  '驱动期间才压掉平滑滚动（瞬时标记，松手即失效）',
  cssBlocks.some(
    (block) =>
      /data-te-carousel-scrolling/.test(block.selector) &&
      /scroll-behavior:\s*auto\s*!important/.test(block.body),
  ),
  true,
);

const wTheme = createWindow();
wTheme.eval(script);
await sleep(140);
const themeRoot = wTheme.document.documentElement;
wTheme.document.body.style.backgroundColor = 'rgb(0, 0, 0)';
await sleep(140);
expect('body 变纯黑后重新检测为 dark', themeRoot.dataset.teTheme, 'dark');
wTheme.document.body.style.backgroundColor = 'rgb(255, 255, 255)';
await sleep(140);
expect('body 变纯白后重新检测为 light', themeRoot.dataset.teTheme, 'light');

const ICON_PREFIX = 'data:image/svg+xml;base64,';
const iconLine = script.split('\n').find((line) => /^\/\/\s*@icon\s/.test(line));
expect('产物头部声明了 @icon', Boolean(iconLine), true);
expect('@icon 是内联 data URI（不指向 URL → 安装 / 检查更新时不取图）', iconLine?.includes(ICON_PREFIX), true);

const iconSvg = Buffer.from(iconLine.slice(iconLine.indexOf(ICON_PREFIX) + ICON_PREFIX.length).trim(), 'base64').toString('utf8');
expect('@icon 解码后确实是一份 SVG', iconSvg.startsWith('<svg') && iconSvg.endsWith('</svg>'), true);
expect('@icon 解码后带 24 网格的 viewBox', iconSvg.includes('viewBox="0 0 24 24"'), true);
expect('头部只带图形，不带源文件里的说明注释', iconSvg.includes('<!--'), false);
const rectsOf = (svg) =>
  (svg.match(/<rect[^>]*\/>/g) ?? []).map((tag) => tag.replace(/\s+/g, ' ').trim()).join(' | ');
const iconSource = readFileSync(new URL('../assets/icon.svg', import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
expect('图标带图形元素（防「两边都空」的断言空转）', /<(?:rect|path|circle|ellipse|polygon|line)\b/.test(iconSvg), true);
expect('产物里的图标与 assets/icon.svg 同源', rectsOf(iconSvg), rectsOf(iconSource));

report();

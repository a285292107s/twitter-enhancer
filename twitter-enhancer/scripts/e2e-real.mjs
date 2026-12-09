#!/usr/bin/env node
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const enhancerRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(__dirname, '../..');
const distFile = path.join(enhancerRoot, 'dist', 'twitter-enhancer.user.js');
const shimFile = path.join(__dirname, 'e2e', 'gm-shim.js');
const authFile = path.join(repoRoot, 'auth.json');
const profileDir = path.join(repoRoot, 'browser-profiles', 'x-te-e2e');

const VIEWPORT = { width: 1440, height: 900 };

function resolvePlaywright() {
  const appData = process.env.APPDATA || '';
  const candidates = [
    path.join(appData, 'npm', 'node_modules', '@playwright', 'cli', 'node_modules', 'playwright'),
  ];
  for (const dir of candidates) {
    if (existsSync(path.join(dir, 'package.json'))) return dir;
  }
  throw new Error(
    '找不到全局 playwright 模块（@playwright/cli 内置）。' +
      '本仓库验证环境把它装在 npm 全局前缀下；若迁移到其他机器请调整 resolvePlaywright()。',
  );
}
const playwrightDir = resolvePlaywright();
const requireGlobal = createRequire(path.join(playwrightDir, 'package.json'));
const { chromium } = requireGlobal(playwrightDir);

function resolveExecutable() {
  if (process.env.TE_E2E_EXECUTABLE) return process.env.TE_E2E_EXECUTABLE;
  const cacheRoot = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  if (!existsSync(cacheRoot)) return null;
  const shells = readdirSync(cacheRoot)
    .filter((n) => /^chromium_headless_shell-\d+$/.test(n))
    .map((n) => Number.parseInt(n.split('-').pop(), 10))
    .sort((a, b) => b - a);
  for (const rev of shells) {
    const exe = path.join(
      cacheRoot,
      `chromium_headless_shell-${rev}`,
      'chrome-headless-shell-win64',
      'chrome-headless-shell.exe',
    );
    if (existsSync(exe)) return exe;
  }
  return null;
}
const executablePath = resolveExecutable();

const results = [];
const expect = (name, actual, wanted) => {
  results.push({ name, actual, wanted, ok: Object.is(actual, wanted) });
};

function authCookies() {
  if (!existsSync(authFile)) return [];
  try {
    const state = JSON.parse(readFileSync(authFile, 'utf8'));
    const list = Array.isArray(state?.cookies) ? state.cookies : [];
    return list.filter((c) => {
      const d = String(c?.domain ?? '');
      return d.endsWith('x.com') || d.endsWith('twitter.com');
    });
  } catch (error) {
    console.warn('[e2e] auth.json 解析失败，跳过 cookie 导入：', error.message);
    return [];
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  if (!existsSync(distFile)) throw new Error(`未找到 ${distFile}，请先运行 npm run verify（构建 dist）`);
  if (!existsSync(shimFile)) throw new Error(`未找到 GM shim ${shimFile}`);

  const context = await chromium.launchPersistentContext(profileDir, {
    headless: true,
    viewport: VIEWPORT,
    locale: 'zh-CN',
    ...(executablePath ? { executablePath } : {}),
  });
  if (executablePath) console.log(`[info] 使用缓存内核：${executablePath}`);
  try {
    const cookies = authCookies();
    if (cookies.length > 0) await context.addCookies(cookies);
    else console.warn('[e2e] 未导入任何 x.com cookie（auth.json 缺失或为空）——断言可能因未登录失败');

    const page = context.pages()[0] ?? (await context.newPage());
    page.setDefaultTimeout(20000);
    page.on('console', (msg) => {
      if (msg.type() === 'error' && msg.text().includes('twitter-enhancer')) {
        console.log(`[page.error] ${msg.text().slice(0, 600)}`);
      }
    });
    page.on('pageerror', (err) => console.log(`[pageerror] ${String(err?.message ?? err).slice(0, 600)}`));

    const shimSource = readFileSync(shimFile, 'utf8');
    const bundle = readFileSync(distFile, 'utf8');
    const clearSettings = `;(function () {
  try {
    var keys = [];
    for (var i = 0; i < localStorage.length; i += 1) {
      var k = localStorage.key(i);
      if (k && k.indexOf('twitter-enhancer:') === 0) keys.push(k);
    }
    for (var j = 0; j < keys.length; j += 1) localStorage.removeItem(keys[j]);
  } catch (e) {}
})();`;
    const initScript = `${shimSource}
${clearSettings}
;(function () {
  'use strict';
  (function () {
    var frames = [];
    var lastKey = null;
    window.__teContentFrames = frames;
    window.__teResetContentFrames = function () { frames.length = 0; lastKey = null; };
    function snap() {
      try {
        var primary = document.querySelector('[data-testid="primaryColumn"]');
        if (primary) {
          var cell = primary.querySelector('[data-testid="cellInnerDiv"]');
          var rect = cell ? cell.getBoundingClientRect() : null;
          var w = rect ? Math.round(rect.width) : -1;
          var key = location.pathname + '|' + w;
          if (key !== lastKey) {
            lastKey = key;
            frames.push({ path: location.pathname, w: w });
          }
        }
      } catch (e) {}
      requestAnimationFrame(snap);
    }
    requestAnimationFrame(snap);
  })();
  function boot() {
    try {
      (function () {
${bundle}
      })();
    } catch (error) {
      console.error('[twitter-enhancer] e2e bundle 执行失败', error);
    }
  }
  if (document.documentElement) {
    boot();
  } else {
    var mo = new MutationObserver(function () {
      if (document.documentElement) {
        mo.disconnect();
        boot();
      }
    });
    mo.observe(document, { childList: true });
  }
})();
`;
    await context.addInitScript({ content: initScript });

    await page.goto('https://x.com/home', { waitUntil: 'domcontentloaded', timeout: 60000 });

    await page.waitForFunction(
      () =>
        !!document.querySelector('[data-testid="primaryColumn"]') &&
        document.documentElement.dataset.teTimeline === 'wide',
      { timeout: 40000 },
    );
    await sleep(800);

    const activation = await page.evaluate(() => {
      const root = document.documentElement;
      const primary = document.querySelector('[data-testid="primaryColumn"]');
      const row = primary?.parentElement;
      const sidebar = document.querySelector('[data-testid="sidebarColumn"]');
      const cs = (el, prop) => (el ? getComputedStyle(el)[prop] : '');
      const logo = document.querySelector('a[aria-label="X"]');
      let rail = logo ? logo.parentElement : null;
      while (rail && rail !== document.body && getComputedStyle(rail).position !== 'fixed') {
        rail = rail.parentElement;
      }
      const railBox = rail ? rail.getBoundingClientRect() : null;
      const contentBox = row
        ? Math.round(row.clientWidth - (Number.parseFloat(cs(sidebar, 'marginRight')) || 0))
        : 0;
      return {
        teTimeline: root.dataset.teTimeline,
        primaryW: primary ? Math.round(primary.getBoundingClientRect().width) : 0,
        primaryX: primary ? Math.round(primary.getBoundingClientRect().left) : -1,
        rowX: row ? Math.round(row.getBoundingClientRect().left) : -1,
        contentBox,
        teSidebar: root.dataset.teSidebar,
        sidebarDisplay: sidebar ? cs(sidebar, 'display') : '(none)',
        rowJustify: row ? cs(row, 'justifyContent') : '',
        rowMinWidth: row ? row.style.minWidth : '',
        railInline: rail ? (rail.getAttribute('style') ?? '') : '(none)',
        railRight: railBox ? Math.round(railBox.right) : -1,
        railX: railBox ? Math.round(railBox.left) : -1,
        railW: railBox ? Math.round(railBox.width) : -1,
        teTheme: root.dataset.teTheme,
        teSearch: root.dataset.teSearch,
        teUi: root.dataset.teUi,
        hasNavHost: !!document.querySelector('.te-search-host'),
        bodySize: root.style.getPropertyValue('--te-body-size').trim(),
        teRowData: row?.dataset.teRow,
      };
    });
    expect('宽时间线已激活（data-te-timeline=wide）', activation.teTimeline, 'wide');
    console.log(
      `[info] 主列实测宽 ${activation.primaryW}px（左缘 ${activation.primaryX}）= X 内容区 ${activation.contentBox}px（行左缘 ${activation.rowX}）；左导航条 x=${activation.railX} w=${activation.railW} inline="${activation.railInline}"`,
    );
    expect('主列宽度 = 行宽 − 右栏保留的右边距（铺满内容区）', activation.primaryW >= activation.contentBox - 2 && activation.primaryW <= activation.contentBox, true);
    expect('主列左缘与行左缘重合（不居中）', Math.abs(activation.primaryX - activation.rowX) <= 2, true);
    expect('左导航条无任何脚本内联样式', activation.railInline, '');
    expect('左导航条右缘与主列左缘对齐（X 自身定位，与 /i/grok 同一套逻辑）', Math.abs(activation.railRight - activation.primaryX) <= 1, true);
    expect('右栏默认隐藏（data-te-sidebar=off）', activation.teSidebar, 'off');
    expect('右栏计算样式为 display:none', activation.sidebarDisplay, 'none');
    expect('右栏隐藏时行保持 X 原生对齐', activation.rowJustify, 'space-between');
    expect('右栏隐藏时不写行的 min-width', activation.rowMinWidth, '');
    expect('右栏隐藏时不给行打补偿标记', activation.teRowData, undefined);
    expect('主题已检测并写入', ['light', 'dim', 'dark'].includes(activation.teTheme), true);
    expect('导航条搜索框已移除（不写 data-te-search）', activation.teSearch, undefined);
    expect('左栏没有搜索宿主', activation.hasNavHost, false);
    expect('推文新样式已移除（不写 data-te-ui）', activation.teUi, undefined);
    expect('正文令牌不再注入（推文新样式随之一并移除）', activation.bodySize, '');

    const pressAltB = () =>
      page.evaluate(() => {
        window.dispatchEvent(
          new KeyboardEvent('keydown', { code: 'KeyB', altKey: true, bubbles: true, cancelable: true }),
        );
      });
    await pressAltB();
    await sleep(300);
    const afterOn = await page.evaluate(() => {
      const s = document.querySelector('[data-testid="sidebarColumn"]');
      const p = document.querySelector('[data-testid="primaryColumn"]');
      const row = p?.parentElement;
      const logo = document.querySelector('a[aria-label="X"]');
      let rail = logo ? logo.parentElement : null;
      while (rail && rail !== document.body && getComputedStyle(rail).position !== 'fixed') {
        rail = rail.parentElement;
      }
      return {
        teSidebar: document.documentElement.dataset.teSidebar,
        display: s ? getComputedStyle(s).display : '(none)',
        rowJustify: row ? getComputedStyle(row).justifyContent : '',
        rowMinWidth: row ? row.style.minWidth : '',
        teRow: row?.dataset.teRow,
        primaryW: p ? Math.round(p.getBoundingClientRect().width) : 0,
        railInline: rail ? (rail.getAttribute('style') ?? '') : '(none)',
      };
    });
    expect('Alt+B → 右栏显示（data-te-sidebar=on）', afterOn.teSidebar, 'on');
    expect('Alt+B 后右栏可见', afterOn.display === 'none' ? 'none' : 'visible', 'visible');
    expect('右栏显示后行改左对齐锚定', afterOn.rowJustify, 'flex-start');
    expect('右栏显示时行被撑开（data-te-row=1）', afterOn.teRow, '1');
    expect('右栏显示时主列在 600–800 之间（不吃掉右栏位置）', afterOn.primaryW >= 600 && afterOn.primaryW <= 800, true);
    expect('右栏显示时左导航条依旧不被改写', afterOn.railInline, '');
    await pressAltB();
    await sleep(300);
    const afterOff = await page.evaluate(() => {
      const p = document.querySelector('[data-testid="primaryColumn"]');
      const row = p?.parentElement;
      const logo = document.querySelector('a[aria-label="X"]');
      let rail = logo ? logo.parentElement : null;
      while (rail && rail !== document.body && getComputedStyle(rail).position !== 'fixed') {
        rail = rail.parentElement;
      }
      return {
        teSidebar: document.documentElement.dataset.teSidebar,
        rowJustify: row ? getComputedStyle(row).justifyContent : '',
        rowMinWidth: row ? row.style.minWidth : '',
        teRow: row?.dataset.teRow,
        railInline: rail ? (rail.getAttribute('style') ?? '') : '(none)',
      };
    });
    expect('再次 Alt+B → 右栏隐藏', afterOff.teSidebar, 'off');
    expect('右栏再隐藏后行还原 X 原生对齐', afterOff.rowJustify, 'space-between');
    expect('右栏再隐藏后清掉行的 min-width', afterOff.rowMinWidth, '');
    expect('右栏再隐藏后清掉行补偿标记', afterOff.teRow, undefined);
    expect('右栏再隐藏后左导航条仍无脚本样式', afterOff.railInline, '');

    await page
      .waitForSelector('[data-testid="cellInnerDiv"]', { timeout: 30000 })
      .catch(() => console.warn('[e2e] 等待 cellInnerDiv 超时（30s），时间线可能为空'));
    await page.evaluate(() => {
      const cell = document.querySelector('[data-testid="cellInnerDiv"]');
      if (!cell) throw new Error('页面没有 cellInnerDiv，无法注入测试宿主');
      const host = document.createElement('div');
      host.id = 'te-e2e-host';
      host.style.width = '718px';
      host.style.aspectRatio = '1 / 1.5';
      const media = document.createElement('div');
      media.setAttribute('data-testid', 'tweetPhoto');
      media.style.width = '100%';
      media.style.height = '100%';
      host.appendChild(media);
      cell.appendChild(host);
    });

    const budget = await page
      .waitForFunction(
        () => {
          const value = Number(document.documentElement.dataset.teMediaBudget);
          return Number.isFinite(value) && value > 0 ? value : null;
        },
        null,
        { timeout: 10000 },
      )
      .then((handle) => handle.jsonValue())
      .catch(() => NaN);
    const clamped = await page
      .waitForFunction(
        (b) => {
          const host = document.getElementById('te-e2e-host');
          return !!host && host.dataset.teMediaCapped === '1' && host.style.height === `${b}px`;
        },
        budget,
        { timeout: 10000 },
      )
      .then(() => true)
      .catch(() => false);
    expect(`超高媒体行被钳到预算高度 ${budget}px`, clamped, true);
    const clampState = await page.evaluate(() => {
      const host = document.getElementById('te-e2e-host');
      return host ? { h: host.style.height, flag: host.dataset.teMediaCapped } : null;
    });
    expect('钳制只写宿主 layout height', clampState?.h, `${budget}px`);
    expect('宿主已打钳制标记', clampState?.flag, '1');

    await page.evaluate(() => {
      const host = document.getElementById('te-e2e-host');
      if (!host) throw new Error('测试宿主已被虚拟滚动移除');
      host.style.aspectRatio = '718 / 200';
      document.dispatchEvent(new CustomEvent('te:layout'));
    });
    const unlocked = await page
      .waitForFunction(() => {
        const host = document.getElementById('te-e2e-host');
        return !!host && host.dataset.teMediaCapped === undefined && host.style.height === '';
      }, { timeout: 10000 })
      .then(() => true)
      .catch(() => false);
    expect('媒体回落预算内后自动解锁', unlocked, true);

    await page.evaluate(() => {
      const cell = document.querySelector('[data-testid="cellInnerDiv"]');
      if (!cell) throw new Error('页面没有 cellInnerDiv，无法注入合成推文');
      const svg = (w, h) =>
        `data:image/svg+xml,${encodeURIComponent(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"></svg>`,
        )}`;
      const article = document.createElement('article');
      article.setAttribute('data-testid', 'tweet');
      article.id = 'te-e2e-tweet';
      const name = document.createElement('div');
      name.setAttribute('data-testid', 'User-Name');
      name.textContent = '合成作者';
      const badge = document.createElement('div');
      badge.setAttribute('role', 'link');
      badge.id = 'te-e2e-badge';
      badge.style.cssText = 'display:inline-block;width:16px;height:16px';
      name.appendChild(badge);
      const text = document.createElement('div');
      text.setAttribute('data-testid', 'tweetText');
      const emoji = document.createElement('img');
      emoji.src = svg(20, 20);
      text.appendChild(emoji);
      const row = document.createElement('div');
      row.id = 'te-e2e-row';
      row.style.width = '100%';
      const list = document.createElement('div');
      list.setAttribute('data-testid', 'ScrollSnap-List');
      list.style.cssText = 'display:flex;gap:4px;width:100%';
      for (let i = 0; i < 2; i += 1) {
        const tile = document.createElement('div');
        tile.setAttribute('data-testid', 'tweetPhoto');
        tile.style.cssText = 'flex:0 0 auto;width:291px;height:534px;background:#ccc';
        list.appendChild(tile);
      }
      row.appendChild(list);
      const actions = document.createElement('div');
      actions.id = 'te-e2e-actions';
      actions.setAttribute('role', 'group');
      actions.style.display = 'flex';
      for (const id of ['reply', 'retweet', 'like', 'views', 'bookmark', 'share']) {
        const item = document.createElement('div');
        item.setAttribute('data-testid', id);
        item.style.flex = '1 1 0%';
        actions.appendChild(item);
      }
      article.append(name, text, row, actions);
      cell.appendChild(article);
    });

    const columnReady = await page
      .waitForFunction(
        () => {
          const article = document.getElementById('te-e2e-tweet');
          const row = document.getElementById('te-e2e-row');
          return !!article && row?.dataset.teCarousel === '1/2';
        },
        null,
        { timeout: 10000 },
      )
      .then(() => true)
      .catch(() => false);
    expect('合成推文的轮播被识别并写出序号', columnReady, true);

    const columnState = await page.evaluate(() => {
      const tile = document.querySelector('#te-e2e-row [data-testid="tweetPhoto"]');
      const realGroups = [...document.querySelectorAll(
        '[data-testid="primaryColumn"] article[data-testid="tweet"]:not(#te-e2e-tweet) [role="group"]',
      )];
      const realGroup = realGroups.sort(
        (a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width,
      )[0];
      const badge = document.getElementById('te-e2e-badge');
      const badgeStyle = badge ? getComputedStyle(badge) : null;
      const cell = document.querySelector('[data-testid="cellInnerDiv"]');
      return {
        carousel: document.getElementById('te-e2e-row')?.dataset.teCarousel,
        realGroupMaxWidth: realGroup ? getComputedStyle(realGroup).maxWidth : null,
        realGroupGap: realGroup ? getComputedStyle(realGroup).columnGap : null,
        spineToken: getComputedStyle(document.documentElement).getPropertyValue('--te-spine').trim(),
        tileRadius: tile ? getComputedStyle(tile).borderTopLeftRadius : null,
        badgeBox: badge ? `${Math.round(badge.getBoundingClientRect().width)}x${Math.round(badge.getBoundingClientRect().height)}` : null,
        badgePadding: badgeStyle ? badgeStyle.paddingLeft : null,
        badgeBorder: badgeStyle ? badgeStyle.borderTopWidth : null,
        cellBorderBottom: cell ? getComputedStyle(cell).borderBottomWidth : null,
      };
    });
    expect('版心令牌来自令牌层（静态 764px）', columnState.spineToken, '764px');
    expect('版心真的落到操作栏上', columnState.realGroupMaxWidth, '764px');
    expect('操作栏组内间距令牌生效（32px）', columnState.realGroupGap, '32px');
    expect('轮播切片不给圆角（媒体读作一块）', columnState.tileRadius, '0px');
    expect('名字行里的 1em 徽章不被撑大（无内边距）', columnState.badgePadding, '0px');
    expect('名字行里的 1em 徽章不被撑大（无边框）', columnState.badgeBorder, '0px');
    expect('名字行里的 1em 徽章保持行内尺寸', columnState.badgeBox, '16x16');
    expect('单元格分隔线不自绘（X 的线在 cellInnerDiv 的子元素上）', columnState.cellBorderBottom, '0px');

    await page.evaluate(() => {
      const cell = document.querySelector('[data-testid="cellInnerDiv"]');
      if (!cell) throw new Error('页面没有 cellInnerDiv，无法注入轮播悬停夹具');
      const article = document.createElement('article');
      article.setAttribute('data-testid', 'tweet');
      article.id = 'te-e2e-hover-tweet';
      const row = document.createElement('div');
      row.id = 'te-e2e-hover-row';
      row.style.cssText = 'position:relative;width:100%';
      const list = document.createElement('div');
      list.setAttribute('data-testid', 'ScrollSnap-List');
      list.id = 'te-e2e-hover-list';
      list.style.cssText =
        'display:flex;gap:4px;width:100%;overflow-x:auto;scroll-snap-type:x mandatory;scroll-behavior:auto';
      for (let i = 0; i < 3; i += 1) {
        const tile = document.createElement('div');
        tile.style.cssText = 'flex:0 0 100%;height:420px;background:#ccc;scroll-snap-align:start';
        list.appendChild(tile);
      }
      const arrow = (id, testid, label, onRight) => {
        const wrapper = document.createElement('div');
        wrapper.id = id;
        wrapper.setAttribute('data-testid', testid);
        wrapper.style.cssText = `position:absolute;top:44%;${onRight ? 'right' : 'left'}:8px;z-index:2`;
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-label', label);
        button.style.cssText = 'width:44px;height:44px;border-radius:50%';
        button.innerHTML =
          '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">' +
          `<path d="${onRight ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7'}" stroke="#fff" stroke-width="2" fill="none"/></svg>`;
        wrapper.appendChild(button);
        return wrapper;
      };
      row.append(
        list,
        arrow('te-e2e-hover-prev', 'ScrollSnap-prevButtonWrapper', '上一个', false),
        arrow('te-e2e-hover-next', 'ScrollSnap-nextButtonWrapper', '下一步', true),
      );
      article.appendChild(row);
      cell.appendChild(article);
    });

    const hoverTarget = page.locator('#te-e2e-hover-next button');
    const hoverList = () =>
      page.evaluate(() => {
        const list = document.getElementById('te-e2e-hover-list');
        return {
          left: list.scrollLeft,
          max: list.scrollWidth - list.clientWidth,
          snap: getComputedStyle(list).scrollSnapType,
          free: list.dataset.teCarouselFree,
          mark: list.dataset.teCarouselScrolling,
        };
      });
    const moveToNextArrow = async () => {
      await hoverTarget.scrollIntoViewIfNeeded();
      const box = await hoverTarget.boundingBox();
      if (!box) throw new Error('轮播悬停夹具的箭头不在视口里，无法悬停');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      return box;
    };

    await moveToNextArrow();
    const reallyHovered = await page.evaluate(() =>
      document.getElementById('te-e2e-hover-next').matches(':hover'),
    );
    expect('鼠标真的压在箭头上（真实 :hover）', reallyHovered, true);
    await sleep(200);
    const hovering = await hoverList();
    expect('悬停箭头后列表真的开始缓慢滚动', hovering.left > 0, true);
    expect('悬停期间吸附被压掉（scroll-snap-type: none）', hovering.snap, 'none');
    expect('悬停期间列表带瞬时标记', hovering.mark, '1');

    await page.mouse.move(8, 8);
    await sleep(300);
    const hoverIdle = await hoverList();
    await sleep(250);
    const hoverSettled = await hoverList();
    expect('移开箭头后位置不回退到吸附点', hoverSettled.left, hoverIdle.left);
    expect('移开后位置保留（scrollLeft 仍 > 0）', hoverIdle.left > 0, true);
    expect('移开后吸附不回来（仍是 none）', hoverIdle.snap, 'none');
    expect('移开后摘掉瞬时标记', hoverIdle.mark, undefined);
    expect('移开后常驻「不吸附」标记还在', hoverIdle.free, '1');

    const listBox = await page.locator('#te-e2e-hover-list').boundingBox();
    await page.mouse.move(listBox.x + listBox.width / 2, listBox.y + listBox.height / 2);
    await page.mouse.wheel(0, 40);
    await sleep(200);
    const afterWheel = await hoverList();
    expect('用户自己滚过之后吸附依然不回来（自由滚动）', afterWheel.snap, 'none');

    await page.evaluate(() => {
      document.querySelector('#te-e2e-hover-next button').setAttribute('disabled', '');
      document.getElementById('te-e2e-hover-list').scrollLeft = 0;
    });
    await moveToNextArrow();
    await sleep(200);
    const disabledArrow = await hoverList();
    expect('箭头带 disabled 但容器能滚时照旧滚动', disabledArrow.left > 0, true);
    await page.mouse.move(8, 8);
    await sleep(120);

    await page.evaluate(() => {
      const list = document.getElementById('te-e2e-hover-list');
      list.scrollLeft = list.scrollWidth;
    });
    await moveToNextArrow();
    await sleep(320);
    await page.mouse.move(8, 8);
    await sleep(200);
    const atEnd = await hoverList();
    expect('到头收手后位置不动（仍在最右端）', Math.abs(atEnd.left - atEnd.max) <= 1, true);
    expect('到头后吸附同样不回来', atEnd.snap, 'none');

    await page.evaluate(() => {
      const cell = document.querySelector('[data-testid="cellInnerDiv"]');
      const svg = `data:image/svg+xml,${encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"></svg>',
      )}`;
      const host = document.createElement('div');
      host.id = 'te-e2e-fit-host';
      host.style.width = '896px';
      host.style.aspectRatio = '896 / 891';
      const photo = document.createElement('div');
      photo.id = 'te-e2e-fit-photo';
      photo.setAttribute('data-testid', 'tweetPhoto');
      photo.style.cssText = 'width:100%;height:100%';
      const img = document.createElement('img');
      img.src = svg;
      img.style.cssText = 'width:100%;height:100%';
      photo.appendChild(img);
      host.appendChild(photo);
      const wrap = document.createElement('div');
      wrap.id = 'te-e2e-fit-wrap';
      wrap.style.width = '100%';
      wrap.appendChild(host);
      cell.appendChild(wrap);
    });

    const fitted = await page
      .waitForFunction(
        (b) => {
          const photo = document.getElementById('te-e2e-fit-photo');
          return !!photo && photo.dataset.teMediaFit === '1' && photo.style.height === `${b}px`;
        },
        budget,
        { timeout: 10000 },
      )
      .then(() => true)
      .catch(() => false);
    expect('超预算单图进入等比模式', fitted, true);
    const fitState = await page.evaluate(() => {
      const host = document.getElementById('te-e2e-fit-host');
      const wrap = document.getElementById('te-e2e-fit-wrap');
      const photo = document.getElementById('te-e2e-fit-photo');
      const rect = photo?.getBoundingClientRect();
      const hostRect = host?.getBoundingClientRect();
      return {
        hostFlag: host?.dataset.teMediaFit,
        photoFlag: photo?.dataset.teMediaFit,
        wrapFlag: wrap?.dataset.teMediaFit,
        inlineWidth: photo?.style.width,
        inlineHeight: photo?.style.height,
        hostInlineWidth: host?.style.width,
        hostWidth: hostRect ? Math.round(hostRect.width) : null,
        wrapWidth: wrap ? Math.round(wrap.getBoundingClientRect().width) : null,
        hostUnlocked: host?.dataset.teWidthUnlocked ?? null,
        photoUnlocked: photo?.dataset.teWidthUnlocked ?? null,
        renderedAspect: rect && rect.height > 0 ? Number((rect.width / rect.height).toFixed(3)) : null,
      };
    });
    expect(
      'fit 标记打在整条媒体链上（解锁器据此放过它们）',
      `${fitState.wrapFlag}/${fitState.hostFlag}/${fitState.photoFlag}`,
      '1/1/1',
    );
    expect(
      '图片容器按原图比例缩到预算内（400×300 → 4/3 × 预算）',
      `${fitState.inlineWidth}×${fitState.inlineHeight}`,
      `${Math.round((budget * 400) / 300)}px×${budget}px`,
    );
    expect('渲染比例与原图一致（1.333，不再被压扁）', fitState.renderedAspect, 1.333);
    const fitWidth = Math.round((budget * 400) / 300);
    expect('宿主收到与图片同宽（容器不再比图片大）', fitState.hostInlineWidth, `${fitWidth}px`);
    expect('渲染后的宿主宽度确实收到等比宽度', fitState.hostWidth, fitWidth);
    expect('外层包裹也收到图片宽度（没有比图片大的盒子）', fitState.wrapWidth, fitWidth);
    expect(
      '解锁器不打 fit 过的宿主 / 图片（宽度是媒体比例，不是容器上限）',
      `${fitState.hostUnlocked}/${fitState.photoUnlocked}`,
      'null/null',
    );

    await page.evaluate(() => {
      const svg = `data:image/svg+xml,${encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1339"></svg>',
      )}`;
      const cell = document.querySelector('[data-testid="cellInnerDiv"]');
      const host = document.createElement('div');
      host.id = 'te-e2e-shrink-host';
      host.style.width = '896px';
      host.style.aspectRatio = '896 / 891';
      const card = document.createElement('div');
      card.id = 'te-e2e-shrink-card';
      card.style.cssText = 'width: 380.8px; height: 510px; max-width: 380.8px';
      const photo = document.createElement('div');
      photo.id = 'te-e2e-shrink-photo';
      photo.setAttribute('data-testid', 'tweetPhoto');
      photo.style.cssText = 'width:100%;height:100%';
      const img = document.createElement('img');
      img.src = svg;
      img.style.cssText = 'width:100%;height:100%';
      photo.appendChild(img);
      card.appendChild(photo);
      host.appendChild(card);
      cell.appendChild(host);
    });
    const shrinkFitted = await page
      .waitForFunction(
        () => document.getElementById('te-e2e-shrink-photo')?.dataset.teMediaFit === '1',
        null,
        { timeout: 10000 },
      )
      .then(() => true)
      .catch(() => false);
    expect('窄包裹层隔开宿主时仍进入等比', shrinkFitted, true);
    const shrinkState = await page.evaluate(() => {
      const [host, card, photo] = ['te-e2e-shrink-host', 'te-e2e-shrink-card', 'te-e2e-shrink-photo'].map(
        (id) => document.getElementById(id),
      );
      const size = (el) => {
        const rect = el?.getBoundingClientRect();
        return rect ? `${Math.round(rect.width)}x${Math.round(rect.height)}` : 'null';
      };
      const img = photo?.querySelector('img');
      const overflow = (outer, inner) => {
        const o = outer?.getBoundingClientRect();
        const i = inner?.getBoundingClientRect();
        if (!o || !i) return { x: null, y: null };
        return {
          x: Math.round(Math.max(0, i.right - o.right, o.left - i.left)),
          y: Math.round(Math.max(0, i.bottom - o.bottom, o.top - i.top)),
        };
      };
      const overflowBox = overflow(card, img);
      return {
        flags: `${host?.dataset.teMediaFit}/${card?.dataset.teMediaFit}/${photo?.dataset.teMediaFit}`,
        host: size(host),
        card: size(card),
        photo: size(photo),
        img: size(img),
        cardMaxWidth: card ? getComputedStyle(card).maxWidth : null,
        cardOverflowX: overflowBox.x,
        cardOverflowY: overflowBox.y,
      };
    });
    const shrinkWidth = Math.round((budget * 1000) / 1339);
    expect(
      '中间包裹层也打上 fit 标记（解锁器与解锁路径都覆盖到）',
      shrinkState.flags,
      '1/1/1',
    );
    expect(
      '渲染尺寸闭合：宿主 / 窄包裹层 / 图片三者同宽同高（不再溢出容器）',
      `${shrinkState.host}|${shrinkState.card}|${shrinkState.photo}`,
      Array(3).fill(`${shrinkWidth}x${budget}`).join('|'),
    );
    expect('X 用来伪装高度上限的 max-width 被解除', shrinkState.cardMaxWidth, 'none');
    expect(
      `图片盒子没有溢出中间包裹层（旧行为：卡片被卡在 381、图片盒子 433；实测图片 ${shrinkState.img}）`,
      `${shrinkState.cardOverflowX}/${shrinkState.cardOverflowY}`,
      '0/0',
    );
    await page.evaluate(() => {
      for (const id of [
        'te-e2e-tweet',
        'te-e2e-fit-wrap',
        'te-e2e-fit-host',
        'te-e2e-host',
        'te-e2e-shrink-host',
        'te-e2e-shrink-card',
        'te-e2e-shrink-photo',
      ]) {
        document.getElementById(id)?.remove();
      }
    });
    const spineWidth = await page
      .waitForFunction(
        () => {
          const groups = [
            ...document.querySelectorAll(
              '[data-testid="primaryColumn"] article[data-testid="tweet"] [role="group"]',
            ),
          ];
          if (groups.length === 0) return null;
          const widest = Math.max(...groups.map((group) => group.getBoundingClientRect().width));
          return widest > 700 ? Math.round(widest) : null;
        },
        null,
        { timeout: 8000 },
      )
      .then((handle) => handle.jsonValue())
      .catch(() => null);
    expect(
      `真实推文的操作栏收进版心（实测 ${spineWidth}px，整列 946px）`,
      spineWidth !== null && spineWidth > 700 && spineWidth < 790,
      true,
    );

    await page.evaluate(() => {
      const frames = [];
      let last = null;
      const rec = () => {
        const p = document.querySelector('[data-testid="primaryColumn"]');
        const s = document.querySelector('[data-testid="sidebarColumn"]');
        const row = p ? p.parentElement : null;
        const pr = p ? p.getBoundingClientRect() : null;
        const logo = document.querySelector('a[aria-label="X"]');
        let rail = logo ? logo.parentElement : null;
        while (rail && rail !== document.body && getComputedStyle(rail).position !== 'fixed') {
          rail = rail.parentElement;
        }
        const rr = rail ? rail.getBoundingClientRect() : null;
        const snap = {
          path: location.pathname,
          pE: !!p,
          sVis: !!(s && s.getClientRects().length),
          px: pr ? Math.round(pr.left) : -1,
          pw: pr ? Math.round(pr.width) : -1,
          jc: row ? getComputedStyle(row).justifyContent : '',
          railLeft: rr ? Math.round(rr.left) : -1,
          railRight: rr ? Math.round(rr.right) : -1,
          railInline: rail ? (rail.getAttribute('style') ?? '') : '',
          te: document.documentElement.dataset.teTimeline ?? '',
        };
        const key = JSON.stringify(snap);
        if (key !== last) {
          last = key;
          frames.push(snap);
        }
        requestAnimationFrame(rec);
      };
      window.__teNavFrames = frames;
      requestAnimationFrame(rec);
    });
    const clickRailLink = (href) =>
      page
        .evaluate((h) => {
          const logo = document.querySelector('a[aria-label="X"]');
          let rail = logo ? logo.parentElement : null;
          while (rail && rail !== document.body && getComputedStyle(rail).position !== 'fixed') {
            rail = rail.parentElement;
          }
          const link = (rail || document).querySelector(`a[href="${h}"]`);
          if (!link) return false;
          link.click();
          return true;
        }, href)
        .catch(() => false);
    const waitPath = (p) =>
      page
        .waitForFunction(
          (want) => location.pathname === want && !!document.querySelector('[data-testid="primaryColumn"]'),
          p,
          { timeout: 20000 },
        )
        .then(() => true)
        .catch(() => false);

    const toGrok = (await clickRailLink('/i/grok')) && (await waitPath('/i/grok'));
    expect('左栏 Grok 标签可点开（SPA 导航）', toGrok, true);
    await sleep(700);
    const toHome = (await clickRailLink('/home')) && (await waitPath('/home'));
    expect('左栏 主页 标签可点回（SPA 导航）', toHome, true);
    await sleep(700);

    const navFrames = await page.evaluate(() => window.__teNavFrames ?? []);
    const withPrimary = navFrames.filter((f) => f.pE);
    const boxes = new Set(withPrimary.map((f) => `${f.px},${f.pw},${f.railLeft}`));
    console.log(`[info] 切换过程记录 ${navFrames.length} 个状态帧，含主列 ${withPrimary.length} 帧，不同几何 ${boxes.size} 种`);
    if (boxes.size > 1) console.log(`[info] 几何变化：${JSON.stringify(withPrimary)}`);
    expect('切换过程中主列几何与左栏位置零变化', boxes.size, 1);
    const settled = withPrimary[withPrimary.length - 1];
    expect('主列左缘保持 X 原生位置 363（与 /i/grok 相同）', Math.abs(settled.px - 363) <= 2, true);
    expect('主列宽度 = X 内容区 980（与 /i/grok 原生主列同宽）', Math.abs(settled.pw - 980) <= 2, true);
    const badFrames = withPrimary.filter(
      (f) => Math.abs(f.railRight - f.px) > 2 || f.sVis || f.railInline !== '',
    );
    if (badFrames.length > 0) console.log(`[info] 异常帧样例：${JSON.stringify(badFrames.slice(0, 3))}`);
    expect('每一帧左栏右缘都贴主列左缘、右栏全程不可见、导航条无脚本样式', badFrames.length, 0);
    const finalState = await page.evaluate(() => ({
      path: location.pathname,
      teTimeline: document.documentElement.dataset.teTimeline,
    }));
    expect('往返后回到 /home', finalState.path, '/home');
    expect('往返后宽时间线仍开启', finalState.teTimeline, 'wide');

    const fabState = await page.evaluate(() => {
      const fab = document.querySelector('.te-settings-fab');
      const drawer = document.querySelector('[data-testid="GrokDrawer"]');
      const grokBtn = document.querySelector('[data-testid="GrokDrawerHeader"]');
      const box = (el) => (el && el.getClientRects().length ? el.getBoundingClientRect() : null);
      const icon = (el) => {
        const svg = el?.querySelector('svg');
        const r = svg ? svg.getBoundingClientRect() : null;
        return r && r.width > 0 ? Math.round(r.width) : -1;
      };
      const fabBox = box(fab);
      const drawerBox = box(drawer);
      const grokBox = box(grokBtn);
      const grokIsButton =
        !!grokBtn && grokBtn.tagName === 'BUTTON' && !!grokBox && Math.abs(grokBox.width - grokBox.height) <= 1;
      return {
        hasFab: !!fab,
        hasDialog: !!document.querySelector('.te-settings-dialog'),
        fab: fabBox && {
          w: Math.round(fabBox.width),
          h: Math.round(fabBox.height),
          right: Math.round(window.innerWidth - fabBox.right),
          radius: getComputedStyle(fab).borderRadius,
          icon: icon(fab),
        },
        grok: grokIsButton && {
          w: Math.round(grokBox.width),
          h: Math.round(grokBox.height),
          right: Math.round(window.innerWidth - grokBox.right),
          radius: getComputedStyle(grokBtn).borderRadius,
          icon: icon(grokBtn),
        },
        gapToDrawer: fabBox && drawerBox ? Math.round(drawerBox.top - fabBox.bottom) : null,
        bottom: fab ? Math.round(Number.parseFloat(fab.style.bottom)) : -1,
      };
    });
    console.log(
      `[info] 设置按钮 ${fabState.fab?.w}×${fabState.fab?.h} 圆角 ${fabState.fab?.radius} 图标 ${fabState.fab?.icon}px；` +
        `Grok 按钮 ${fabState.grok ? `${fabState.grok.w}×${fabState.grok.h} 圆角 ${fabState.grok.radius} 图标 ${fabState.grok.icon}px` : '(无)'}`,
    );
    expect('右下角出现设置按钮', fabState.hasFab, true);
    expect('设置按钮有弹窗节点', fabState.hasDialog, true);
    expect('设置按钮与 Grok 按钮同列（右缘距视口 20px）', fabState.fab?.right, 20);
    if (fabState.grok) {
      expect(
        '设置按钮与 Grok 按钮同尺寸',
        `${fabState.fab.w}×${fabState.fab.h}`,
        `${fabState.grok.w}×${fabState.grok.h}`,
      );
      expect('设置按钮与 Grok 按钮同圆角', fabState.fab.radius, fabState.grok.radius);
      expect('设置按钮图标与 Grok 按钮图标同大', fabState.fab.icon, fabState.grok.icon);
    } else {
      expect('无 Grok 按钮的页面用配置兜底尺寸 55×55', `${fabState.fab.w}×${fabState.fab.h}`, '55×55');
    }
    if (fabState.gapToDrawer === null) {
      expect('无 Grok 抽屉的页面用固定偏移 146px', fabState.bottom, 146);
    } else {
      expect('设置按钮底边在 Grok 抽屉上缘之上 12px（正上方、不重叠）', fabState.gapToDrawer, 12);
    }

    const opened = await page.evaluate(async () => {
      document.querySelector('.te-settings-fab').click();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      const overlay = document.querySelector('.te-settings-overlay');
      const dialog = document.querySelector('.te-settings-dialog');
      const box = dialog ? dialog.getBoundingClientRect() : null;
      const registry = window.__twitterEnhancer ? window.__twitterEnhancer.settings() : [];
      return {
        open: overlay ? overlay.getAttribute('data-te-settings-open') : '(none)',
        display: overlay ? getComputedStyle(overlay).display : '(none)',
        rows: document.querySelectorAll('.te-settings-row').length,
        registered: registry.length,
        width: box ? Math.round(box.width) : -1,
        top: box ? Math.round(box.top) : -1,
      };
    });
    expect('点击设置按钮打开弹窗', opened.open, 'true');
    expect('弹窗真的显示（display:flex）', opened.display, 'flex');
    expect(
      `弹窗里渲染出全部开关（注册表 ${opened.registered} 项）`,
      opened.rows > 0 && opened.rows === opened.registered,
      true,
    );
    expect('弹窗宽度不超过 420px 且已居中', opened.width > 0 && opened.width <= 420, true);

    const toggled = await page.evaluate(async () => {
      const sw = document.querySelector('.te-settings-row[data-te-setting="sidebar"] .te-settings-switch');
      sw.click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      const sidebar = document.querySelector('[data-testid="sidebarColumn"]');
      return {
        checked: sw.getAttribute('aria-checked'),
        teSidebar: document.documentElement.dataset.teSidebar,
        sidebarVisible: !!(sidebar && sidebar.getClientRects().length),
      };
    });
    expect('弹窗开关关掉「隐藏右侧栏」→ 右栏显示', toggled.teSidebar, 'on');
    expect('右栏真的可见（有布局盒）', toggled.sidebarVisible, true);
    expect('开关状态标记与功能一致', toggled.checked, 'false');

    await page.keyboard.press('Escape');
    await sleep(200);
    const closed = await page.evaluate(() => ({
      open: document.querySelector('.te-settings-overlay')?.getAttribute('data-te-settings-open'),
      expanded: document.querySelector('.te-settings-fab')?.getAttribute('aria-expanded'),
    }));
    expect('Esc 关闭弹窗', closed.open, 'false');
    expect('关闭后设置按钮标记复位', closed.expanded, 'false');
    const restored = await page.evaluate(async () => {
      document.querySelector('.te-settings-fab').click();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      document
        .querySelector('.te-settings-row[data-te-setting="sidebar"] .te-settings-switch')
        .click();
      await new Promise((resolve) => setTimeout(resolve, 400));
      return document.documentElement.dataset.teSidebar;
    });
    expect('再次点击开关把右栏切回隐藏', restored, 'off');

    const navBefore = await page.evaluate(() => {
      const nav = document.querySelector('[data-testid="AppTabBar_Home_Link"]')?.closest('nav');
      const ids = window.__twitterEnhancer.settings().map((s) => s.id);
      return {
        navRows: nav
          ? [...nav.children].filter((c) => c.tagName === 'A' || c.tagName === 'BUTTON').length
          : 0,
        registered: ids.filter((id) => id.startsWith('nav-hide-') && id !== 'nav-hide').length,
        hasHrefDerived: ids.includes('nav-hide-i-grok'),
        label: document.querySelector('.te-settings-row[data-te-setting="nav-hide-home"] .te-settings-label')
          ?.textContent,
        navInline: nav?.getAttribute('style') ?? null,
      };
    });
    expect('真实左栏被识别（每个 tab 一行 + 总开关）', navBefore.registered >= 5, true);
    expect('真实左栏每一行都注册了开关（不漏不重）', navBefore.registered, navBefore.navRows);
    expect('没有 testid 的行也被发现（Grok：slug 由 href 派生）', navBefore.hasHrefDerived, true);
    expect('行名用 X 自己的 tab 名', navBefore.label, '隐藏「主页」');

    const hideNavRow = (id) =>
      page.evaluate(async (settingId) => {
        document
          .querySelector(`.te-settings-row[data-te-setting="${settingId}"] .te-settings-switch`)
          .click();
        await new Promise((resolve) => setTimeout(resolve, 300));
        const row = document.querySelector('nav a[href="/i/grok"]');
        return {
          display: row ? getComputedStyle(row).display : '(missing)',
          marked: row?.dataset.teNavHidden,
          navInline: row?.closest('nav')?.getAttribute('style') ?? null,
        };
      }, id);
    const navHidden = await hideNavRow('nav-hide-i-grok');
    expect('打开后没有 testid 的那一行真的被隐藏（display: none）', navHidden.display, 'none');
    expect('隐藏只落在这一行上（打了标记）', navHidden.marked, '1');
    expect('导航条容器没被写过内联样式（只动行）', navHidden.navInline, navBefore.navInline);
    const navRestored = await hideNavRow('nav-hide-i-grok');
    expect('关掉后导航行回来（不再是 display: none）', navRestored.display === 'none', false);
    expect('关掉后标记摘掉', navRestored.marked, undefined);

    const profilePath = await page.evaluate(() => {
      const link = document.querySelector('a[data-testid="AppTabBar_Profile_Link"]');
      return link ? new URL(link.getAttribute('href'), location.origin).pathname : null;
    });
    const contentWidth = () =>
      page
        .waitForFunction(
          () => {
            const widths = [
              ...document.querySelectorAll('[data-testid="cellInnerDiv"], article[data-testid="tweet"]'),
            ].map((el) => el.getBoundingClientRect().width);
            const widest = widths.length ? Math.max(...widths) : 0;
            return widest > 900 ? Math.round(widest) : null;
          },
          null,
          { timeout: 8000 },
        )
        .then((handle) => handle.jsonValue())
        .catch(() => null);
    if (!profilePath) {
      expect('左栏取到个人资料链接（用于 SPA 导航验证）', false, true);
    } else {
      await page.evaluate(() => window.__teResetContentFrames?.());
      const toProfile = (await clickRailLink(profilePath)) && (await waitPath(profilePath));
      expect('左栏「个人资料」可点开（SPA 导航）', toProfile, true);
      const profileWidth = await contentWidth();
      expect(
        `SPA 到个人资料后内容列仍是宽列（实测 ${profileWidth}px，退回 600 即此项失败）`,
        profileWidth !== null && profileWidth > 900,
        true,
      );
      await sleep(1200);
      const navContentFrames = await page.evaluate(() => window.__teContentFrames ?? []);
      const onProfile = navContentFrames.filter((f) => f.path === profilePath && f.w > 0);
      const narrowFrames = onProfile.filter((f) => f.w < 700);
      if (narrowFrames.length > 0) {
        console.log(`[info] 个人主页上的内容宽帧序列：${onProfile.map((f) => f.w).join(' → ')}`);
      }
      expect(
        `进个人主页过程中没有「先窄后宽」的帧（内容宽序列 ${onProfile.map((f) => f.w).join('→') || '(空)'}）`,
        narrowFrames.length,
        0,
      );
      const chainWidths = await page.evaluate(() => {
        const primary = document.querySelector('[data-testid="primaryColumn"]');
        const cell = primary?.querySelector('[data-testid="cellInnerDiv"]');
        if (!primary || !cell) return null;
        const widths = [];
        for (let el = cell; el && el !== primary.parentElement; el = el.parentElement) {
          const rect = el.getBoundingClientRect();
          if (rect.width > 0) widths.push(Math.round(rect.width));
          if (el === primary) break;
        }
        return { widths, min: Math.min(...widths), max: Math.max(...widths) };
      });
      expect(
        `个人主页内容链上没有残留的原生窄宽（实测 ${chainWidths ? chainWidths.widths.join('/') : 'null'}）`,
        chainWidths !== null && chainWidths.min > 900,
        true,
      );
      const unlockerStillWorks = await page
        .evaluate(async () => {
          const primary = document.querySelector('[data-testid="primaryColumn"]');
          const host = primary?.querySelector('[data-testid="cellInnerDiv"] > div');
          if (!host) return null;
          const probe = document.createElement('div');
          probe.id = 'te-e2e-unlock-probe';
          probe.style.width = '600px';
          probe.style.maxWidth = '600px';
          probe.innerHTML = '<div data-testid="cellInnerDiv">probe</div>';
          host.appendChild(probe);
          await new Promise((resolve) => setTimeout(resolve, 700));
          const value = document.getElementById('te-e2e-unlock-probe')?.getAttribute('data-te-width-unlocked');
          document.getElementById('te-e2e-unlock-probe')?.remove();
          return value ?? null;
        })
        .catch(() => null);
      expect(
        `解锁器仍能放开静态规则覆盖不到的写死宽度（实测标记=${unlockerStillWorks}）`,
        unlockerStillWorks !== null,
        true,
      );

      const backHome = (await clickRailLink('/home')) && (await waitPath('/home'));
      expect('SPA 回到 /home 成功', backHome, true);
      const homeWidth = await contentWidth();
      expect(`回到 /home 后内容列仍是宽列（实测 ${homeWidth}px）`, homeWidth !== null && homeWidth > 900, true);

      await page.goto(`https://x.com${profilePath}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(
        () => !!document.querySelector('[data-testid="primaryColumn"] [data-testid="cellInnerDiv"]'),
        null,
        { timeout: 40000 },
      ).catch(() => {});
      await sleep(1500);
      const coldFrames = await page.evaluate(() => window.__teContentFrames ?? []);
      const coldOnProfile = coldFrames.filter((f) => f.path === profilePath && f.w > 0);
      const coldNarrow = coldOnProfile.filter((f) => f.w < 700);
      if (coldNarrow.length > 0) {
        console.log(`[info] 冷加载个人主页的内容宽帧序列：${coldOnProfile.map((f) => f.w).join(' → ')}`);
      }
      expect(
        `冷加载个人主页同样没有「先窄后宽」的帧（内容宽序列 ${coldOnProfile.map((f) => f.w).join('→') || '(空)'}）`,
        coldNarrow.length,
        0,
      );
      expect(
        '冷加载个人主页确实渲染出了内容（防上面那条因「没有内容」而空转）',
        coldOnProfile.length > 0,
        true,
      );
    }

    const statusPath = await page.evaluate(() => {
      const links = [
        ...document.querySelectorAll(
          '[data-testid="primaryColumn"] article[data-testid="tweet"] a[href*="/status/"]',
        ),
      ];
      for (const anchor of links) {
        const pathname = new URL(anchor.getAttribute('href'), location.origin).pathname;
        if (/^\/[^/]+\/status\/\d+$/.test(pathname)) return pathname;
      }
      return null;
    });
    if (!statusPath) {
      expect('时间线里取到一条推文用于详情页验证', false, true);
    } else {
      await page.goto(`https://x.com${statusPath}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
      const heroReady = await page
        .waitForFunction(() => document.querySelectorAll('[data-te-hero]').length > 0, null, { timeout: 30000 })
        .then(() => true)
        .catch(() => false);
      expect('详情页焦点帖被标记（data-te-hero）', heroReady, true);
      const heroState = await page.evaluate(() => {
        const heroes = [...document.querySelectorAll('article[data-te-hero]')];
        const hero = heroes[0];
        const cell = hero?.closest('[data-testid="cellInnerDiv"]');
        const child = cell?.firstElementChild;
        const after = hero ? getComputedStyle(hero, '::after') : null;
        const heroStyle = hero ? getComputedStyle(hero) : null;
        const heroRect = hero?.getBoundingClientRect();
        const probe =
          hero?.querySelector('[data-testid="tweetText"]') ??
          hero?.querySelector('[data-testid="ScrollSnap-List"]') ??
          hero?.querySelector('[data-testid="tweetPhoto"]') ??
          hero?.querySelector('[role="group"]');
        const probeRect = probe?.getBoundingClientRect();
        return {
          count: heroes.length,
          heroCell: cell?.dataset.teHeroCell,
          caption: hero?.dataset.teCaption,
          border: cell ? getComputedStyle(cell).borderBottomColor : null,
          childBorder: child ? getComputedStyle(child).borderBottomColor : null,
          afterBand: after?.height,
          bandSize: heroStyle?.backgroundSize,
          bandPosition: heroStyle?.backgroundPosition,
          paddingTop: heroStyle?.paddingTop,
          paddingBottom: heroStyle?.paddingBottom,
          contentOverflows:
            heroRect && probeRect
              ? probeRect.right - (heroRect.right - Number.parseFloat(heroStyle.paddingRight)) > 1
              : null,
        };
      });
      expect('焦点帖只有一条（回复不被误标）', heroState.count, 1);
      expect('焦点帖所在的单元格被标记', heroState.heroCell, '1');
      expect('焦点帖不再写内容语义分类（短帖大字号已移除）', heroState.caption, undefined);
      expect('焦点帖下边界线被去掉（改用结构色带分隔）', heroState.border, 'rgba(0, 0, 0, 0)');
      expect('焦点帖子层那条分隔线也被去掉', heroState.childBorder, 'rgba(0, 0, 0, 0)');
      expect('Hero 结尾色带由 article 背景画（100% × 8px）', heroState.bandSize, '100% 8px');
      expect(
        'Hero 色带贴在底部（bottom left）',
        /^(0px|0%)\s+100%$/.test(String(heroState.bandPosition)),
        true,
      );
      expect('Hero 不再有负 margin 的 ::after 色带', heroState.afterBand, 'auto');
      expect('焦点帖上内边距比回复松（20px）', heroState.paddingTop, '20px');
      expect('焦点帖下内边距 = 间距 20 + 色带 8', heroState.paddingBottom, '28px');
      expect('焦点帖内容不超出内容盒（色带不再撑宽内容、右侧不被裁）', heroState.contentOverflows, false);
    }
  } finally {
    await context.close();
  }
}

run()
  .catch((error) => {
    console.error('[e2e] 失败：', error?.message ?? error);
    results.push({ name: '脚本运行（无异常）', actual: error?.message, wanted: '无异常', ok: false });
  })
  .finally(() => {
    let failed = 0;
    for (const r of results) {
      if (!r.ok) failed += 1;
      console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  →  实际=${String(r.actual)}`);
    }
    console.log(failed === 0 ? `\n真机 E2E 全部通过（${results.length} 项）` : `\n${failed} 项失败`);
    process.exit(failed === 0 ? 0 : 1);
  });

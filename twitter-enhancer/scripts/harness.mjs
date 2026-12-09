import { readFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';

export const script = readFileSync(new URL('../dist/twitter-enhancer.user.js', import.meta.url), 'utf8');

const VIEWPORT_WIDTH = 1440;

const rect = (left, right, top, bottom) => ({
  left,
  right,
  top,
  bottom,
  width: right - left,
  height: bottom - top,
});
const GEOMETRY = {
  logo: rect(12, 62, 8, 58),
  nav: rect(0, 275, 0, 600),
  logoRow: rect(0, 275, 0, 50),
  primaryLeft: 363,
  primaryNativeWidth: 600,
  sidebar: rect(993, 1343, 0, 100),
  sidebarReservedMargin: 70,
  rowWidth: 1050,
  grokDrawer: rect(910, 1260, 586, 641),
  grokDrawerHeader: rect(1205, 1260, 586, 641),
};

export const HTML = `<!doctype html><html><head></head><body>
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
      <div style="width:100%">
        <div id="timeline" style="max-width:600px">
          <div data-testid="cellInnerDiv">
            <div id="tweet" style="width:600px">tweet body</div>
          </div>
          <div id="avatar" style="width:48px">avatar</div>
        </div>
      </div>
    </div>
    <div data-testid="sidebarColumn">
      <form role="search"><input data-testid="SearchBox_Search_Input" /></form>
    </div>
  </div>
</body></html>`;

export const results = [];

export const expect = (name, actual, wanted) => {
  results.push({ name, actual, wanted, ok: Object.is(actual, wanted) });
};

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const budgetOf = (window) => Number(window.document.documentElement.dataset.teMediaBudget);

export function createWindow(html = HTML, url = 'https://x.com/home') {
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => console.error('[jsdom]', e.message));
  const dom = new JSDOM(html, {
    runScripts: 'outside-only',
    pretendToBeVisual: true,
    url,
    virtualConsole,
  });
  const { window } = dom;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: VIEWPORT_WIDTH });
  Object.defineProperty(window.HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get() {
      const w = this.getAttribute?.('data-w');
      return w ? Number(w) : 0;
    },
  });
  Object.defineProperty(window.HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get() {
      const h = this.getAttribute?.('data-h');
      return h ? Number(h) : 0;
    },
  });
  Object.defineProperty(window.HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get() {
      const forced = this.getAttribute?.('data-w');
      if (forced) return Number(forced);
      return this.getAttribute('data-testid') === 'primaryColumn' ? 980 : 0;
    },
  });
  Object.defineProperty(window.Element.prototype, 'getBoundingClientRect', {
    configurable: true,
    value() {
      if (this.matches?.('a[aria-label="X"]')) return GEOMETRY.logo;
      if (this.matches?.('nav[aria-label="Primary"]')) return GEOMETRY.nav;
      if (this.matches?.('#logoRow')) return GEOMETRY.logoRow;
      if (this.matches?.('[data-testid="primaryColumn"]')) {
        const width = Number(this.getAttribute('data-w') ?? GEOMETRY.primaryNativeWidth);
        return rect(GEOMETRY.primaryLeft, GEOMETRY.primaryLeft + width, 0, 100);
      }
      if (this.matches?.('[data-testid="sidebarColumn"]')) return GEOMETRY.sidebar;
      if (this.matches?.('[data-testid="GrokDrawer"]')) return GEOMETRY.grokDrawer;
      if (this.matches?.('[data-testid="GrokDrawerHeader"]')) return GEOMETRY.grokDrawerHeader;
      return rect(0, 0, 0, 0);
    },
  });
  for (const primary of window.document.querySelectorAll('[data-testid="primaryColumn"]')) {
    const row = primary.parentElement;
    if (row && !row.hasAttribute('data-w')) row.setAttribute('data-w', String(GEOMETRY.rowWidth));
  }
  for (const sidebar of window.document.querySelectorAll('[data-testid="sidebarColumn"]')) {
    sidebar.style.marginRight = `${GEOMETRY.sidebarReservedMargin}px`;
  }
  return window;
}

export const press = (window, code) =>
  window.dispatchEvent(
    new window.KeyboardEvent('keydown', { code, altKey: true, bubbles: true, cancelable: true }),
  );

export const openSettings = (window) => {
  const overlay = window.document.querySelector('.te-settings-overlay');
  if (overlay?.getAttribute('data-te-settings-open') !== 'true') {
    window.document.querySelector('.te-settings-fab').click();
  }
  return overlay;
};

export const toggleSetting = (window, id) => {
  openSettings(window);
  const toggle = window.document.querySelector(
    `.te-settings-row[data-te-setting="${id}"] .te-settings-switch`,
  );
  toggle.click();
  return toggle;
};

export const settingState = (window, id) =>
  window.document
    .querySelector(`.te-settings-row[data-te-setting="${id}"] .te-settings-switch`)
    ?.getAttribute('aria-checked');

export const setRange = (window, id, value) => {
  openSettings(window);
  const input = window.document.querySelector(
    `.te-settings-row[data-te-setting="${id}"] .te-settings-range-input`,
  );
  input.value = String(value);
  input.dispatchEvent(new window.Event('input', { bubbles: true }));
  return input;
};

export const rangeState = (window, id) =>
  window.document.querySelector(`.te-settings-row[data-te-setting="${id}"]`)?.dataset.teSettingState;

export function report() {
  let failed = 0;
  for (const r of results) {
    if (!r.ok) failed += 1;
    console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  →  实际=${String(r.actual)}`);
  }
  console.log(failed === 0 ? `\n全部通过（${results.length} 项）` : `\n${failed} 项失败`);
  process.exit(failed === 0 ? 0 : 1);
}

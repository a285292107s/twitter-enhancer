import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import monkey from 'vite-plugin-monkey';

const RAW_DIST =
  'https://raw.githubusercontent.com/a285292107s/twitter-enhancer/master/twitter-enhancer/dist/twitter-enhancer.user.js';
const REPO_URL = 'https://github.com/a285292107s/twitter-enhancer';

function readIcon(): string {
  const fromConfig = resolve(dirname(fileURLToPath(import.meta.url)), 'assets/icon.svg');
  const file = existsSync(fromConfig) ? fromConfig : resolve(process.cwd(), 'assets/icon.svg');
  const svg = readFileSync(file, 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/>\s+</g, '><')
    .trim();
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

export default defineConfig({
  build: { cssTarget: 'chrome100' },
  plugins: [
    monkey({
      entry: 'src/main.ts',
      userscript: {
        name: 'Twitter / X 页面优化',
        namespace: 'twitter-enhancer',
        version: '0.0.13',
        description:
          '推特（X）网页体验优化：宽时间线 / 媒体高度钳制与单图等比 / 内容列排版（版心、焦点帖、轮播序号）/ 轮播悬停滚动 / 左栏导航项逐项隐藏 / 右侧栏显隐，开关在页内右下角设置面板',
        author: 'twitter-enhancer',
        icon: readIcon(),
        license: 'MIT',
        updateURL: RAW_DIST,
        downloadURL: RAW_DIST,
        supportURL: `${REPO_URL}/issues`,
        homepageURL: REPO_URL,
        match: [
          'https://x.com/*',
          'https://www.x.com/*',
          'https://twitter.com/*',
          'https://www.twitter.com/*',
          'https://mobile.twitter.com/*',
        ],
        'run-at': 'document-start',
        grant: ['GM_addStyle', 'GM_getValue', 'GM_setValue'],
        noframes: true,
      },
    }),
  ],
});

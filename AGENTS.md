# AGENTS.md

**twitter-enhancer**：优化 x.com 网页体验的油猴脚本（Vite + vite-plugin-monkey + TS）。
源码 `twitter-enhancer/src/`，产物 `twitter-enhancer/dist/twitter-enhancer.user.js`，包管理器 **npm**（图标 / 私信 / 媒体高度 / 内容列排版 / 主题令牌）。

## 红线

- 改代码后必须 `cd twitter-enhancer && npm run verify` 全绿（`tsc` + 构建 + jsdom 回归），
  新增功能同时在 `scripts/verify.mjs` 补断言 —— 细节见 `twitter-enhancer/docs/development.md`。
- **浏览器操作一律走本地 playwright-cli 的 headless 独立环境，绝不碰用户自己的浏览器。**
  kimi-webbridge 只允许两种情况：一次性 cookie 迁移；用户明确要求看"当前正在浏览的页面"。
  完整规则与登录态维护见 `twitter-enhancer/docs/browser-automation.md`。
- 不要硬编码 X 的哈希 class（`css-xxxx`）；选择器锚定 `data-testid` 等稳定属性。
- 开关一律登记进页内设置面板（`registerSetting`），**不要**往油猴菜单挂（`grant` 里已无
  `GM_registerMenuCommand`）；状态经 `lib/store` 双写。
- **`twitter-enhancer/src/`、`twitter-enhancer/scripts/` 与 `twitter-enhancer/vite.config.ts`
  里不写注释**；知识进 `twitter-enhancer/docs/`，位置按 `twitter-enhancer/docs/INDEX.md` 选（判据见下节）。
- `browser-profiles/`、`auth*.json`、`.workbuddy/`、`.agents/` 永不提交。

## 注释与文档

注释是「失败」的信号，代码本身应该能自解释。解释性文字一律不进 `twitter-enhancer/src/`、
`twitter-enhancer/scripts/` 与 `twitter-enhancer/vite.config.ts`——代码里一句注释都不写，没有例外，
文件头、字段说明、「为什么这么写」的那一句都不留。理想的代码像一篇结构清晰的文章，靠精准的命名
（变量、函数、类名）与结构直接说清「做什么」和「为什么」，读者不需要旁白。一段逻辑要靠注释才读得懂，
说明表达力不足：先改代码本身——换名字、拆函数、把约束写进类型或断言——而不是用注释打补丁。
编译器 / 构建指令（`/// <reference>`、`// @ts-*`、`/* @__PURE__ */`）不是说明文字，保留。

注释是「谎言」的温床，维护成本极高。代码一直被修改，注释却常常被忘在原地；一条过时、甚至与逻辑
相悖的注释，危害大于没有注释，因为它会主动误导后来的维护者。代码本身的逻辑才是唯一不会说谎的
真相来源，所以宁可让代码自己说话。

有代码无法解释的决定，写进对应的领域文档。判据是「删掉这句说明，只看代码会不会做错事」——外部世界
的事实（X 的 DOM / 路由行为、脚本管理器契约、构建工具行为）、违反后不报错只是悄悄错的不变量、
非直觉取舍的理由、改 A 必须改 B 的跨文件耦合。放哪一份按 `twitter-enhancer/docs/INDEX.md` 选：
口径与不变量进 `architecture.md` 的「不变量」，架构取舍进 `architecture.md` / `design-notes.md` /
`content-column-design.md`，难逆转的决定进 `docs/adr/`，踩过的坑进 `docs/LESSONS.md`。
同一条规则只写一处，别处引用、不复述。

新增或改动这些记录后，当次回复里告诉维护者记了什么。一两句说清：动了哪份文件、记了什么、
为什么代码里放不下。别让记录悄悄沉进仓库。

## 按需阅读

读哪份文档按 [`twitter-enhancer/docs/INDEX.md`](twitter-enhancer/docs/INDEX.md) 选。

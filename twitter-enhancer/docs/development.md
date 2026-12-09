# 开发与门禁

## 命令

在 `twitter-enhancer/` 下执行：

| 命令 | 作用 |
| --- | --- |
| `npm run verify` | **交付前必跑**：`tsc` + `vite build` + jsdom 回归 `scripts/verify.mjs`，全绿才算完成 |
| `npm run build` | 只构建（`tsc && vite build`） |
| `npm run dev` | `vite build --watch`，只重建 dist 产物 |
| `npm run e2e:real` | 真机几何 E2E，见 [browser-automation.md](./browser-automation.md) |
| `scripts/e2e-scheduled.ps1` | 计划任务调用的包装（verify + e2e + 日志与失败标记），同一文档 |
| `node scripts/audit-subscriptions.mjs` | 逐条摘掉事件订阅、看门禁是否变红（回答「这条接线被测到了吗」，见下「夹具的已知边界」） |

`node scripts/verify.mjs` 单独跑时读的是**现有的 `dist` 产物**（`scripts/harness.mjs` 启动时一次性
读入），不是源码 —— 改完 `src/` 必须先 build 再跑它，否则测的是旧产物。`audit-subscriptions.mjs`
因此先 `npm run build` 再跑 verify。

## 新增 / 修改一个功能

1. 在 `src/features/` 下建模块，导出 `enableXxx()`；共享工具放 `src/lib/`。
   先看 `src/lib/` 里有没有能用的地基（下表），别自己再造一遍：

   | 要干的事 | 用哪个 |
   | --- | --- |
   | 判断「现在在哪一页」（Home / Profile / Status / Chat …） | `lib/page.ts` 的 `currentPageKind()` / `onPageKindChanged()` / `pagePathChanged()` |
   | 等 X 的某个元素出现（路由切走就放弃） | `lib/wait-for.ts` 的 `waitFor` / `waitForElement`（**必须给 `stopIf: pagePathChanged(path)`**） |
   | 观察具体节点（属性变化 / ResizeObserver） | 自己 `new` 并管好生命周期；**目标可能被 X 替换时必须能重新绑定**（三个现成形态：`media-cap` 的宿主 RO、`unlock-width` 的列容器 RO、`settings-panel` 的抽屉 RO） |
   | 知道时间线出现 / 被整层替换（标签页切换） | `lib/timeline.ts` 的 `onTimelineChanged()` |
   | 要一个 X 的选择器 | `lib/selectors.ts` 登记后引用，**不要**在功能里写字面量 |
   | 加一个可持久化的开关 | `lib/toggle.ts` 的 `createToggle()`（面板行 / 存储 / 首帧渲染 / 广播一起包掉） |
   | 加一个可调的**数值**（滑条） | `lib/range.ts` 的 `createRange()`（同一条协议的数值版；面板行、区间与读数都从这里来，见 [architecture.md](./architecture.md)「本项目自己长出来的三块地基」） |
   | 读另一个功能的门控状态（宽列是否生效、右栏是否被隐藏） | `lib/gate.ts`；**不要**自己读写 `html[data-te-*]` 字面量 |
   | 把一批 DOM 变更引起的测量 / 写样式推迟到下一帧 | `lib/frame-work.ts` 的 `createFrameQueue()`（同帧合并 + 无 rAF 时的回退） |
   | 取值来自 CONFIG 的 CSS 规则 | `lib/style-sheet.ts` 的 `createStyleSheet()`（判据见 architecture.md「样式放在哪」） |
2. 可调数值加进 `src/config.ts`（**不要**散落在功能文件里写魔数 —— 门槛值也算，
   例如「主列宽到多少才算宽列真的生效」在 `CONFIG.media.minActiveColumnWidth`）。
3. 在 `src/features/index.ts` 登记。`settings-panel` 必须排最后 —— 各功能先把开关登记进
   设置注册表，面板首帧渲染才是完整列表。**不要在 `features/index.ts` 上加 `enabled` 字段**：
   开关的唯一真相在设置注册表（页内面板），上面再挂一个就是第二份；更坏的是它很**诱人** ——
   下一个人会以为改这里是「关掉某个功能」的正路，实际上没有任何路径会写它。
4. 开关走 `src/lib/toggle.ts` 的 `createToggle()`：它把「默认值 → 首帧渲染 → 面板登记 →
   异步读取存储覆盖 → 写盘 → 广播面板刷新」包成一条协议，功能只提供一个 `apply(值)`。
   存储仍走 `src/lib/store.ts`（GM + localStorage 双写，key 前缀 `twitter-enhancer:`，
   key 默认等于开关 id）。**不要**再手写 `registerSetting` + `readFlag` 那一套 ——
   七个开关各抄一遍时，「协议」只存在于七份副本里（见 [architecture.md](./architecture.md)
   「本项目自己长出来的三块地基」的 `lib/toggle.ts` 一行）。
   **构造期会同步跑一次 `apply`**（它就是首屏的首次布局 / 首次对账），由此有三条硬约束：
   1. `apply` 里**不能读 `createToggle` 的返回值** —— 那一刻句柄还没赋值（`const` 的 TDZ），
      读它会抛错。各模块因此用 `let wide = CONFIG.timelineWide` 这类镜像变量，`apply` 只写镜像。
   2. `createToggle` 必须排在事件订阅**之前**：首屏要有正确的几何，不能等异步存储 / 等事件
      （`media-cap` 的「首帧对账」就是这一步）。
   3. 注册顺序就是设置面板里的行序（例如 `media-cap` 要排在 `media-fit` 前、`carousel-hover`
      排在速度滑条前），不要随手调换。
   **数值**设置项（面板上的滑条）走 `src/lib/range.ts` 的 `createRange()`，同一条协议的数值版：
   它多给面板三样东西（最小值 / 最大值 / 步进）与一个读数 `format(值)` ——
   面板不抄第二份区间，`config.ts` 改了区间滑条就跟着变。
5. 在 `scripts/verify.mjs` 补断言。夹具在 `scripts/harness.mjs`（jsdom 布局补偿的桩、实测几何、
   会话辅助、结果收集与输出），场景按 `expect` 的**断言文案**定位（断言消息本身就是一句话场景
   描述）—— 不再用「实例N」编号：编号会随插入重排，文案才是稳定地址；顺序仍是固定的
   （见下「场景之间的顺序耦合」）。
   新开关要做两件事：加进 `EXPECTED_SETTINGS`（那是**词汇表回归锁**，只在设置项集合真的变了时
   才动），以及别的都不用做 —— 「面板的每一行都由设置注册表推导」与「每一行的控件都能改值并复位」
   两条属性断言会自动覆盖它（注册表经 `__twitterEnhancer.settings()` 读出来，连控件类型 `kind`
   一起给；门禁按 kind 分支驱动，不抄第二份清单）。
   **动态登记的设置项**（左栏每个 tab 一行，见 features/nav-tabs.ts）不必进 `EXPECTED_SETTINGS` ——
   那份词汇表锁的是**静态**集合；动态项的发现规则由它自己的场景断言
   （「左栏导航项逐项隐藏」）钉住：注册出哪几行、slug 怎么派生、标记落在哪一行。
   门禁里的设置操作一律**驱动真实 UI**（点 FAB、点开关），数值行必须派发 `input`
   （面板监听的就是 `input`，见 [design-notes.md](./design-notes.md)「设置面板」）。改成 `change`
   或直接调功能内部的 `apply`，就绕过了「UI 接线」这一层测试。
   排版类功能另要满足「不搬节点」契约（拓扑签名 + 元素数量在跑脚本前后一致），
   该段带反向对照，若功能没生效会报失败而不是静默通过。
   注意它的射程：只对「改变推文内部拓扑」的改法有牙齿（那种改法必然让签名变化）；
   若新排版只在特定条件下才动节点，要把它自己的条件复现进这个夹具。
6. 改完跑 `npm run verify`；涉及真实布局几何的改动再跑 `npm run e2e:real`。

## 验证出口（`window.__twitterEnhancer`）

jsdom 回归跑的是打包后的 IIFE，没有模块导出 —— 纯逻辑（页面类型分类的十几条分支、
`waitFor` 的 `stopIf` 语义）只能靠 DOM 副作用间接观察，分支覆盖不到。因此 `main.ts` 把一组
**只读纯函数**挂在 `window.__twitterEnhancer` 上（`classifyPath` / `currentPageKind` /
`isTimelinePage` / `getTimelineRoot` / `settings`（设置项 id + 分组 + 控件类型）/ `waitFor` /
`waitForElement`），门禁直接断言它们。

`settings` 是给「面板是设置注册表的纯函数」那条属性断言用的：没有它，门禁只能自己抄一份
开关清单，那份副本会随每次新增开关过期 —— 于是「面板漏渲染了某个开关」反而测不出来。
给出 `kind`（布尔开关 / 数值滑条）是为了让门禁**按控件类型**驱动每一行，而不是假定
「每一行都有一个 switch」。

**生效值写进 `html` 的 `data-te-*`，让门禁读结果、不复算公式**：`teMediaBudget`（媒体预算）、
`teCarouselSpeed`（悬停速度）、`teTimelineWidth`（主列目标宽）都这么出来；页面类型与时间线状态
则走 `data-te-page` / `data-te-timeline-state`。新增「设置项影响几何 / 速度」的功能时照此写一个
出口 —— 公式在 `src`、断言在 `scripts`，两处各算一遍必然漂。

设置面板另外把每行状态写在 `data-te-setting` 的 `data-te-setting-state` 上（开关 `on` / `off`，
数值行写当前值）—— 那是 jsdom 门禁的锚点；CSS **不**读它（开关视觉走 `aria-checked`）。

新增字段前先读这条约束：**只能挂无副作用的查询函数，绝不挂开关或写入口** ——
脚本的行为入口只有「页内设置面板 + 快捷键」两条，不能因为这个出口多出第三条。

## 夹具的已知边界

真机 E2E 侧的时序与断言写法不在这里，见 [browser-automation.md](./browser-automation.md)「真机 E2E」。

### jsdom 夹具的机制

- **布局全靠原型桩**：jsdom 没有布局引擎，而脚本大量依赖 `offsetWidth` / `offsetHeight` /
  `clientWidth` / `getBoundingClientRect`。夹具按需给值：元素带 `data-w` / `data-h` 就返回它，
  否则 offset 为 0；`clientWidth` 对 `primaryColumn` 固定 980、其余 0。新增场景可以就地用
  `data-w` / `data-h` 覆盖，但**不要往 `GEOMETRY` / 默认 HTML 里加场景常量** —— 一改，
  几十个场景的基准同时漂。
- **视口宽度必须 1440**（高度沿用 jsdom 默认 768）：jsdom 默认宽度 1024 低于脚本的 1095 断点，
  宽列会直接走「不放大」分支 —— 用默认值测到的是另一条分支，断言看着通过、覆盖的是错的逻辑。
- **有意不与 `e2e-real.mjs` 共用几何**：harness 是桩（允许与真机漂移），e2e-real 是真机测量
  （事实来源）。共用会把「桩过时」和「X 改版」变成同一个故障，排查时分不清是谁变了。
- **CSS 断言读构建后的 CSS 文本，不走 CSSOM**（jsdom 的解析器会丢部分规则）；每个 CSS 文件
  是一个 `<style>`，必须把所有 `head style` 拼起来看 —— 只读第一份会漏 `theme.css` /
  `content-column.css`，那几条断言就退化成永远通过的空断言。
- **规则类断言必须同时查声明**（块数、`max-width`、`!important`）：只查选择器会让「规则里忘写
  声明 / 忘写 `!important`」静默通过。
- **静态规则的选择器从构建产物里读**（夹具用同一份）。读不到时兜 `[]`，不能把空串交给
  `querySelectorAll` —— 空选择器抛 `DOMException`，整轮门禁会崩，反而看不到哪条红。
- **拓扑签名只取结构（祖先链 + tag/class），不取属性值**：否则脚本每写一个内联样式 /
  `data-te-*` 都会让「没搬节点」的断言假红。
- **`GM_registerMenuCommand` 的 mock 必须留在夹具里**（即使它永远不该被调用）：删了，
  「开关搬回油猴菜单」这类回归就测不出来 —— 它看起来像死代码，正是下一次「清理」的目标。
- **主题链路是唯一能用 jsdom 端到端测的观察器接线**（jsdom 的 `MutationObserver` 是真的）：
  测它才不会让「X 切主题后脚本静默不跟」无人拦。
- **轮播的 `scrollLeft` 桩是场景专用、故意不上收 harness**（harness 的 `offsetWidth` /
  `clientWidth` 桩是全局的）：jsdom 没有滚动引擎，`scrollLeft` 恒 0，不装桩「每帧推进多少」
  不可观测。LTR 从 0 推到「内容宽 − 视口宽」，RTL 往负方向。
- **nav 夹具的六个子节点是有意覆盖四种身份路径**（testid / 无 testid 靠 href / 非
  `AppTabBar_` 前缀 / `<button>`）：改夹具结构 = 改 `EXPECTED_SETTINGS` 的 nav 行，两处一起改。
- **夹具里的 sleep 对应 `dom-watch` 的 120ms 节流 + 帧任务 + 媒体对账去抖**：改那些常量必须
  同步改等待值；等待多给一点就变成「偶发通过」—— 静默退化。
- **图标断言剥掉 SVG 注释后逐 `<rect>` 比对**（属性顺序 / 写法不一致也算红），并配「两边都空」
  的防空转守卫。
- **左栏「隐藏」场景的行 `min-width` 断言是 800px，真机是 980**：jsdom 无布局引擎，右栏
  `getClientRects()` 为空、占位按 0 计，夹具里等于「目标宽本身」。两个数字同时出现，只有这条
  能解释它们不矛盾 —— 别把夹具「修正」成 980。
- **设置按钮 `bottom: 194px` 是推导值**：jsdom 视口 768 + harness 的 Grok 抽屉桩（y=586）+ gap 12；
  改桩或改窗口尺寸必须同步改断言。

### 事件接线的门禁覆盖现状（2026-09-15 实测，2026-10-19 复核条数）

`node scripts/audit-subscriptions.mjs` 会逐条摘掉一个事件订阅、跑门禁，回答
「摘掉它，门禁还红不红」。**23 个订阅点里只有 2 条被 jsdom 门禁覆盖**：
`media-cap` 的 `te:layout`（连带 5 项失败，首要断言「媒体回落到预算内自动解锁」）
与媒体 `load` 捕获（2 项失败，「宿主 A 图片回落预算内后解锁」）。
（2026-09-15 那次是 26 个订阅点；`tweet-ui.ts` 的 3 条随功能移除已删，sidebar 原先的
`DOMContentLoaded` 订阅换成了 `onDomChanged`。）

也就是说：**其余接线（路由 / 页面类型 / 时间线整层替换 / resize / visibilitychange /
DOMContentLoaded / window load / fonts.ready）在 jsdom 里没有任何测试会在它被删掉或写坏时变红。**
（表里的片段清单是那时的快照；片段找不到 / 不唯一 / 文件不存在时脚本会报 `SKIP`，不会静默。
快照之后新增的接线性状：
`carousel-hover` 的两条 document 委托（`mouseover` / `mouseout`）由门禁的「轮播悬停滚动」场景覆盖；
`nav-tabs` 的 `onDomChanged`（X 重渲染后补打标记）由「左栏导航项逐项隐藏」场景覆盖；
它另外三条（`DOMContentLoaded` / `load` / `onRouteChanged`）仍然只有真机 E2E 看得见。）
它们**不是多余的** —— 多数走的是真实浏览器里才有的路径（tab 切换、视口变化、字体就绪、回前台、SPA 导航），
jsdom 根本走不到。绿的含义是**未覆盖**，不是不需要。三条结论：

- **不要因为「摘掉它门禁还是绿的」就删订阅** —— 那是把「没测到」当成「不需要」；
- 这些路径的第二个检测器是真机 E2E；`scripts/e2e-scheduled.ps1` + 计划任务让它定时跑起来
  （见 [browser-automation.md](./browser-automation.md)「定时漂移探测」）；
- 想给某条接线补覆盖：先用这个脚本确认它当前是否已被覆盖，再决定补断言还是删掉它。

### audit 脚本的契约与判定

- **它要求工作树干净**：实验补丁是用 `git checkout -- <文件>` 还原的，树脏就直接拒绝并 `exit 2`。
  中断（Ctrl-C / 超时）可能留下 `if (false)` 补丁 —— `git status` 可见，`git checkout -- src/features`
  即可还原。
- **实验按片段定位，不用行号**：`lines.findIndex((line) => line.includes(needle))`。片段找不到、
  同一片段出现不止一处、文件不存在，都报 `SKIP` 并打印 —— 不静默，也不猜是哪一行。
  片段必须**唯一到「接线那一行」**：像 `onRouteChanged` 会同时命中 import 行，所以表里用的是
  `onRouteChanged(applySidebarGap)` 这类带回调的片段。
- **判定有四种**：`RED` = 被门禁覆盖（第一个 FAIL 的断言名就是它的保护场景）；`GREEN` = 未覆盖；
  `TSC` = 补丁把构建弄坏（单独归类，**不计入**覆盖结论）；`SKIP` = 定位失败。
  别把 `TSC` / `SKIP` 读成绿或红。结果 JSON 落在临时目录 `twitter-enhancer-audit-result.json`。

### 「瞬态」只能靠逐帧记录抓（2026-10-14）

`waitForFunction` 这类「等条件成立」的断言**看不见中间态**：内容先以 X 原生 600px 画一帧、
随后被拉伸到 978px，对「等宽 > 900 成立」来说完全透明 —— 用户报告的
「点开一个用户的主页，先按默认宽度、随后才被拉伸」正是这样漏了很久。

真机 E2E 因此在 init 脚本里装了一个常开的**逐帧记录器**（`window.__teContentFrames`，
rAF 回调里读内容宽 = 本帧将要绘制的状态，只在变化时落一条），并在进个人主页的两条路径
（SPA 点击 / 冷加载）上断言「有内容的帧一律不得落在原生窄宽一带」。
加宽列 / 布局相关的瞬态修复时照这个模式做，别用 `waitForFunction` 兜。

### 场景之间的顺序耦合

`scripts/verify.mjs` 的场景之间**有顺序耦合**：末尾几段读的是前面建出来的 window
（「按 CONFIG 拼装的样式表」那段读第一个窗口），另有若干共享的 HTML 夹具与辅助函数
（`inject` / `installFakeResizeObserver` / `structureSignature`）。所以它还不能按场景单独运行，
也不能把它们拆成互不依赖的文件 —— 拆之前要先解开这些耦合（把共享夹具提到夹具模块、
让每段自己建窗口），那是一件独立的事，不是顺手能做的重构。

## 迭代与分发

### 本地迭代

**不要用 vite-plugin-monkey 的 dev 模式**（裸 `vite` / `vite dev`，或预览页里那个 `server:` 开头的
"安装"按钮）：它把 `<script type="module" src="http://127.0.0.1:5173/__vite-plugin-monkey.entry.js">`
注入页面，而 x.com 的 CSP 不含 localhost，注入被浏览器直接拦掉 —— 页面上等于没加载脚本，
控制台只剩一条 CSP violation。本地迭代就是 `npm run dev`（只重建 dist）→ 把
`dist/twitter-enhancer.user.js` 重新导入脚本管理器（手动一步，无 HMR）。

### 构建配置（`vite.config.ts`）

- `build.cssTarget: 'chrome100'` 是**功能性的**：它让构建保留 `min-width` 写法、不压成
  `(width >= …)` 这类新语法，旧浏览器 / 脚本管理器内核才认。改它会悄悄换掉输出语法 ——
  旧环境失效但不报错。
- 图标源 SVG 由 `readIcon()` 读取：Vite 打包后 `import.meta.url` 仍指向项目内同目录，
  `process.cwd()` 是「从别处用 `--config` 指过来」的兜底；两者都找不到时 `readFileSync` 直接报错。

### 发版

产物头部声明了固定的更新源：`@updateURL` 与 `@downloadURL` 都指向 README「安装」一节的 raw 直链
（值在 `vite.config.ts` 顶部的 `RAW_DIST`，与 README 是同一份地址）。所以「用户当初从哪装的」
不再决定他从哪拿新版；但**判不判有新版本仍然只看 `vite.config.ts` 的 `version`** ——
推了代码不 bump 它，所有人都会看到「无可用更新」。

| 用户怎么装的 | 新版本怎么到手 | 要 bump `version` 吗 |
| --- | --- | --- |
| 本机（脚本猫同步本地 dist） | 重新构建即同步，刷新生效 | 不用（本地同步不看版本号） |
| 从 README 的 raw 地址在线安装 | 管理器按间隔回 `@updateURL` 取 | **要** |
| 手动粘贴 / 下载文件安装 | 管理器**可能**照 `@updateURL` 检查 —— 这一格没实测过，没把握就按第 4 步自己验 | **要** |

在线发版四步：

1. 改 `vite.config.ts` 的 `version`（产物头部与它同源，改一处就够）；
2. `npm run verify`；
3. `src/` / `vite.config.ts` / 重建后的 `dist/twitter-enhancer.user.js` **一起**提交 ——
   产物不入库，raw 地址就拿不到新文件；
4. push 后回读一次线上头部，确认 CDN 换掉了旧文件（另有几分钟缓存，还是旧号就等会儿再看）：

   ```powershell
   $u = 'https://raw.githubusercontent.com/a285292107s/twitter-enhancer/master/twitter-enhancer/dist/twitter-enhancer.user.js'
   (Invoke-RestMethod $u) -split "`n" | Select-String '@version|@updateURL'
   ```

到手时机不受我们控制：轮询间隔在用户的脚本管理器里（篡改猴默认约一天），不存在"推送即达"。
想确认在线那条链路真的通，用装着的管理器点一次「检查更新」比读文档可靠。

改 `RAW_DIST` / `REPO_URL`（换仓库名或挪产物路径）要三处一起动：`vite.config.ts`、README 的
安装地址、以及已安装用户手里的旧 `@updateURL`。最后这处改不到，只能过渡一版：把带**新**地址的
产物继续发布在**旧**地址上并 bump 版本，用户从旧地址拿到这一版之后，管理器才认新地址。

元数据：`grant` 由 `vite.config.ts` 声明（当前 `GM_addStyle` / `GM_getValue` / `GM_setValue`），
新增 `GM_*` 能力要同步改这里。`license: 'MIT'` 必须跟产物走 —— 用户拿到的是一份 `.user.js`
而不是仓库，再分发时头部这条就是许可依据。`description` 是用户在脚本管理器列表里看到的
**全部**说明，功能集变了要同步改（文案与功能漂移没有任何编译 / 测试锁）。

## 什么时候要读别的文档

按 [INDEX.md](./INDEX.md) 选 —— 那是唯一的文档路由表，本文不再维护第二份清单。

## 硬编码来源

新增选择器优先用 `data-testid`，其次是稳定 `aria-*` / `role`；绝不用 `css-xxxx` 这类哈希 class
（X 每次发版都换）。稳定锚点统一登记在 `src/lib/selectors.ts`，功能模块里只写引用。
任何从真机量出来的数值（宽度、间距、时长）都要带着「实测 + 日期」写进文档 ——
尺寸 / 外观类进 `docs/design-notes.md`，内容列排版类进 `docs/content-column-design.md`，
机制与不变量进 `docs/architecture.md`。代码里没有注释，别只留在对话里，
也别指望在代码旁边能找到出处。

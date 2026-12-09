# 浏览器自动化

本项目所有浏览器验证都在**本地 playwright-cli 的独立环境**里做。铁律只有一句：
**不要用 kimi-webbridge 或用户自己的浏览器做自动化。**

## 为什么

早期用 kimi-webbridge 驱动用户的主 Chrome：打开 / 滚动标签会**抢用户控制权**；后台标签页还会被
浏览器冻结（rAF 全停、定时器被压到 1s 甚至 1/min），长循环探测必然超时、结论不可信。

## 独立环境（已就绪，勿重建）

- CLI：全局 `playwright-cli`（`npx --no-install playwright cli` 亦可用）。
- 持久会话：**`x-te`**，`user-data-dir = browser-profiles/x-te`（仓库根，已 gitignore，含登录态）。
- headless 运行（`list` 显示 `headed: false`），不抢焦点；内核已在本地缓存。

以下命令都在**仓库根**执行，会话名恒为 `x-te`：

```powershell
# 打开（复用持久登录态；已开着会直接复用）
playwright-cli -s=x-te open https://x.com --persistent --profile="$PWD\browser-profiles\x-te"
# 导航 / 读页面 / 执行 JS
playwright-cli -s=x-te goto https://x.com/i/history/likes
playwright-cli -s=x-te --raw eval "document.title"
playwright-cli -s=x-te eval "JSON.stringify(...)"          # 大 JSON 用 --raw + 文件
playwright-cli -s=x-te snapshot
# 结束探测：关闭会话（保留 profile，登录态不丢）
playwright-cli -s=x-te close
# 查看会话 / 彻底删 profile
playwright-cli -s=x-te list
playwright-cli -s=x-te delete-data
```

> `open` 每次新起一个进程；`close` 后再 `open` 复用同一个 profile，登录态仍在。

**探测纪律**：单次 `eval` 批量收集 → 立刻还原页面样式 → 不搞长循环（超长 eval 会让 CLI 超时无响应）。
需要「前台真实行为」（登录、滚轮手感、窗口尺寸）时，先请用户把对应窗口切到前台再动手；窗口最小化时
`innerWidth=0`、几何全是 0，这时得出的结论无效。

## 真机 E2E（自动注入 dist 产物，替代手动探测几何）

`playwright-cli` 没有 addInitScript / 扩展通道，几何断言无法经它自动化。`scripts/e2e-real.mjs`
直接驱动全局 `@playwright/cli` 内置的 playwright 模块 + 缓存内核，headless 起独立持久 profile
`browser-profiles/x-te-e2e`（已 gitignore），用 addInitScript 在 document-start 时序**先注入
`scripts/e2e/gm-shim.js`（只补 `GM_addStyle`）再注入 dist 产物**，然后断言真实
布局几何：右栏隐藏时主列铺满内容区 980 / 左缘不动 / Alt+B 切换右栏 / 媒体钳制与解锁 /
home↔grok 切 tab 逐帧零布局变化 / 设置按钮落在 Grok 悬浮按钮正上方且弹窗开关真的改变布局。

```powershell
cd twitter-enhancer
npm run verify      # 先构建，本脚本读 dist 产物
npm run e2e:real
```

- 覆盖：真实布局引擎下的几何、与当前 X DOM 的结构兼容性、document-start 时序。
- **不覆盖真 `GM_*` 语义**：产物把每个 CSS import 编译成
  `if (typeof GM_addStyle === 'function') GM_addStyle(c)` —— 不补，宽列 / 主题 / 侧栏等整层样式
  都不会注入（硬依赖）；`GM_getValue` / `GM_setValue` 故意不补（编译成
  `typeof … != 'undefined' ? … : void 0`，未定义时 `store.gmAvailable()` 为 false，自动走
  localStorage 双写，与 jsdom 回归一致）。发布冒烟仍需人工装一次真 Tampermonkey。
- **gm-shim 自己也要处理 document-start**：`addInitScript` 在 document 刚创建时执行，
  `documentElement` / `head` 可能还没生成、style 无处可挂 —— 它先排队，根节点出现后由
  `MutationObserver` 补挂，避免 `appendChild(null)`。
- 浏览器铁律同 `x-te`。脚本依赖全局 `@playwright/cli` 与 `ms-playwright` 缓存内核，
  迁移机器时要改 `resolvePlaywright()` / `resolveExecutable()`（也可用 `TE_E2E_EXECUTABLE` 指定内核）。

### e2e 场景的已知边界（写用例前先读）

- **每轮开跑前清掉 `twitter-enhancer:` 前缀的键**：profile 是持久化的，上一轮 / 人工探测留下的
  开关值会让断言从非默认状态起跑；`readFlag` 异步回读还会把刚写好的默认值改掉，Alt+B 的奇偶整体错位。
- **冷启动要等首条 `cellInnerDiv` 真的出现**：2026-09-14 实测，主列挂载后还要约 **5s**；
  不等就注入会以「页面没有 cellInnerDiv」整轮失败。
- **主列挂载后额外等 800ms**：等 rAF 与 120ms `dom-watch` 批次收敛再开始布局测量；调小会偶发。
- **`data-te-media-budget` 可能还没写下来**：首屏时间线没有媒体时，它要等注入宿主走完一次帧任务；
  早读是 `undefined`，`Number(undefined)` 是 NaN，断言会拿 `'NaNpx'` 去比真实值（曾偶发红）。
- **Playwright 的鼠标事件只落在视口内**：夹具在折叠线以下时先 `scrollIntoView`、每次都重新取
  `boundingBox`；移到视口外不会产生任何事件，静默不生效。
- **合成推文缺 X 的包裹结构，宽度是收缩值**：与真推文同处一个 `cellInnerDiv` 时，真推文的操作栏
  实测只有 520px。所以版心要在清掉注入节点之后再量，并等重排稳定。
- **溢出必须「盒子对盒子」量**：不能用 `scrollHeight - clientHeight` —— 后者会把行内 `<img>`
  约 4px 的基线间隙算成溢出，而那段间隙由 X 自己 `overflow: hidden` 的媒体包裹裁掉
  （2026-09-14 实测：外层 8px 圆角 + `overflow: hidden`）。换回去会产生假溢出。
- **计算值的序列化随内核版本变**：`background-position` 在 `0% 100%` / `0px 100%` 之间摇摆，
  断言用正则同时接受两者（都表示「贴底左」）。
- **详情页链接必须取「纯」的 `/[user]/status/<digits>`**：媒体帖里第一个 `/status/` 链接常带
  `/photo/1`，用它导航会落到图片浮层，`location.pathname` 与焦点帖判据对不上（曾静默失败）。

## 定时漂移探测

`npm run verify` 跑的是**我们自己的 jsdom 夹具** —— X 改锚点、改包装层，它一条断言都不会红。
唯一能发现「X 改版 ⇒ 功能静默失效」的检测器是 `npm run e2e:real`（真实布局引擎 + 当前 DOM），
而它只在有人敲命令时才跑。`scripts/e2e-scheduled.ps1` 就是让它定时跑起来的那一层。

```powershell
# 注册（已完成，勿重复注册）：每周一 10:00；错过则在下次开机后补跑
$pwsh = (Get-Command pwsh).Source
$action   = New-ScheduledTaskAction -Execute $pwsh -Argument `
  '-NoProfile -ExecutionPolicy Bypass -File "C:\Users\28529\Desktop\油猴脚本-推特网页优化\twitter-enhancer\scripts\e2e-scheduled.ps1"'
$trigger  = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At 10:00
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'twitter-enhancer-e2e-drift' -Action $action -Trigger $trigger `
  -Settings $settings -Description 'twitter-enhancer：真实 x.com 上定期跑门禁，探测 X 改版导致的静默失效' `
  -Principal (New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited) -Force

# 立刻跑一次 / 看上次结果 / 卸载
Start-ScheduledTask -TaskName 'twitter-enhancer-e2e-drift'
Get-ScheduledTaskInfo -TaskName 'twitter-enhancer-e2e-drift'
Unregister-ScheduledTask -TaskName 'twitter-enhancer-e2e-drift' -Confirm:$false
```

- 日志与失败标记在 `browser-profiles/e2e-logs/`（已 gitignore，只留最近 20 份）。
  失败会写 `LAST-FAILURE.txt` —— **先看它，再翻当次日志**，不要只依赖计划任务历史。
- **退出码是给计划任务看的**：`0` = 全绿、`1` = 有失败；「上次运行结果」据此显示。
  脚本里只有 `exit 1` 这一处 —— 别指望它区分「哪一层红」，那要看日志。
- **归因**：脚本先 verify 再 e2e。verify 红 = 我们自己的代码 / 夹具坏了；
  verify 绿而 e2e 红 = X 漂移，或 `x-te-e2e` 的登录态过期（后者表现为大量几何为 0 / 出现 loginButton）。
- 它同时是**登录态探测器**：profile 或 `auth.json` 失效时它会红，比用户发现「脚本不生效」早一步。
- 铁律不变：跑的是独立 profile `x-te-e2e`，不碰用户自己的浏览器。

## 登录态维护

状态：仓库根 `auth.json`（Playwright storageState，含 `auth_token`/`ct0`/`twid`，**已 gitignore**）
已通过 `playwright-cli -s=x-te state-load` 导入，登录态持久化在 `browser-profiles/x-te/`，
`close` 后重开依然有效（已实测）。

**为什么可以这样迁移**：Chrome 的应用绑定加密只拦「直接拷贝 profile 数据库文件」；浏览器级导出
（CDP / storageState）拿到的已是解密明文，再经 playwright `state-load` / `cookie-set` 由浏览器本体
写回，迁移可靠。

**会话过期时**（`x-te` 里 x.com 掉登录）请用户重新导出登录态，两种来源均可：

1. Playwright storageState 文件（形如 `auth.json`：`{cookies:[...], origins:[...]}`）→
   `playwright-cli -s=x-te state-load <path>`；
2. kimi-webbridge CDP 读 cookies（`Network.getAllCookies`，**一次性只读、需用户同意**）→ 逐个 `cookie-set`。

导入后验证：`x-te` 里 `goto https://x.com/home`，应**无 `loginButton`** 且出现 `primaryColumn`。

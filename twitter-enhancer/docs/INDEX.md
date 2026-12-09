# 文档索引

**唯一的文档路由表。** 要读 / 要写一条知识，先在这里决定它落到哪份文件。
`AGENTS.md`、`README.md` 与代码里都不再维护第二份清单 —— 同一份清单两处，改一处漏一处。

判据（根 [AGENTS.md](../../AGENTS.md)「注释与文档」）：**删掉这句说明，只看代码会不会做错事。**
会 → 写进文档；不会 → 别写。写之前按下面的表选落点，**一条事实只写一处**，别处用相对链接指过来。

## 按任务选

| 你要做的事 | 读这份 | 里面有什么 |
| --- | --- | --- |
| 动 DOM 观察器、路由 hook、页面类型、时间线包装层、宽度 / 布局门控 | [architecture.md](./architecture.md) | 启动链路、模块收口、**不变量**、已修掉的坑 |
| 改列宽、媒体钳制、设置按钮 / 脚本图标、主题令牌 | [design-notes.md](./design-notes.md) | 真机实测数字（都带日期）、取舍理由、实测事故 |
| 改内容列排版（版心 / 焦点帖 / 轮播序号 / 单图等比） | [content-column-design.md](./content-column-design.md) | 标本、诊断、设计规范、实现偏差记录 |
| 加功能、加开关、跑门禁、本地迭代、发版 | [development.md](./development.md) | 命令、`src/lib/` 地基表、验证出口、jsdom 夹具的机制、audit 判定、构建配置、发版四步 |
| 用浏览器验证、修登录态、定时漂移探测 | [browser-automation.md](./browser-automation.md) | playwright-cli 用法、真机 E2E、计划任务、登录态迁移 |
| 想知道「以前踩过什么、别再踩」 | [LESSONS.md](./LESSONS.md) | 反直觉的坑与实测事故（带日期） |
| 要定一个难逆转的决定 | [adr/README.md](./adr/README.md) | 什么时候开 ADR、怎么命名、怎么写 |

## 知识落点：四类知识 + 两条专线

| 知识类型 | 唯一落点 | 判据 / 边界 |
| --- | --- | --- |
| **口径与不变量** | [architecture.md](./architecture.md) 的「不变量」节 | 跨功能必须遵守、违反后**不报错只是悄悄错**的规矩（门控词表、单一判定出口、禁止自反馈…）。写成「必须 / 只允许 / 不要」的一句话，不写推导过程。 |
| **架构取舍** | [architecture.md](./architecture.md)（分层、观察器与调度、样式放哪）｜[design-notes.md](./design-notes.md)（尺寸、外观、媒体钳制）｜[content-column-design.md](./content-column-design.md)（内容列排版） | 结论 + 一句「为什么不选另一条」。写进**它起作用的那一层**：机制问题进 architecture，像素 / 观感问题进 design-notes，内容列版式进 content-column-design。 |
| **难逆转的决定** | [adr/](./adr/README.md) 下的 `NNNN-*.md` | 换掉它要重做架构 / 与外部世界签约 / 会被后来的人反复质疑并想推翻。当前还没有够格的决定，所以目录里只有说明。 |
| **踩过的坑** | [LESSONS.md](./LESSONS.md) | 反直觉 + 真踩过（有实测数字或用户反馈）+ 还会再犯。一次性笔误不进。已经升级成规则的，搬进「不变量」，LESSONS 只留一行指向它。 |
| **浏览器 / 登录态** | [browser-automation.md](./browser-automation.md) | playwright-cli 的会话与环境、真机 E2E 的时序与注入、计划任务、cookie / storageState 迁移。 |
| **门禁 / 发版 / 加开关** | [development.md](./development.md) | 命令、新增功能的步骤、`window.__twitterEnhancer` 出口、夹具边界、发版与 `version`。 |

四条判定顺序（按这个问，问到了就停）：

1. 这是**踩过的坑**吗？→ `LESSONS.md`
2. 这是**跨功能必须遵守的规矩**吗？→ `architecture.md` 的「不变量」
3. 换掉它要**重做架构**吗？→ `docs/adr/`
4. 都不是 → 写进**它起作用的那一层**领域文档。
   都拿不准 → 先别写；能靠命名 / 类型 / 断言表达的，去改代码。

实测数字必须带日期和量测条件（视口、profile、是否注入 dist）；日期是**结论成立那天**，不是补文档那天。

## 不新造这些文件

| 别建 | 为什么 | 该去哪 |
| --- | --- | --- |
| `CONTRACTS.md` | 口径与不变量的唯一落点就是 `architecture.md` 的「不变量」节。单开一份，等于同一条规矩两个 owner。 | `architecture.md` |
| `DESIGN.md` / `STYLEGUIDE.md` 等外观总纲 | 取值与外观结论在 `design-notes.md`，内容列版式在 `content-column-design.md`，两处各有实测依据；再抽一层总纲只会出现「总纲说 16、实测说 20」。 | 那两份 |
| 写在 `src/`、`scripts/`、`vite.config.ts` 里的注释 | 代码里一句说明性注释都不写（根 [AGENTS.md](../../AGENTS.md) 的红线）；注释会与代码漂移，过时的注释比没有更危险。 | 按本索引选文档 |

## 新增一份文档时

在本索引「按任务选」表里加一行，再在对应类别里登记 —— 这是唯一登记处。
不登记 = 下一个人找不到，等于没写。

## 目录现状

```
docs/
├─ INDEX.md                  本文件（唯一路由表）
├─ architecture.md           运行时架构 + 不变量
├─ design-notes.md           尺寸 / 外观实测
├─ content-column-design.md  内容列排版
├─ development.md            门禁、加开关、发版
├─ browser-automation.md     浏览器验证与登录态
├─ LESSONS.md                踩过的坑
└─ adr/
   └─ README.md              只写判据，够格的决定再开 NNNN-*.md
```

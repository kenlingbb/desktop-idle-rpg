# Desktop Idle RPG（Phaser 3 + Electron 桌面挂机 RPG）

[![最新版本](https://img.shields.io/github/v/release/kenlingbb/desktop-idle-rpg?label=%E6%9C%80%E6%96%B0%E7%89%88%E6%9C%AC)](https://github.com/kenlingbb/desktop-idle-rpg/releases/latest)
[![下载量](https://img.shields.io/github/downloads/kenlingbb/desktop-idle-rpg/total?label=%E4%B8%8B%E8%BD%BD)](https://github.com/kenlingbb/desktop-idle-rpg/releases)
[![协议](https://img.shields.io/github/license/kenlingbb/desktop-idle-rpg?label=License)](LICENSE)
![平台](https://img.shields.io/badge/Windows-10%2F11-blue)

一个"贴在桌面上"的透明小 RPG：窗口无边框、始终置顶、默认鼠标穿透，角色在桌面角落自己打怪升级。
四职业盲盒（铁甲卫 / 疾风客 / 济世医 / 稀有隐龙）、纸片人小怪、套装掉落与重铸、关卡词缀 + BOSS 词条、
最多 4 人局域网组队、可接大模型的 AI 策略代理、加密存档与离线收益，还带"一键检查更新"。

![preview](docs/preview.gif)

<sub>↑ 实际运行画面（透明窗口贴在桌面上，右下角侧栏实时刷新；动图约 7 秒，2 MB）</sub>

## 下载（Windows）

**不用编译，直接下 exe 双击就能玩：**

👉 **[DesktopIdleRPG-Setup-1.1.13.exe](https://didr-update.oss-cn-beijing.aliyuncs.com/DesktopIdleRPG-Setup-1.1.13.exe)**（132 MB）

安装包，可选安装目录，自动建桌面 + 开始菜单快捷方式；装好后程序自己带「检查更新」，以后有新版本不用再回来手动下。

全部版本在 [**Releases 页面**](https://github.com/kenlingbb/desktop-idle-rpg/releases/latest)，更新日志见 [`CHANGELOG.md`](CHANGELOG.md)。

> 未做代码签名，首次运行 Windows 会拦一下：点「更多信息 → 仍要运行」即可。

## 能玩到什么

- **透明桌面挂机**：不挡工作、不抢焦点，`Ctrl + Alt + H` 随时嗑药，`Ctrl + Alt + P` 换停靠角（右下 / 左下 / 左上）
- **四职业盲盒**：铁甲卫 / 疾风客 / 济世医 各 33%，稀有【隐龙】1%，被动全程跟随
- **四职业技能**：铁壁 / 瞬斩 / 圣愈 / 敛财，各有独立动效（下图从左到右、自上而下）
- **装备系统**：白 → 绿 → 蓝 → 紫 → 金 → 红 六档品级，星级对比，只有 ⭐⭐⭐ 的金/红才给重铸入口
- **关卡与词缀**：狂暴 / 迅捷 / 枯败 / 贫瘠 四种关卡词缀；BOSS 关另有分组互斥的词条（回血 / 减疗 / 召小怪）
- **局域网组队**：同一局域网最多 4 人，关卡、BOSS、阵亡状态同步，金币和装备各算各的
- **AI 策略代理**：填火山方舟 API Key 后自动喝药、放技能、换装、重铸，BOSS 战给出保守/强攻/撤退决策
- **存档与更新**：进度加密落盘（AES-256-GCM），启动结算离线收益；启动 + 每 6 小时检查新版本，标题旁小红点一键下载

![skills](docs/skills_motion_4x2.png)

设置面板（AI 开关 / API Key / 模型下拉 / 玩家名 / HUD 位置 / 检查更新 / 退出游戏）：

![settings](docs/settings.png)

## 授权

本项目采用 **MIT License**，全文见 [`LICENSE`](LICENSE)。Copyright (c) 2026 kenlingbb

白话摘要（仅供理解，以英文原文为准）：

- **可以**：随便用、随便改、随便分发，包括商业用途（拿去卖、做内购、打包进商业产品都行）
- **唯一要求**：保留版权声明和这份许可声明
- 免责：软件按现状提供，不提供任何担保，作者不承担使用后果的责任

## 运行

```bash
npm install
npm start
```

## 打包成 Windows 安装包

```bash
npm install                # 首次需要装依赖（含 electron-builder）
npm run dist               # 产出安装包（NSIS），输出到 release/
```

**正式发版请用预检脚本**（检查版本号 / CHANGELOG / git 工作区 / 全部测试都过了才打包）：

```powershell
.\tools\release.ps1            # 只做检查，不打包
.\tools\release.ps1 -Build     # 检查通过后打包，并把安装说明复制进 release/
```

发版规矩（版本号怎么加、存档怎么保兼容、CHANGELOG 怎么写）见 `docs\发版规矩.md`。
`-Build` 打包后会自动生成 `update.json`（客户端检查更新的数据源），发版顺序和字段说明见 `docs\更新机制.md`。

产物在 `release/`：

| 文件 | 说明 |
| --- | --- |
| `DesktopIdleRPG-Setup-<版本>.exe` | NSIS 安装包，可选安装目录、自动建桌面和开始菜单快捷方式（唯一发布形态） |
| `win-unpacked/` | 解包目录，调试打包版问题时直接跑里面的 exe |

要点：

- 应用图标在 `build/icon.ico`（多尺寸 16~256，源图 `build/icon.png`）
- 打包版里 `config.json` 落在 `%APPDATA%\desktop-idle-rpg\`，安装目录是只读的
- 存档 `save.dat` / `config.dat` 同样在 `%APPDATA%\desktop-idle-rpg\`，开发版和安装版共用
- 未做代码签名，首次运行 Windows 可能提示"Windows 已保护你的电脑"，点"更多信息 → 仍要运行"
- 国内网络若卡在下载 electron/nsis，`.npmrc` 已经配好 npmmirror 镜像

## 操作

| 操作 | 说明 |
| --- | --- |
| `Ctrl + Alt + H` | 立刻嗑一瓶血瓶（穿透模式下也生效，不用先开面板） |
| `Ctrl + Alt + P` | 循环切换停靠位置：右下 → 左上 → 左下 → 右下（会自动写回 `config.json`） |
| `Ctrl + Alt + Q` | 退出程序（先存盘再退出） |
| 拖动窗口 | 交互模式下按住顶部提示条拖动 |
| 标题旁小红点 | 有新版本时出现，点开可查看更新说明并一键下载安装 |

## 加密存档（`main-save.js`，只跑在主进程）

存档**不再有明文 JSON**。磁盘上是两个加密二进制文件，都在 `app.getPath('userData')`（Windows 为 `%APPDATA%\desktop-idle-rpg\`）：

| 文件 | 内容 |
| --- | --- |
| `save.dat` | 游戏进度：角色类型 `characterId`、是否稀有隐龙、昵称 `playerName`、当前关卡 `currentStage`、本关击杀 `stageKillProgress`、金币 `gold`、背包套装数组 `inventory`、红瓶 `potionHp` / 蓝瓶 `potionSp`（另外仍完整保留 `RPG.snapshot()` 的其余字段：等级/经验/击杀数/血量/离线时间戳/已装备套装等，否则离线收益与等级会丢） |
| `config.dat` | 用户配置：AI 开关 `enableAi`、AI API Key `apiKey`、HUD 位置 `hudCorner`、忽略的版本 `skipUpdateVersion` |

**加密方案**：AES-256-GCM。32 字节密钥**硬编码在 Electron 主进程**（`main-save.js` 顶部常量 `KEY`），渲染层拿不到也解不开；每次保存用 `crypto.randomBytes(12)` 生成新 IV。文件结构固定：

```
[ 12 字节 IV ][ 加密后的 JSON 密文 ][ 16 字节 GCM tag ]
```

所以 `save.dat` 长度 ≥ 28 字节，且内容完全是乱码（`node test-save.js` 里有一条用例专门断言磁盘字节里搜不到明文）。

**加载校验：篡改和损坏分开处理**。`EncStore.read('save')` 失败时按 `error.code` 分流：

| 场景 | 判定依据 | 备份 | 弹窗 | 按钮 |
| --- | --- | --- | --- | --- |
| **A 篡改** | `AUTH_FAILED`（GCM tag 校验不过：改密文 / 改 IV / 换 key） | 复制成固定的 `save_bad.dat`（覆盖上一次） | 「存档校验失败，检测到数据被篡改，禁止加载此存档」 | **只有【关闭】**，`app.quit()`，不进入游戏 |
| **B 损坏** | `BAD_FORMAT`（空文件 / 长度不对 / 截断）、`BAD_JSON`（解密通过但 JSON 坏）、文件 IO 异常 | 复制成 `save.dat.corrupt-YYYYMMDD-HHmmss.bak` | 「存档文件损坏，无法正常读取」 | 【新建存档】= 坏档改名 `.rejected-<时间>.bak` 归档并全新开局；【关闭】= 退出，原文件不动 |

场景 A / B **都不给任何"新建存档"入口**：游戏内没有任何重开新档的路径，目的是堵死「反复开新档刷稀有角色（隐龙）」这条漏洞。1.1.6 起连设置面板里的【重置存档】按钮和 `rpg:reset-save` IPC 也一并删除。

`config.dat` 损坏的处理仍单独走：只备份成 `config.dat.corrupt-*.bak`，然后按空配置继续启动（AI 关、Key 空），不打断游戏——配置丢了顶多重填一次 Key，没必要为它挡住整个游戏。

**没有"重开新档"入口（1.1.6 起）**：设置面板的【重置存档】按钮、`rpg:reset-save` IPC、`preload` 的 `resetSave` 全部删除。原因是隐藏角色（隐龙）靠随机抽取，一旦允许重开新档就能反复刷。`main-save.js` 里的 `setAsideForReset()` 只保留给自测用，不再有产品调用路径。
**机器级角色记录（1.1.7 起）**：抽到的角色会写进加密的 `roll.dat`，并在 `%APPDATA%\.didr\` 存一份影子副本。就算手动删掉 `save.dat` 重进，新档也只会沿用这台机器原来抽到的角色，隐藏角色无法靠删档反复刷。


**`DEV_MODE` 调试开关**（`main-save.js` 顶部）：`true` 时每次保存额外写一份明文 `save_debug.json` / `config_debug.json`（方便 `git diff` 或直接看进度数值）；打包发给同事前改成 `false`，就只写两个 `.dat`，磁盘上不留任何明文。注意开关只影响调试副本，加密主流程永远走。

**旧明文存档迁移**：启动时若没有 `save.dat`、但存在老的 `idle-rpg-save.json`，会先加密写成 `save.dat`，再把旧文件改名为 `idle-rpg-save.json.imported.bak` 留底。只迁移一次，之后不会再读 `.json`。

**写盘方式**：先写 `save.dat.tmp` 再 `rename` 覆盖，避免断电/崩溃留下半截文件（半截文件会触发上面的"损坏"流程）。

**每人一份本地档**：存档只在本机 `userData` 里，局域网组队（`main-net.js` + `src/party.js`）只同步战斗状态（血量、阵亡、关卡进度条），**不同步金币、装备、关卡存档**，也不会把别人的档写进自己的 `save.dat`。

对应 IPC：`rpg:load`（返回 `{ok,data}` / `{ok:true,data:null,reset:true}` / `{ok:false,cancel:true,tampered?}`）、`rpg:save`、`rpg:save-sync`、`rpg:save-and-quit`、`rpg:load-config`、`rpg:save-config`；`preload.js` 暴露 `load/save/loadConfig/saveConfig/saveSync/saveAndQuit/quit`。

自测：`node test-save.js`（27 项：加解密往返、长度结构、IV 随机性、改密文/改 IV → `tampered`、截断/空文件/JSON 坏 → `corrupt`、`save_bad.dat` 固定名覆盖不堆积、`.corrupt-*` 时间戳备份、损坏归档、重置归档、读回、磁盘无明文、调试文件、config 往返、旧档迁移）。

## 设置面板（背包底部【设置】按钮）

入口：点右侧 HUD 底部【背包】→ 背包弹窗底部左侧的【设置】按钮（原先的 `Ctrl + Alt + D` 组合键与旧设置面板已删除）。

面板居中弹在画布上半部分（`420×240`，`y=72`，见 `HudScene.buildSettings()`），**六项**：

| 项 | 说明 |
| --- | --- |
| AI 代理 开关 | 胶囊滑块：云端模型要 Key、本地 Ollama 免 Key；`CONFIG.ai.apiKey` 为空且选的是方舟模型时显示 `禁用（需填 API Key）`（灰、点了只飘红字提示先填 Key）；可以开时点击即 `RPG.AI.setEnabled(true/false)`，状态文字为 `开（自动战斗 / 自动重铸）` 或 `关（手动操作）` |
| API Key | 一个 DOM `<input>`（宽 230），保存时写 `CONFIG.ai.apiKey` 并 `RPG.saveConfig()`（进 `config.dat`）；`Enter` 保存、`Esc` 关闭。用本地 Ollama 模型时可以留空 |
| 模型 | 原生 `<select>`：方舟豆包预置（Seed 1.6 默认 / Seed 1.6 Flash / 1.5 Pro 32k）+ **本地 Ollama 模型**（打开面板时经主进程 `rpg:ollama-models` 拉 `127.0.0.1:11434/api/tags`，点「刷新」可重拉）。选方舟模型 → `modelEndpoint = arkEndpoint`、需要 Key；选 Ollama → `ollamaEndpoint`（OpenAI 兼容 `/v1/chat/completions`）、免 Key |
| 自动喝药 | **固定开启，没有开关**：`RPG.AutoPotion` 每秒检查一次，血量 ≤ `autoPotion.hpPct`（默认 35%）喝红瓶、SP 不够放一次技能喝蓝瓶，背包没药/冷却中/已满自动跳过；设置面板里只留一行灰字说明 |
| HUD 位置 / 检查更新 | 见下方各自章节 |

自动喝药细节（`src/autopotion.js`）：

- 独立于 AI：不填 API Key、AI 关着也照喝；AI 的本地逻辑里已不再重复嗑药，避免两处抢着喝
- 前置判断（有没有瓶、冷却、是否满血）全部先查一遍再调 `RPG.Potion.usePotion()`，所以不会每秒刷红色提示
- 红/蓝各自 12 秒冷却照旧；调节阈值改 `src/config.js` 的 `autoPotion.hpPct`
- 日志：`[potion-auto] 血量 32% → 自动喝红瓶` / `SP 6/18（差 12）→ 自动喝蓝瓶`
- 自测：`node test-autopotion.js`（12 项）

行为要点：

- **AI 开启 = 同步启用自动重铸**：`setEnabled(true)` 里直接把 `CONFIG.ai.autoReforgeByAi` 置 `true`；关闭 AI 时一并置 `false`（避免无人看管时烧金币）。重铸判定仍只对 `Inventory.canReforge()` 为真的套装（⭐⭐⭐ 且金色【史诗】/ 红色【传说】），其余一律不碰。
- 设置面板打开期间，面板整块区域都会登记进鼠标热区（`syncHotzone()` 里的 `settingsOpen` 分支），滑块/保存键都能直接点。
- 面板只由 `✕` / `Esc` / 保存关闭。**不再**因为鼠标移出画布触发 `interactive-changed=false` 就自动收起（旧版这个联动会导致"刚点开设置面板就自己关掉"）。
- 无音效设置项、无端口设置项（符合本版需求）。
- 注意：API Key 不再跟着游戏进度走，而是单独存在加密的 `config.dat`（见下方「加密存档」）；磁盘上没有明文 Key。

## 背包 / 商店 / 药品 / 套装（`src/state.js` 的 `RPG.Inventory` + `RPG.Potion`）

数值全在 `src/config.js`：

| 配置 | 默认 | 含义 |
| --- | --- | --- |
| `inventorySize` | 12 | 背包格子（固定 12 格，**不支持扩容**） |
| `potionStackMax` | 99 | 单格药品堆叠上限 |
| `potionHealRatio` | 0.40 | 红瓶回复「最大生命」的百分比 |
| `potionSpHealRatio` | 0.40 | 蓝瓶回复「最大 SP」的百分比 |
| `spRegenRatioPerTick` | 0.012 | 自然回气：每个回血节拍恢复「最大 SP」的 1.2%（约 85 秒回满；蓝瓶一口 40%，仍是主要来源） |
| `monsterMinGap` | 68 | 刷怪离勇者的最小水平距离（px）；太近会糊在人物身上、落在另一侧就像从背后冒出来 |
| `potionCooldownMs` | 12000 | 红/蓝瓶**各自独立**的 12 秒冷却 |
| `potionPriceHp` / `potionPriceSp` | 30 / 30 | 商店红瓶、蓝瓶单价（金币） |
| `spBase` / `spPerLevel` | 60 / 4 | SP 上限 = `spBase + spPerLevel × (等级-1) + 套装 SP` |
| `setSeriesName` | 战意套装 | 套装系列名，品级后缀见下表 |
| `setBaseAtk` / `setBaseHp` / `setBaseSp` | 6 / 30 / 10 | 第 1 关白色套装的基础数值 |
| `setBaseScaleLogCoeff` | 0.5 | 基础数值随关卡提升：`基础 × (1 + 0.5 × ln(关卡))` |
| `setDropChance` | 0.02 | 小怪掉套装概率（很低） |
| `setDropChanceBoss` | 0.45 | BOSS 掉套装概率（显著更高） |
| `setBossTierWeights` | 8/22/40/24/5.4/0.6 | BOSS 掉落的品级权重（白→红） |
| `setRedMinStage` | 30 | 红色（传说）只在第 30 关及以后的 BOSS 出 |
| `setReforgeCost` | 500/800（金/红） | 重铸花费；白绿蓝紫无入口 |

套装品级（外观基底一致，只有颜色不同）：

| 品级 | id | 颜色 | 倍率 | 说明 |
| --- | --- | --- | --- | --- |
| 白色·普通 | `white` | `#d9d9d9` | ×1.0 | 基础数值 |
| 绿色·优秀 | `green` | `#5fd08a` | ×1.3 | 基础 ×1.3 |
| 蓝色·精良 | `blue` | `#5aa8ff` | ×1.6 | 基础 ×1.6 |
| 紫色·稀有 | `purple` | `#b07cff` | ×2.0 | 基础 ×2.0 |
| 金色·史诗 | `gold` | `#f0a63c` | ×2.6 | 基础 ×2.6 |
| 红色·传说 | `red` | `#ff5a5a` | ×3.3 | 基础 ×3.3 |

套装最终属性 = `基础(攻/血/SP) × 品级倍率`；每件掉落的套装**自带基础数值**（随掉落关卡提升），所以老件不会因为换关卡而变强。

掉落规则：

- **只掉比身上穿的更强的套装**：候选的综合分（`攻 ×4 + 血 + SP ×2`）必须高于当前穿戴，否则这次不出货。
- 小怪 2%：以白色、绿色为主，几乎不出金色/红色。
- BOSS 45%：能出蓝、紫，金色极低；红色仅第 30 关以后的 BOSS 极小概率。
- 拾取：背包满了自动**丢弃背包里品级最低**的一件套装（同品级则丢属性最差的）腾格子；药品不受这条规则影响，堆满后新掉落直接消失。

穿戴 / 重铸：

- 同时只能穿 1 套；背包里点套装 → 选中 → 底部出现【穿戴】。
- 穿戴时旧套装自动回背包；加成（攻/血/SP）实时计入属性与战力。
- **换装清理**：换上更强的套装后，背包里所有比它弱的套装**直接删除**（不留占格）。
- 套装**不能卖金币**（没有出售功能）。

星级（`Inventory.compare()` / `.stars()`，都以「身上当前穿戴」为基准，综合口径 `攻 ×4 + 血 + SP ×2`）：

| 星级 | 综合提升 | 卡片文字 |
| --- | --- | --- |
| ⭐ | 0% ~ 10% | `★ 品级套装` |
| ⭐⭐ | 10% ~ 30% | `★★ 品级套装` |
| ⭐⭐⭐ | > 30% | `★★★ 品级套装` |
| 无星 | ≤ 0%（弱于身上） | 只写品级 |

- 鼠标悬浮套装卡片会弹出对比小窗（9px，放大展示）：`【当前穿戴】攻/血/气` → `【本套装】攻/血/气` → `对比 攻±% 血±% 气±%` → `综合提升 ±% + 星级`。

重铸（**双条件同时满足才出现按钮**：⭐⭐⭐ 且品级是 金/红）：

- 只有 `金 500 / 红 800` 两档；白/绿/蓝/紫、以及一星/二星的套装**不显示重铸按钮**，从源头杜绝浪费金币。
- 效果：**基础数值不变**，只重 roll 品级（白/绿/蓝/紫/金/红），**可能降级**；已穿戴的不在背包里，要先卸下。

金币来源：**只有击杀怪物**。通关奖励只给经验（`Stage.clearRewards().gold = 0`），套装不能卖钱，商店只花不赚。

主动技能（`RPG.Skills`，UI 按钮后续再加，目前只有后台逻辑 + 控制台 `RPG.Skills.activate()`）：

| 角色 | 技能 | 消耗 | 冷却 | 效果 |
| --- | --- | --- | --- | --- |
| 铁甲卫 | 铁壁 | 30% 最大 SP | 20 秒 | 15 秒内受伤再 -20%（与【坚甲】乘算） |
| 疾风客 | 瞬斩 | 30% 最大 SP | 25 秒 | 15 秒内自身攻击间隔 -30%（与【迅击】乘算） |
| 济世医 | 圣愈 | 30% 最大 SP | 21 秒 | 立即回 40% 最大生命 |
| 隐龙 | 敛财 | 30% 最大 SP | 20 秒 | 12 秒内金币 ×1.7、暴击率 +15%（暴击 ×1.5） |

蓝瓶回 SP 就是给技能用的（一口 +40% 最大 SP）；**SP 也会自然缓慢回复**（每秒 1.2% 最大 SP，见 `spRegenRatioPerTick`），所以不吃蓝也能攒出技能，只是慢。HUD 上只有两条：红条 HP、蓝条 SP（经验条不显示，经验仍在后台结算升级）。死亡会清掉 buff（`Skills.reset()`）。

接口：

| 函数 | 行为 |
| --- | --- |
| `RPG.Inventory.compare(item)` / `.stars(item)` / `.canReforge(i)` | 与身上穿戴比较（各属性涨幅 / 综合涨幅 / 星级）、星级、重铸资格 |`n| `RPG.Inventory.add(type, setId, base, stage)` | 药品堆叠；套装入格（自带基础数值）；背包满时套装自动挤掉最低品级，药品则直接失败 |
| `RPG.Inventory.equip(i)` | 穿第 `i` 格：旧套装回背包，`equippedSetBase` 记住基础数值 |
| `RPG.Inventory.unequip()` | 卸下放回背包；背包满则拒绝 |
| `RPG.Inventory.reforge(i)` | 重铸：先校验 `canReforge(i)`（⭐⭐⭐ 且金/红），再扣金币、重 roll 品级；返回 `{cost, oldId, newId, up}` 或 `{ok:false, reason:"locked"}` |
| `RPG.Inventory.discard(i)` | 丢掉第 `i` 格；UI 里用**右键点击格子**触发 |
| `RPG.Inventory.statsOf(item)` / `.equippedStats()` | 单件 / 已穿戴套装的最终属性 |
| `RPG.Inventory.count('hp'/'sp')` | 某类药品的总瓶数（跨格累加） |
| `RPG.Potion.buyPotion(kind)` | 金币 ≥ 30 才成交：扣钱、入包（背包满则失败）；不够钱只提示 |
| `RPG.Potion.usePotion(kind)` | 有瓶 + 未满才生效；冷却中 / 没瓶 / 已满只提示 |
| `RPG.Potion.dropSet({stage, isBoss})` | 掉落判定：概率 → 品级 → 只留「比身上强」的 → 入包（满则挤最低） |
| `RPG.Skills.activate(charId)` | 释放技能：扣 SP、上 buff / 立即治疗、进冷却 |
| `RPG.Skills.{damageReductionMult,intervalMult,goldMult,critChance}` | 战斗里读的实时修正 |

UI 入口：

- 右侧 HUD：`挑战下一关` 下面的 `红瓶 ×N / 蓝瓶 ×N` 库存行 + 长条形 **`背包 N/12`** 按钮（点击打开背包弹窗）。
- 背包弹窗：顶部标签【背包】（默认）/【商店】；12 格网格（点药品=使用、点套装=选中，底部【穿戴】【重铸】）；商店里红/蓝瓶各 30 金购买。
- 设置面板：只剩「喝红瓶 ×N」按钮（买药入口已移除，提示文案写「买药在背包→商店」）。
- 快捷键 `Ctrl + Alt + H`：穿透模式下直接嗑一瓶红瓶（走主进程 `potion-use` IPC）。
- 日志前缀：`[potion]`（喝/买/冷却）、`[bag]`（穿戴/重铸）、`[skill]`（技能）、`[drop]`（掉落）。


- 快捷键 `Ctrl + Alt + H`：穿透模式下直接嗑一瓶红瓶（走主进程 `potion-use` IPC）。
- 日志前缀：`[potion]`（喝/买/冷却）、`[bag]`（装备）、`[drop]`（通关掉落）。

## HUD 布局（画面右侧竖版半透明侧栏）

所有 HUD 元素都收在画面右侧一块 `宽 132` 的半透明圆角面板里（`x=322`，`HudScene.panel`）。**面板高度收紧到内容实际需要的 238**（`PANEL_H = 238`），底边仍贴任务栏上沿：本机 `p.y = 300 - 238 = 62`、底 300；不再像以前那样从 y=6 拉到底、上半截留一大片空白。战斗区完全不被遮挡（小怪出怪 x 收窄到 `78..292`）。

| 位置（面板内，自上而下） | 内容 | 说明 |
| --- | --- | --- |
| 左上角（`p.x+7, p.y+5`，32×32） | 角色立绘 | 素材位 `assets/portrait_<slug>.png`（128×128）；正式图会裁到"头 + 肩"铺满格子，没图时是纯色人形占位；隐龙（稀有）背后多一层缓慢呼吸的金色微光 |
| 立绘右侧 | 角色名（如 `隐龙`） | 加粗斜体 14/15px，普通角色浅金 `#e8d19a`、隐龙亮金 `#ffd873` 带发光；不再向面板外溢出，过宽时横向压缩保持在格子里 |
| 名字下一行 | `战力 N` | 蓝色 `#9fe0ff`，9.5px 粗体；**战力 = 等级 × 10 + 最大血量**（`RPG.Stats.powerFor`），等级或血量上限一变立刻刷新 |
| 第 1 行 | `Lv.N 玩家名` | 暖金粗体；昵称可在设置面板改，和角色名互不影响 |
| 第 2 行（一行显示） | `击杀 N` + 金币图标 + `金币 N` | 击杀与金币**同一行**、同一个亮金 `#FFD700`；左边击杀、右边金币（右对齐） |
| 第 3 行 | 血条 `hp/maxHp`（`p.y + p.h - 162`） | 绿色 6px 圆角条，数值压在条右侧 |
| 第 4 行 | （已删除）经验条不再显示：HUD 只剩 HP 红条 / SP 蓝条；等级到「关卡+3」时等级文字带「满」 | — |
| 第 5 行 | `红瓶 ×N` / `蓝瓶 ×N`（`p.y + p.h - 66`，左右同行） | 红/蓝各一格库存，位置在挑战按钮下方 |
| 分隔线以下（`p.h - 130` 处画线） | `第N关 · 进度/目标`（BOSS 关为 `第N关 · BOSS`） | **拆成单行**，词缀不再塞进这一行；进度/目标都过 `fmtNum` 折算，如 `第 28 关 · 6.4K/6.4K`，否则四五位数会撑爆 132px 侧栏 |
| 关卡文字下方（`p.h - 112`） | 普通关：`词缀 · 推荐战力 N`；BOSS 关：`清波 2/3 · 推荐 7.7K`（清满为 `波 3/3 已清 · 推荐 7.7K`）+ 最多两个 BOSS 词条彩色标签 | 狂暴/破甲 = 红橙标签，回血/减疗/召小怪 = 蓝紫标签；推荐战力靠右对齐，7.5px 暗字 |
| 面板底部（`p.h - 96`，24 高） | 胶囊按钮「挑战下一关」/「挑战 BOSS」 | 条件满足才解锁亮起，仍在面板内 |
| 面板侧边（`16 × 44`） | 折叠把手（线性 chevron 图标） | 点击收起/展开整个面板；收起后只留画面边缘一个小把手，战斗照常进行。把手上方是 AI 日志按钮（三条横线图标） |

- **大数字自动折算**（`HudScene.fmtNum`）：`<1000` 原样；`1000~999999` 用 `K`，`1e6` 起 `M`，`1e9` 起 `B`，`1e12` 起 `T`，`1e15` 起 `P`，`1e18` 起 `E`，`1e21` 起 `Z`，`1e24` 起 `Y`；所有单位**最多保留 1 位小数，小数是 0 就省略**：`2500 → 2.5K`、`25000 → 25K`、`25600 → 25.6K`、`233725 → 233.7K`。击杀、金币、战力都走这套格式化（存档和 AI 读到的仍是完整整数）。

- 挑战弹窗是面板内的窄版（`x=322, 132 × 144`），紧贴面板里的挑战按钮：**弹窗底 = 挑战按钮下沿 + 6px**（`dy = btnY - 116`，本机 88..232），只盖住面板中段，不会压到下面的背包按钮。内容顺序：标题 / 战力对比 / 一句建议 / 「取消」在上、「进入下一关 / 强行挑战」在下。
- **确认按钮与面板挑战按钮完全重合**（同 x=332、同宽 112、同高 24、同 y=204），「取消」压在它上方 6px（174..198）。所以鼠标停在【挑战下一关 / 挑战 BOSS】上，连点两下就是「打开 → 确认」，中间不用挪位置；BOSS 关只是同一颗按钮换文案和配色（`挑战 BOSS`）。
- `getGameState()` 返回的 JSON 里同步带了 `power` 字段，AI 决策可直接读。
- **两行提示已改成常驻**：`队伍：未组队 · 点击组队`、`AI 策略：关（需填 API Key）` 固定在面板最底部（`p.y + p.h - 27` / `p.y + p.h - 15`），永久可见，不需要鼠标悬停画布；空 Key 时是暗灰蓝 `#a9b6c6`（可以点，只飘红字提示去「背包 → 设置」填 Key），有 Key 后开=绿 `#7ef0a2`、关=灰 `#8b96a5`。这两行也在热区表里，穿透态下照样能点。
- 面板背景用 `p.hDraw = RPG.screenBottom(H)` 绘制（窗口已按工作区定位，这个值 = 画布高 340，对应屏幕 y=1040 = 任务栏上沿），内容按 `p.h` 排，所以侧栏底边与系统任务栏顶部**严丝合缝接壤**，既不留缝也**不会盖住任务栏**（早先写 `H-6`、窗口又用 `bounds` 定位时会压掉任务栏 34px）。

## 关卡系统（`src/state.js` 的 `RPG.Stage`）

存档字段：`currentStage`（当前关卡，默认 1）、`stageKillProgress`（本关小怪击杀进度）、`stageAffix`（关卡词缀）、`stagePaceV3`（新节奏标记：`true` 即进度已是 v3 口径，不再走老档迁移）。

配置全在 `src/config.js`（**全部走对数成长：关卡不设上限，几十万关也不会数值爆炸**）：

| 配置 | 默认 | 含义 |
| --- | --- | --- |
| `baseMonsterAtk` / `baseMonsterInterval` | 8 / 1200 | 第 1 关小怪的攻击、攻击间隔（毫秒）；**血量不再由 `baseMonsterHp` 决定**，改成按「等级=关卡+3 的攻击 × 计划挨刀数」推算 |
| `baseHeroAtk` / `hpGearAllowance` | 13 / 1.15 | 设计基准攻击（用来推怪物血量）/ 装备余量（血量 ×1.15，给装备留出「少打几刀」的空间） |
| `minMonsterInterval` | 300 | 攻击间隔的硬下限（再快也不会低于它） |
| `baseSuggestPower` / `suggestPowerCoeff` | 30 / 25 | 关卡推荐战力 = `base + coeff × s × ln(s)` |
| `bossSpawnInterval` | 10 | 每隔多少关是 BOSS 关（10、20、30…） |
| **`bossWaveCount` / `bossWaveTimeRatio`** | **3 / 0.45** | BOSS 关先按普通关节奏清 3 波小怪（占总关时长的 45%），清满才解锁「挑战 BOSS」，之后才是 BOSS 硬仗 |
| `bossAtkMult` / `bossHpMult` | 3.0 / 3.0 | BOSS 相对同关小怪的倍率（现在 BOSS 战约 20~40 刀，是一场短促的硬仗） |
| **`stageTimeBaseSec` / `stageTimeGrowth` / `stageTimeCapSec`** | **390 / 1.2 / 108000** | **单关目标时长 = `390 秒 × 1.2^(关卡-1)`，第 33 关起封顶 30 小时。这是升级速度的总开关**（等级 = 关卡 + 3，一关多久 ≈ 一级多久） |
| **`hitBase` / `hitGrowth` / `hitCap`** | **2 / 1.05 / 10** | 单只怪的「计划挨刀数」（≈击杀秒数，1 刀/秒）：每关 +5%，最多 10 刀。一关的时间由「只数 × 每只几刀」分摊；封顶后只数固定 12000，耐打度改由小怪血量随关卡抬 |
| `maxKillPerStage` | 20000 | 每关只数安全上限（正常曲线约 195 → 12000，触不到） |
| `baseClearBonusExp` / `baseClearBonusGold` | 50 / 40 | 旧字段（`baseClearBonusExp` 已不参与计算），通关经验现在走 `clearExpRatio` |
| `clearExpRatio` / `bossExpRatio` | 0.25 / 0.70 | 通关 / BOSS 经验 = 升到下一级所需经验的 25% / 70% |
| `baseBossExp` / `baseBossGold` | 180 / 120 | `baseBossExp` 为旧字段（已不参与计算），金币仍走 `baseBossGold × rateReward` |
| `rewardLogCoeff` / `atkLogCoeff` / `speedLogCoeff` | 0.30 / 0.40 / 0.15 | 金币、攻击、速度三条对数倍率的系数（`hpLogCoeff` 已不参与血量计算，保留兼容） |
| `barrenGoldMult` / `dragonExtraGoldRate` | 0.7 / 0.12 | 贫瘠词缀金币惩罚 / 隐龙金币加成 |
| `berserkAtkMult` / `swiftIntervalMult` | 1.4 / 0.6 | 狂暴词缀怪物攻击倍率 / 迅捷词缀怪物间隔倍率 |
| `bleedMaxHpRatio` / `bleedDurationSec` | 0.02 / 3 | 枯败流血：每秒扣最大血量的 2%，持续 3 秒（不吃减伤，不叠加） |
| `expBase` / `expGrowth` | 50 / 1.08 | 升级经验 = `ceil(expBase × expGrowth^等级)`（Lv.1 需 55，Lv.31 需 544） |
| `killExpRatio` | 0.04 | 单杀经验 = 升到下一级所需经验的 4%（约 25 只升一级，只影响「到顶前」的前期手感） |
| `levelCapOffset` | 3 | **等级上限 = 当前关卡 + 3**，到顶不再给经验，推关才解锁 |
| `expDecayPerLevel` / `expDecayMin` | 0 / 1 | 旧的等级匹配衰减已停用（0 / 1 = 不衰减），改由等级上限控制 |
| `deathPenaltyNormalRate` / `deathPenaltyBossRate` | 0.01 / 0.05 | 被小怪打死扣 1%、被 BOSS 打死扣 5% 持有金币 |
| `maxMonstersOnField` | 3 | 同屏小怪硬上限（防卡顿）；实际数量 = `min(上限, 1 + 等级/8)`，低级不会三只围死 |
| `stageAffixList` / `stageAffixChance` | 无/狂暴/迅捷/枯败/贫瘠、0.35 | 词缀白名单与进入新关时抽中非「无」的概率 |

动态数值（`RPG.Stage.*`，全部由配置推出，`s` = 当前关卡）：

```
rateReward = 1 + rewardLogCoeff × ln(s)
rateAtk    = 1 + atkLogCoeff    × ln(s)
speedMult  = 1 + speedLogCoeff  × ln(s)

单关目标时长 = min(stageTimeCapSec, stageTimeBaseSec × stageTimeGrowth^(s-1))   // 秒
计划挨刀数   = clamp(round(hitBase × hitGrowth^(s-1)), 1, hitCap)              // ≈击杀秒数

小怪血量 = (baseHeroAtk + atkPerLevel × (s + levelCapOffset - 1)) × 计划挨刀数 × hpGearAllowance
           // 「等级=关卡+3 时的攻击 × 几刀 × 装备余量」，所以每只的击杀时间就落在计划内
小怪攻击 = baseMonsterAtk × rateAtk × (2 / 计划挨刀数)
           // 怪越耐打、嘴越软：每次击杀期间挨到的总伤害和旧版持平，长关不会变成必死局
小怪间隔 = clamp(baseMonsterInterval / speedMult, minMonsterInterval)
BOSS 属性 = 同关小怪 × bossHpMult / bossAtkMult

关卡推荐战力 = baseSuggestPower + suggestPowerCoeff × s × ln(s)
killTarget   = max(1..s 的 round(单关目标时长 / 计划挨刀数))   // 安全封顶 maxKillPerStage
             // 取「历史最大值」是为了让只数单调不回落：挨刀数 +1 的那几关直接相除会掉一截，
             // 侧栏看起来像写错。封顶后恒为 12000 只 × 10 刀 ≈ 33 小时/关。
             // BOSS 关另走一支：round(单关目标时长 × bossWaveTimeRatio / 计划挨刀数)，
             // 那是「清波次」的总只数，清满才解锁挑战 BOSS（第 30 关 4340 只 / 第 40 关起 4860 只）。
```

收益计算顺序（`RPG.Stage.monsterRewards` / `bossRewards` / `clearRewards`）：

1. 经验 `= ceil(xpFor(当前等级) × killExpRatio)`（通关 / BOSS 换成 `clearExpRatio` / `bossExpRatio`），**与关卡倍率无关**
2. **金币 `= baseGold × rateReward × (计划挨刀数 / 2)`**：一只怪要挨几刀就给几刀的钱，所以「每分钟金币」和旧版持平，不会因为一关动辄上万只就让强化瞬间点满
3. 词缀修正：`贫瘠` 时金币 × `barrenGoldMult`（经验不受影响）
4. 隐龙（`trait: dragonSync`）金币 × `(1 + dragonExtraGoldRate)`
5. 经验再乘 `Stage.expMult`（旧等级衰减，现已配成 0/1 = 不衰减，留着接口给老存档 / 组队用）
6. 向下取整，小于 1 按 1 计
7. 本关一轮总金币 = 单只最终金币 × `killTarget`（就是死亡惩罚的扣除上限；BOSS 关取一只 BOSS 的掉落金币）
8. 经验进 `state.xp` 后由 `levelUp()` 消费，**等级到 `关卡 + 3` 就不再涨**（击杀时判 `capped`，直接不给经验）

闯关规则：

- 在当前关卡挂机打小怪，`stageKillProgress` 累加到 `killTarget` 后，右侧侧栏里出现「挑战下一关」（BOSS 关则是「挑战 BOSS」）。**打满进度不会停战**：小怪照刷，金币/经验照涨（进度封顶在 `killTarget`），不想挑战就一直原地刷，只有点了按钮才推进关卡。
- **BOSS 关的仪式感**：进 BOSS 关先按普通关节奏清 **3 波小怪**（清波阶段占总关时长 45%），每清完一波飘一句「小怪第 N/3 波已清」；清满才解锁「挑战 BOSS」，之后把场上小怪清空、只留 BOSS 一只。侧栏战力行显示 `清波 1/3 · 推荐 7.7K`，清满变成 `波 3/3 已清 · 推荐 7.7K`。清波阶段的只数就是这一关的 `killTarget`，所以进度条、死亡惩罚上限、金币收益全都自动跟着走。
- 点按钮弹出【我方战力 VS 推荐战力】，**战力只作参考，不锁关**：战力够时提示「战力高于推荐，可以放心开打」，按钮是「进入下一关」/「开打 BOSS」（绿）；战力不够才显示「强行挑战」（红）——两种都能点。
- 挑战失败不丢进度：「强行挑战」进新关被小怪打死 → 复活后自动在**新关**继续刷小怪；打 BOSS 时被打死 → 立刻**中断 BOSS 战**（BOSS 消失、`bossFight=false`），复活后留在本关继续刷小怪，也可以再点「挑战 BOSS」重来。
- 通关：发一次性奖励 → 关卡 +1 → 进度归零 → 重新滚一个词缀。
- 词缀（`stageAffix`）目前只做**存储 + HUD 显示**，不实现任何效果。
- **挑战入口和设置面板完全解耦**：不用开任何面板，穿透态下把鼠标挪到侧栏的胶囊按钮上就能直接点。靠的是"热区"机制：渲染进程把胶囊按钮/折叠把手/弹窗按钮的 canvas 矩形上报给主进程（`rpg:set-hotzone`），主进程在 90ms 的光标轮询里判断光标是否压在上面，命中就临时 `setIgnoreMouseEvents(false)`，移开立刻恢复穿透；全程不切换 `interactive` 状态，所以不会误触发"面板自动收起"。
- 布局全部收在画面**右侧竖版半透明侧栏**里（`x=322, 宽 132、高度 238、底边顶到任务栏`）：角色名在侧栏顶部、向左（战斗区方向）溢出，战力跟在名字同一行右侧；下面依次是 `Lv.N 昵称`、击杀 + 金币（同一行、同色、自动 K/M/B/T/P/E/Z/Y 折算）、HP 红条、SP 蓝条、血瓶；关卡文字、推荐战力、挑战按钮都在侧栏内；战力对比弹窗是侧栏内的窄版（`132 × 144`，紧贴挑战按钮、确认键与挑战按钮重合）。战斗区整体留空，不再被任何面板压住。
- 侧栏左边缘有折叠小把手（`16 × 44`）：点一下收起整个侧栏，只剩右边缘一个小把手（箭头 `‹`），再点一下展开（箭头 `›`）。**两种状态下把手的 y 完全一致**（`p.y + (p.h - 44)/2`），收起/展开时不会跳高度。收起/展开只影响显示，战斗与数值完全不受影响；鼠标悬停、点击都走同一套热区机制。
- **收起侧栏时战斗画面整体右移**：`HudScene.setPanelCollapsed()` 会调 `BattleScene.setStageShift(100)`，用主相机 `scrollX = -100` 做 280ms 补间（勇者 230→330、小怪与飘字/特效一起平移），把侧栏腾出的空间填上；展开时补间回 `0`。只是相机偏移，所有对象的逻辑坐标、刷怪范围、点击热区都不变，所以不会影响存档和战斗判定。
- 弹窗的「取消 / 进入下一关」用 `pointerdown` 触发，并加了 `this.time.now - dlgOpenedAt < 200ms` 的保护，避免"打开弹窗的同一次点击"顺手把「进入下一关」点掉。
- 通关不再是"全屏闪一下"：`clearStage()` 里原来的 `cameras.main.flash()` 已删除（相机闪光会铺满整个
  460×340 视口，在透明桌面窗口上等于整块画布闪一下黑框），改成侧栏关卡文字弹一下（`HudScene.pulseStageBar()`）。
  `killHero()` 里的红色闪光同理已删除。
- 设置面板打开时挑战按钮自动隐藏，避免在面板上误点到看不见的按钮；开面板也会顺手收起挑战弹窗。

离线收益硬约束：`applyOffline()` **只结算当前关卡的金币/经验，不增加 `stageKillProgress`、不推进 `currentStage`、不生成 BOSS、不触发通关**。
结算口径改成了「按本关单只耗时实时折算」：`离线击杀数 = min(离线时长, 12 小时) / 计划挨刀数 × offlineRate(0.35)`，再用本关单只收益 × 击杀数。一关动辄几小时到一天，按旧的「固定 20 只/分钟 × 1 小时上限」等于没有离线。

AI：`getGameState()` 已返回 `stage / stageName / stageIsBoss / stageAffix / stageKillProgress / stageKillRequired / stageCleared / stageRecommendPower / bossRecommendPower / rateReward / rateHp / rateAtk / rateSpeed / stageRoundGold / perKillReward / monster / boss / characterId / characterName / characterRare`；`dispatchAiCommand` 预留 `nextStage`、`startBossFight` 两个指令（当前只在控制台打印，不真正驱动关卡）。

## 关卡词缀（四种真实战斗效果）

进关（`Stage.advance` → `rollAffix`，先掷 `stageAffixChance = 35%` 决定有没有词缀）时抽一个，**只在本关生效，切关立刻重滚，不带到下一关**；HUD 关卡文字后面跟着词缀名（BOSS 关是 `第N关 · BOSS · 词缀`）。

| 词缀 | 效果 | 落地位置 | 参数 |
| --- | --- | --- | --- |
| 贫瘠 | 本关小怪、BOSS 的**金币 × 0.7**，经验不受影响 | `Stage.monsterRewards` / `bossRewards`（`affix === '贫瘠'` 时金币乘系数） | `barrenGoldMult: 0.7` |
| 狂暴 | 本关**所有怪物（含 BOSS）攻击力 × 1.4** | `Stage.info()` 统一乘 `monsterAtkMult(affix)` 后写进 `monster.atk` / `boss.atk`，`spawnMonster` / `startBossFight` 都读这份 info | `berserkAtkMult: 1.4` |
| 迅捷 | 本关**所有怪物攻击间隔 × 0.6**（出手更快） | 同上，`info().monster.interval` / `boss.interval` 乘 `monsterIntervalMult(affix)`，并且不低于 `minMonsterInterval` | `swiftIntervalMult: 0.6` |
| 枯败 | 怪物/ BOSS **命中玩家后附加流血**：每秒扣玩家最大血量的固定比例，持续 3 秒；**再被命中只刷新时长、不叠加层数**；流血是直接从 HP 上扣，**不进任何减伤/防御计算** | `BattleScene.startBleed / bleedTick / stopBleed`：`monsterStrike()` 里判定 `Stage.affixOf(state) === '枯败'` 就挂上；`killHero()` / `revive()` / `clearStage()` 都会 `stopBleed()` | `bleedMaxHpRatio: 0.02`（= 每秒 2% 最大血量）、`bleedDurationSec: 3` |

细节：

- 流血节拍是场景里一个 1 秒 loop 定时器（`bleedTimer`），只有存在有效层数时才运行，层数走完立刻 `remove()`，不会空转；流血把血扣到 0 一样走 `killHero()`，死亡惩罚逻辑与被打死完全一致。
- 表现：受击时飘一行紫色 `枯败·流血`，每一跳飘 `-N 流血` 并把勇者闪一下紫；控制台一行 `[affix] 枯败流血开始：-N HP/秒，持续 3 秒`。
- 狂暴/迅捷只改**怪物侧**属性，勇者数值、掉落、进度、存档字段全都按原样走；词缀本身只存在 `stageAffix` 一个字段里，所以切关重滚不会污染其他数据。

## BOSS 词条（分组互斥 · 战力/奖励加成）

BOSS 词条是**独立于关卡词缀**的一套体系：只作用于 BOSS 本体，存在 `state.bossAffixes`（数组，0~2 条），而关卡词缀存在 `state.stageAffix`（字符串）。两套可以同时存在（例如"关卡词缀 狂暴 + BOSS 词条 【狂暴·回血】"），互不影响。配置在 `src/config.js` 的 `RPG.CONFIG.bossAffix`。

### 1. 两条分组，组内互斥

| 组 | 词条 | 效果 | 参数 |
| --- | --- | --- | --- |
| A（进攻压力） | 狂暴 | BOSS 攻击力 × 1.3 | `berserkAtkMult: 1.3` |
| A（进攻压力） | 破甲 | BOSS 命中勇者时伤害再 × 1.25 | `armorBreakTakenMult: 1.25` |
| B（机制资源） | 回血 | BOSS 每秒恢复最大血量 1% | `healRatioPerSec: 0.01`、`healIntervalMs: 1000` |
| B（机制资源） | 减疗 | 勇者一切治疗（红瓶 / 吸血 / 击杀回血）只剩 50% | `antiHealMult: 0.5` |
| B（机制资源） | 召小怪 | 每 4 秒召唤 1 只小怪，场上最多同时 2 只 | `summonIntervalMs: 4000`、`summonMax: 2` |

- 单个 BOSS 最多 **A 组 1 条 + B 组 1 条**，同组不允许叠加；也可以只有单 A 或单 B。
- 规范化在 `RPG.Stage.sanitizeBossAffixes`：非法词条剔除、同组只留第一条、最多 2 条。手改存档也会被拉回合法状态。

### 2. 触发与单双条

| 关卡 | 规则 |
| --- | --- |
| 关卡号是 20 的倍数（20、40、60…） | 必定是词条 BOSS |
| 其余 BOSS 关 | 概率 = `0.05 + 当前关卡 / 2000`，上限 35%（第 610 关起封顶） |

命中词条后再判条数：**70% 单词条 / 30% 双词条**（`doubleChance: 0.3`）。双词条固定是"A 组 1 条 + B 组 1 条"；单词条在 5 条里等概率抽。

### 3. 强度与奖励倍率

| 类型 | 战力 | 击杀金币 / 经验 |
| --- | --- | --- |
| 单词条 | × 1.15 | × 1.2 |
| 双词条 | × 1.25 | × 1.35 |
| 无词条 | × 1 | × 1 |

"战力 ×1.15/×1.25"落地为 **BOSS 血量与攻击同步乘该系数**（等效战力），攻击间隔不变；含"狂暴"再额外乘 `berserkAtkMult`。奖励倍率在 `Stage.bossRewards()` 里对金币和经验统一乘，位置在贫瘠/隐龙修正之后、经验等级衰减之前。

### 4. 代码位置

- 生成：`Stage.rollBossAffixes(stage)`（`advance()` / `jumpTo()` 进关时滚一次，结果写 `state.bossAffixes`）；`Stage.bossAffixOf(state)` 读出（非 BOSS 关恒为 `[]`）；`Stage.bossAffixChance(stage)` 是概率公式。
- 数值：`Stage.info()` 输出 `bossAffixes` 与 `bossAffixMultipliers: { power, reward }`，并把 `powerMult` 乘进 `boss.hp` / `boss.atk` / `bossRecommendPower`。
- 战斗：`BattleScene.applyBossAffixes(list)`（进 BOSS 战挂定时器 + 飘字 `BOSS 词条 · 狂暴 + 回血`）、`endBossAffixes()`（清定时器 / 清词条 / 清场上小怪，`clearStage`、`killHero` 的 BOSS 分支、`revive` 都会调用）、`spawnMinion()`（紫色 tint 小怪，属性走当前关小怪公式，计入 `enemies`，可击杀给金币）。
- 加成读取：`Stage.activeBossAffixes()`（读 `RPG.battle.bossFight` + `RPG.battle.activeBossAffixes`）、`Stage.healMult()`（含"减疗"→ 0.5）、`Stage.bossTakenMult()`（含"破甲"→ 1.25）。
- HUD：BOSS 关战力行显示 `【狂暴·回血】推荐 17.4K`；挑战弹窗正文追加 `词条 狂暴+回血` / `战力×1.25 · 奖励×1.35` 两行。
- 存档：`src/main.js` 的 `RPG.snapshot()` 已写入 `bossAffixes`（最多 2 条），退出重进词条不丢，不能靠反复重启刷新词条。老存档没有该字段时，`State.sanitize()` 会按当前关卡补滚一次。

### 5. AI 报文与词条专项战术

`RPG.AI.getGameState()` 除三个词条字段外，还给出"输出 vs 回血"的判断依据：

```json
{
  "bossAffix": ["狂暴", "减疗"],
  "bossAffixCount": 2,
  "bossAffixMultipliers": { "power": 1.25, "reward": 1.35 },
  "bossFight": true,
  "bossHpPct": 62,
  "bossHealPerSec": 4,
  "myDps": 222,
  "minionCount": 1,
  "hpPct": 71
}
```

`SYSTEM_PROMPT` 里内置了**词条专项应对规则**（优先级高于基础战术，但服从"省钱 / 不被扣罚 / 不硬闯"底线）：

| 词条 | 实际效果 | AI 倾向 |
|---|---|---|
| 狂暴 | BOSS 全程攻击 ×1.3 | 不长时间持续承伤；战力卡线时留红瓶；平稳输出不强 rush；血线走低 → heal |
| 破甲 | BOSS 命中玩家时该次伤害 ×1.25 | 少被命中；掉血后优先回血等窗口（heal / 危险则 retreat），不贴脸输出 |
| 回血 | BOSS 周期性回血 | `myDps <= bossHealPerSec` → retreat（放弃本次 BOSS 退回小怪）；追得上才 rush |
| 减疗 | 全队治疗效果降低 | 安全血线抬高（`hpPct<=60` 就 heal），不许残血才补 |
| 召小怪 | BOSS 定时召唤增援 | 优先清小怪、防伤害叠加，不无视小怪硬集火 BOSS |

双词条组合（当前版本只可能出现 **A+B 跨组**：A=狂暴/破甲，B=回血/减疗/召小怪），全部写进提示词：

| 组合 | 风险 | 倾向 |
|---|---|---|
| 狂暴+回血 | 极高 | 禁止拉锯，输出不够直接 retreat |
| 狂暴+减疗 | 极高 | 保守、提前补给、严控血线 |
| 狂暴+召小怪 | 极高 | 先清小怪、控血线、备药、不贪输出 |
| 破甲+回血 | 高 | 不能长时间拉扯，输出不足撤退 |
| 破甲+减疗 | 极高 | 最大化保守、减少承伤、提前补给 |
| 破甲+召小怪 | 中高 | 清小怪优先，降低同时承伤 |

预留组合 `回血+减疗`、`回血+召小怪`（B+B，当前抽取规则不会生成）在提示词里也留了一句兜底说明，等以后放开分组即可生效。

**`retreat` 已真正生效**：`BattleScene.abortBossFight(reason)` 会中断 BOSS 战、收掉词条定时器与召唤物、留在本关继续刷小怪，而且**不扣死亡惩罚金币**（和倒下中断的区别就在这里）。非 BOSS 战下 `retreat` 保持原样，只记日志。

> 注：当前抽词条规则是"A 组 1 条 + B 组 1 条，绝不同组"，所以 `回血+减疗`、`回血+召小怪` 这两种纯 B 组组合在游戏里不会自然出现（提示词里仍保留，改了分组规则即可生效）。

### 6. 自测

```bash
node test-affix.js
```

覆盖 32 项：组内互斥与规范化、概率公式与 35% 上限、20 倍数必出（200 次抽样）、第 30/610 关触发率、双词条占比 ≈30% 且严格 A1+B1、单双倍率、`info()` 血量/攻击/推荐战力放大、`bossRewards` 金币经验倍率、advance 落 20 关必带词条、老档补滚。

## 经验曲线 & 等级上限（当前版）

升级经验仍是缓增指数曲线（`Stats.xpFor`）：

```
升级所需经验 = ceil(expBase × expGrowth^当前等级) = ceil(50 × 1.08^level)
Lv.1 → 55、Lv.10 → 108、Lv.20 → 234、Lv.31 → 544、Lv.40 → 1087、Lv.60 → 5063、Lv.100 → 109989
```

**等级上限 = 当前关卡 + 3**（`levelCapOffset`，`Stats.levelCap(state)`）：

- 到顶后击杀**不再给经验**（`BattleScene.killMonster` 里判 `capped`，飘字改成偶发提示 `等级封顶 LvN·推关解锁`），HUD 的等级文字多一个「满」：`Lv.31 满`。
- `levelUp()` 只在 `level < cap` 时消费经验；到顶直接把 `xp` 清零（不留存量，避免推关瞬间连升好几级）。
- 存档净化（`sanitize`）与局域网 `jumpTo` 都会把超上限的等级**压回关卡 + 3**，所以老档（以前挂到 Lv.91）读档后落在 Lv.31。
- 设计意图：**挂机只能把等级顶到「本关 + 3」，想再升级必须推关**，等级永远追着关卡走；一晚挂机从 1 级飙到几十级的情况不可能再出现（第 1 关最多到 Lv.4）。

**经验怎么给（按「升级需求」的比例，不再随关卡 rateReward 涨）**：

| 来源 | 公式 | 默认比例 | 落地 |
| --- | --- | --- | --- |
| 小怪 | `ceil(xpFor(level) × killExpRatio)` | 0.04 | 约 25 只升一级；一关（195–12000 只）远超一级，实际全靠上限截断 |
| 通关 | `ceil(xpFor(level) × clearExpRatio)` | 0.25 | 四关差不多换一级，作为推关的小奖励 |
| BOSS | `ceil(xpFor(level) × bossExpRatio)` | 0.70 | 一个 BOSS 关约 0.7 级（外加词条倍率） |

- 这样设计的原因：经验与升级需求**同步增长**（都按 `xpFor(level)` 算），不会出现"等级越高、每杀一只给的经验相对越少"的失控曲线——之前 `baseExp × rateReward` 是关卡对数增长（`1+0.3·ln s`），而升级需求是指数增长，到后期就变成"杀几万只升一级"。
- **重要：有了上限之后，`killExpRatio` 不是主旋钮，`stageTime*` 才是。** 等级被钉在「关卡 + 3」以后，每关只给 1 级（再多经验也被上限吃掉），所以"升级快慢" = "一关打多久" = 单关目标时长 = `stageTimeBaseSec × stageTimeGrowth^(关卡-1)`（封顶 30 小时）。每关只数只是把这段时间摊成「多少只 × 每只几刀」。
- **关卡节奏 v3（当前版）实测曲线**：

| 关卡 | 单关时长 | 本关只数 | 单只挨刀 | 小怪血量 | 累计到本关 |
| --- | --- | --- | --- | --- | --- |
| 1 | 7 分钟 | 195 | 2 | 44 | 0.1 小时 |
| 5 | 13 分钟 | 404 | 2 | 62 | 0.8 小时 |
| 9 | 28 分钟 | 559 | 3 | 121 | 2.3 小时 |
| 13 | 66 分钟 | 966 | 4 | 198 | 5.1 小时 |
| 17 | 2 小时 | 1803 | 4 | 235 | 11.4 小时 |
| 22 | 5 小时 | 2990 | 6 | 421 | 1.1 天 |
| 27 | 12.4 小时 | 6378 | 7 | 572 | **3 天（Lv30）** |
| 30（BOSS） | 9.6 小时 | 4340 | 8 | 708 | 4.8 天 |
| 32 | 30 小时 | 12000 | 9 | 838 | 7.1 天 |
| 47 | 33.3 小时 | 12000 | 10 | 1277 | **27.1 天（Lv50）** |
| 77 | 33.3 小时 | 12000 | 10 | 1966 | **66.3 天（Lv80，50→80 段 39.2 天）** |

- **只数只涨不跌**：挨刀数 +1 的那几关直接相除会让只数掉一截（第 33 关 10800、35 关 9818…），侧栏看起来像数值写错。所以 `killTarget` 取「1..s 的原始最大值」，封顶后恒为 **12000 只 × 10 刀 ≈ 33 小时/关**；「更耐打」改由小怪血量随关卡往上抬（第 47 关 1277 血、第 77 关 1966 血）。

- 目标对照（BOSS 关的波次小时也算进去了）：1→10 级约 **89 分钟**、10→30 级约 **70 小时**、30→50 级约 **24 天**、50→80 级约 **39 天**，和老板给的 85 分钟 / 72 小时 / 25 天 / 40 天基本对齐。BOSS 关清波阶段：第 10 关约 18 分钟、第 30 关约 9.6 小时、第 40 关起约 13.5 小时。
- **金币和离线是一起改的**（关键，不然会乱套）：单杀金币改成 `baseGold × rateReward × (计划挨刀数/2)`，让「金币/分钟」跟旧版持平；离线改成「按本关单只耗时折算、35% 效率、12 小时上限」，不推进关卡进度。
- **老存档迁移（只迁一次）**：`sanitize` 里如果旧进度 ≥ 旧目标（`min(30, 8+6·ln s)`）且存档还没打过 `stagePaceV3` 标记，就按新目标记成「本关已通关」并写标记；之后正常保存的进度不会再被拉满，不会每次读档送一次通关。
- **旧的「等级匹配衰减」`Stage.expMult` 已停用**：`expDecayPerLevel: 0`、`expDecayMin: 1`（上限机制已经替代了它，留着代码只为兼容老存档 / 组队）。
- 调参速查：整体更快/更慢 → 改 `stageTimeBaseSec`（6.5 分钟）或 `stageTimeGrowth`（1.2）；想让后期单只更耐打（只数不变、每关更长）→ 抬 `hitCap`（10→12 会让封顶后变成 33h→40h/关）；上限松紧改 `levelCapOffset`（2 更紧、5 更松）。都在 `src/config.js`。

## 角色盲盒（`src/state.js` 的 `RPG.Characters`）

- 角色池 4 个，每个角色 = **1 级初始面板**（初始攻 / 初始血 / 基础攻击间隔）+ **一个专属被动**，见下表。
- 等级成长**所有角色统一**：每升 1 级 攻击 +2、最大生命 +8（`hpPerLevel` / `atkPerLevel`），即 `攻 = baseAtk + 2 × (等级-1)`、`血 = baseHp + 8 × (等级-1)`。
- 存档字段 `characterId`：全新存档在 `fresh()` 里按权重抽一次；老存档没有该字段时在 `sanitize()` 里抽一次，抽完**永久锁定**，游戏内没有更换入口，被动全程跟随。
- 显示：角色名画在**右侧侧栏顶部**，右对齐锚点，一部分在侧栏内、一部分向左侧战斗区溢出；加粗斜体；普通角色浅金 `#e8d19a`，隐龙暗金 `#c49a3c` 带发光描边。

| 角色 | 概率 | 初始攻 | 初始血 | 基础攻速 | 专属被动 | 落地位置 |
| --- | --- | --- | --- | --- | --- | --- |
| 铁甲卫 | 33% | 12 | 80 | 1.0s | 【坚甲】受到的所有伤害 -10% | `Stats.damageTakenMult`，在 `BattleScene.monsterStrike` 里对怪物伤害取整前乘 0.9（枯败流血不吃这个减免） |
| 疾风客 | 33% | 14 | 50 | 1.2s | 【迅击】自身攻击间隔 -10% | `Stats.attackIntervalFor` 把角色基础间隔乘 `swiftIntervalMult 0.9`（1.2s → 1.08s），场景出手定时器直接读它 |
| 济世医 | 33% | 12 | 65 | 1.0s | 【愈心】每次命中回复「本次伤害的 10%」 | `Stats.lifestealRatio` + `BattleScene.onAttackTick` 命中后回血（封顶最大生命，飘绿字） |
| 隐龙 | **1%** | 13 | 65 | 1.0s | 【龙驭】金币 +12%；击杀有 25% 概率回 10% 最大生命 | 金币走 `dragonExtraGoldRate`（Stage 里已生效）；概率回血在 `killMonster` 里判定，飘 `龙驭 +N` |

- 攻击间隔：`Stats.attackIntervalFor(charId)` = 角色 `intervalSec` × 1000 ×（疾风客再 ×0.9）毫秒；`battleIntervalMs` 已弃用（保留字段只为兼容）。
- 被动幅度嫌大/嫌小：`guardDamageTakenMult 0.9`、`swiftIntervalMult 0.9`、`lifestealRatio 0.10`、`dragonKillHealChance 0.25`、`dragonKillHealRatio 0.10` 都在 `src/config.js` 里改。
- 显示：角色名画在**右侧侧栏顶部**，右对齐锚点，一部分在侧栏内、一部分向左侧战斗区溢出；加粗斜体；普通角色浅金 `#e8d19a`，隐龙暗金 `#c49a3c` 带发光描边。

## 死亡惩罚（`RPG.Stage.deathPenalty`）

| 情况 | 比例 | 上限 | 备注 |
| --- | --- | --- | --- |
| 被小怪打死 | `deathPenaltyNormalRate`（1%） | 本关一轮总金币 | 只扣身上现存的 `gold`，已花掉的钱不参与 |
| 被 BOSS 打死 | `deathPenaltyBossRate`（5%） | 本关一轮总金币（BOSS 关取一只 BOSS 的掉落金币） | 同时中断 BOSS 战、留在本关继续刷 |

算出来的扣除额小于 1 就不扣钱（`floor` 后为 0 直接跳过）。

## 地面线（勇者、小怪的脚底）

`BattleScene.groundY = RPG.screenBottom(H)`，和侧栏底部用同一个函数（`src/main.js` 里的 `RPG.screenBottom`）：取屏幕工作区高度减去窗口 top，得到任务栏上沿在画布内的 y（本机 = 300）。所以勇者和所有小怪的脚底、右侧侧栏的底边都落在 y=299，任务栏从 300 开始，三者接壤成一条线。原来写死 `H - 26 = 314`，脚会被任务栏吃掉一截。

## 停靠位置设置

项目根目录的 `config.json`（改完重启生效，或用 `Ctrl + Alt + P` 直接切）：

```json
{
  "corner": "bottom-right",
  "width": 460,
  "margin": 0
}
```

| 字段 | 说明 |
| --- | --- |
| `corner` | `bottom-right` 右下（默认）/ `top-left` 左上 / `bottom-left` 左下。只有这三个角，右上不做（会和关闭按钮等窗口控件打架） |
| `width` | 窗口宽度，默认 460（**等于画布宽**，高度固定 340）。以前 1200 会让左侧 740px 全是透明空白，鼠标穿透但视觉上占了屏幕 3/4 |
| `margin` | 离屏幕边缘的间隙，默认 0 |

窗口和游戏画布（`#game`）会贴在**同一个角**上，所以改角落后勇者就站在那个角，不会出现"窗口在角上、勇者在中间"的错位。

## HUD 面板位置（右下 / 左下）

**入口：背包 → 设置 → 「HUD 位置」下拉框**（两个选项：右下角（默认）/ 左下角，选完立刻生效）。配置写在加密的 `config.dat` 的 `hudCorner` 字段里，重启游戏不重置；`Ctrl + Alt + P` 快捷键也能在两个角之间循环切换（同样写 config.dat）。

| 选项 | 面板位置 | 战斗区 | 收起后 |
| --- | --- | --- | --- |
| 右下角（默认） | 面板贴窗口右边（`p.x = W - 132 - 6`） | 面板左侧 `[0, 322]`，勇者 x=230 | 收起成小把手贴画面**最右**（箭头 `‹`） |
| 左下角 | 面板贴窗口左边（`p.x = 6`），底边贴任务栏 | 面板右侧 `[196, 460]`，勇者 x=328 | 收起成小把手贴画面**最左**（箭头 `›`） |

实现要点：

- **面板内部排版、文字顺序、行距、弹窗/背包/组队面板的位置规则全都不变**，只是把面板锚点从右边换到左边（`HudScene.create()` 里按 `RPG.hudCorner` 算 `this.panel.x`，其余元素都是 `p.x + 偏移` 派生出来的）。
- 左下是右下的**水平镜像**，顶部这一行会跟着换位：
  - 右下：战力靠右（右对齐 `p.x+w-10`），角色名在左。
  - 左下：战力靠左（左对齐 `p.x+10`），角色名在右。
- **角色名溢出规则（`HudScene.layoutCharName()`）：不管两个字还是三个字，一律「一半在面板内、一半溢出到战斗区」**——两个字溢出一个字宽、三个字溢出 1.5 个字宽（按实际文字宽度算，`x` 取 `面板边界 ± width/2`，左右布局各自取对应锚点）。
- 折叠把手的箭头方向也跟着换（收起方向）。
- 战斗区（勇者、小怪、BOSS、居中飘字）按 `BattleScene.stageLeft / stageCx` 排列：面板在左时整体右移 196px，怪物刷新区同步右移到 `[274, 426]`；折叠时用主相机 `scrollX` 平移（右布局 +100 / 左布局 -100），战斗逻辑坐标不变。
- 切换流程：设置面板 `select change` → `RPG.setHudCorner()` → 主进程 `rpg:set-hud-corner`（合并写 config.dat + `applyLayout()` 挪窗口）→ 渲染层先 `saveNow()` 落盘再 `location.reload()` 重排，进度不丢。
- `config.json` 仍保留（`width` / `margin` 两个开发期调试项），但 `corner` 以 `config.dat` 的 `hudCorner` 为准；老配置里如果存过已下线的 `top-left`，会归一到 `bottom-left`。

## 常驻提示（右侧侧栏最底部两行）

这两行**不再**是"悬停才出现"的左上角浮字，而是**固定在右侧竖版侧栏的最底部、永久可见**（`p.y + p.h - 27` / `p.y + p.h - 15`，8px，左对齐，没有底板），面板展开/收起、有没有鼠标停留在画布上都不影响；唯一的显隐跟随是折叠侧栏时一起收起。

| 行 | 内容 | 说明 |
| --- | --- | --- |
| 第一行 | `队伍：未组队 · 点击组队` / `队伍 2/4 · 第 24 关[ · BOSS][ · 你是主机]` | 组队入口，点击开/关组队面板；未组队灰蓝 `#93a0b3`，在队里绿色 `#7ef0a2` |
| 第二行 | `AI 策略：开` / `AI 策略：关` / `AI 策略：关（需填 API Key）` | 实时跟随 `CONFIG.ai.enableAi`；开=绿 `#7ef0a2`，关=灰 `#8b96a5`，空 Key=暗灰蓝 `#a9b6c6`（点击只飘红字提示去「背包 → 设置」填 Key） |

- 原来单独那行"穿透模式 / 交互模式"文字已经移除。
- 退出有两条路：① 设置面板左下角的「退出游戏」文字链（灰色常态、悬停变红；先 `saveNow()` 落盘，再走 `rpg:save-and-quit` IPC 退出）；② 全局快捷键 `Ctrl+Alt+Q`。窗口是 `frame:false` + `skipTaskbar` 的透明置顶窗，没有系统标题栏的关闭按钮。
- 两行都登记在 `syncHotzone()` 的热区里（`hintLine1` / `hintLine2`，各放宽 2px），穿透态下鼠标压上去主进程就临时解除穿透、点击生效（第一行开组队面板，第二行切换 AI）。
- 判定方式：主进程每 90ms 轮询系统光标（`screen.getCursorScreenPoint()`）与窗口矩形求局部坐标，经 IPC `cursor-move` 送给渲染进程；**不用 DOM `mousemove` 的 leave 事件**——穿透模式下鼠标移出窗口根本收不到 leave，提示会残留。

## 战斗数值配置（`src/config.js`）

表现层说明：勇者会**自动面向怪物**——怪物在右就朝右，在左就 `setFlipX(true)` 镜像朝左，冲刺（`lunge`）和刀光也跟着往怪物那一侧偏
（`BattleScene.faceEnemy(x)` / `lunge(targetX)`，在刷怪时和每次出手前各调一次）。

所有"打架、掉血、回血、给钱给经验"的数字都集中在 `src/config.js` 顶部的 `CONFIG` 对象里，改完重启即可生效，不用翻 `BattleScene.js`：

| 字段 | 当前值 | 说明 |
| --- | --- | --- |
| `battleIntervalMs` | 900 | 玩家出手间隔（毫秒）；一次打一只最近的目标，杀完立刻补怪 |
| `regenIntervalMs` / `heroRegenPerTick` / `enemyRegenPerTick` | 1000 / 2 / 0.5 | 回血/回气节拍（1 秒）、玩家回血、怪物回血 |
| `spawnDelayMs` | 700~1200 | 杀完一只后补下一只的间隔 |
| `maxMonstersOnField` | 3 | 同屏小怪硬上限（实际数量 = `min(上限, 1 + 等级/8)`，防卡顿也防开局被围死） |
| `monsterAtkVariance` | 0 | 每次攻击额外随机 0~N（设 0 是为了严格贴配置表公式） |
| `baseExp` / `baseGold` | 10 / 6 | `baseGold` 仍用（× rateReward）；`baseExp` 为旧字段，单杀经验改走 `killExpRatio` |
| `killExpRatio` / `levelCapOffset` | 0.04 / 3 | 单杀经验占升级需求的 4%（≈25 只一级，前期手感）；等级上限 = 关卡 + 3 |
| `hpPerLevel` / `atkPerLevel` | 8 / 2 | 每升 1 级：最大生命 +8、攻击 +2（所有角色统一，1 级初始值写在 characters 里） |
| `guardDamageTakenMult` / `swiftIntervalMult` | 0.9 / 0.9 | 铁甲卫【坚甲】减伤倍率 / 疾风客【迅击】自身攻速倍率 |
| `offlineRate` | 0.35 | 离线效率（按本关单只耗时折算在线节奏的 35%） |
| `offlineCapSec` | 43200 | 离线结算上限秒数（12 小时），超过按上限算 |
| `offlineKillsPerMin` | 20 | 旧字段（已不参与计算，保留兼容；现按 `60 / 计划挨刀数` 实时折算） |

实战掉落与离线收益用同一套算法：`RPG.Stage.monsterRewards(关卡)` 算出「单只最终金币/经验」（含贫瘠修正与隐龙加成），离线只是再乘 `offlineKillsPerMin × offlineRate`，所以在线/离线数字不会因为随机区间而飘。

## AI 策略代理（`src/ai.js`，已接真实接口）

`CONFIG.ai`（在 `src/config.js` 里，和战斗数值放一起）：

```js
ai: {
  enableAi: false,          // 开关在「背包 → 设置」面板
  apiKey: '',               // 火山方舟 Bearer Key
  modelEndpoint: 'https://ark.cn-beijing.volces.com/api/v3/chat/completions',
  arkEndpoint: 'https://ark.cn-beijing.volces.com/api/v3/chat/completions', // 切回云端模型时用
  modelName: 'doubao-seed-1-6-250615', // 默认模型（方舟 v3 可直接填模型 ID，也可填接入点 ep-xxx）
  ollamaEndpoint: 'http://127.0.0.1:11434/v1/chat/completions', // 本地 Ollama（OpenAI 兼容）
  modelPresets: [/* 设置面板「模型」下拉框的预置项：[模型ID, 显示名] */],
  aiCheckInterval: 30000,
  aiFastIntervalMs: 5000,   // BOSS 关 / 自己血量 <50% / 队友残血或倒下 → 5 秒
  aiSlowIntervalMs: 30000,  // 小怪阶段 → 30 秒
  autoReforgeByAi: true     // AI 一开就同步开启自动重铸
}
```

- **只控本机角色**：AI 从不操作队友，组队时关卡推进也由主机统一广播，客户端 AI 会跳过 `nextStage` / `startBossFight`。
- **底层本地逻辑（写死，不调大模型）**：AI 开着时每 1 秒跑一次 `localTick()` —— 血量 ≤45% 自动喝红瓶；技能好了就放、SP 不够先喝蓝瓶；普攻节奏仍由 `BattleScene` 自动跑（**技能本身不依赖 AI**：`BattleScene.onSkillTick()` 每秒也会试一次，AI 关了照常放技能，只是不会自动买/喝药）。
- **高层战术（真实请求）**：`runDecision()` → `requestDecision()` 用 `fetch` 调 `modelEndpoint`，云端模型带 `Authorization: Bearer <apiKey>`、本地 Ollama 不带也不需要 Key，`AbortController` 12 秒超时；返回文本里正则抓 `keepFight / heal / retreat / nextStage / startBossFight` 之一，交给 `dispatchAiCommand()`。`nextStage` / `startBossFight` 已接真实战斗方法（组队客户端跳过）。
- **`retreat` 的两种语义**：BOSS 战里 → `BattleScene.abortBossFight()` 放弃本次 BOSS、收回词条定时器与召唤物、留在本关刷小怪，不扣金币；非 BOSS 战 → 只记日志（等血线）。
- **动态频率**：`currentInterval()` —— BOSS 关 / 自己血量 <50% / 队伍里任一队友 `hp/maxHp < 40%` 或倒下 → 5 秒；否则 30 秒。`setTimeout` 递归排程。
- **省 token**：`signatureOf()` 把 关卡 / 是否 BOSS / 是否通关 / 进度 / 血量分档 / 金币 / 背包占用 / 穿戴套装 / 角色 / 死亡 拼成指纹，状态没变且不在 BOSS、不是低血、没死 → 直接跳过本次请求（打印 `状态无变化，跳过本次 API 请求`）。
- **自动换装**：`autoEquipBest()` 每轮先在背包里挑「星级最高、综合提升最大」的套装穿上（弱于身上的不碰），换下的弱装备会被清理。
- **自动重铸**：由 `setEnabled()` 联动 `autoReforgeByAi`；`autoReforge()` 只对 `Inventory.canReforge()` 为真的（⭐⭐⭐ 且金/红）套装执行，其它装备一律不重铸、不花金币。
- 页面里挂了 `window.getGameState()` / `window.dispatchAiCommand('heal')`，可在 DevTools 手测；`node test-lan.js` 可单独验证组队协议。

## AI 决策日志面板（`src/ailog.js` + `HudScene.buildAiLog()`）

- **触发方式**：默认隐藏、不常驻。HUD 侧边折叠把手同一组里、把手上方有一个 `≡` 日志按钮，点一下面板从 **HUD 正上方 240ms 平滑升起**，再点一下 200ms 压回并淡出；按钮展开时高亮成琥珀色。
- **位置**：HUD 正上方弹出，**宽度与 HUD 完全一致（132）、左右边缘对齐**；右下、左下两种布局都一样在正上方，只是跟着 HUD 整体平移。
- **样式**：132×97，和 HUD 同一套 `0x0a0e15 / 0.62` 半透明磨砂底 + 12px 圆角 + `0xffffff / 0.12` 细描边 + 标题下细分隔线，8px 浅灰字，越新越亮；风格与 HUD 统一，不是独立浮窗。
- **容量与滚动**：内存里最多 12 条，面板一次显示 8 行，鼠标滚轮在面板内可上下滚动（右侧 2px 淡滚动条指示位置）；不写存档、不导出，重启即清空。
- **折叠联动**：HUD 收起时日志强制一起收起；HUD 重新展开后日志保持隐藏，不会自动弹出。
- **记录的事件**（只记关键决策，不刷屏）：
  - `开打第 N 关 BOSS` / `词条：狂暴+减疗` / `战术：最保守，少承伤`
  - `龙驭·同调：金币+12%`（隐龙 BOSS 战生效）
  - `补血 44%，转苟住` / `自动嗑药 41%` / `喝蓝瓶补 SP`
  - `技能 敛财：金币×1.7`（技能释放）
  - `放弃 BOSS，退回小怪`（retreat 生效）/ `推进：挑战第 N 关`
- **接口**：`RPG.AiLog.push(msg)` 写一条，`RPG.AiLog.list()` 取快照，`RPG.AiLog.bind(fn)` 订阅（HUD 用），`RPG.AiLog.tacticOf(list)` 把词条翻译成一句战术文案。日志只是展示层，**不参与任何战斗 / 存档 / AI 判断**。面板开关用 `RPG.hud.toggleAiLog()` / `openAiLog()` / `closeAiLog()`，滚动用 `RPG.hud.scrollAiLog(±1)`。

## 局域网组队（同一局域网，最多 4 人）

![party](docs/preview-party.gif)

<sub>↑ 两人同队实机：房间名自动取玩家名，成员行显示职业 / 战力 / 实时 HP，主机会多出「开始关卡 / 踢出选中 / 解散队伍」</sub>

- **网络层在主进程**：`main-net.js`（UDP，固定端口 `41234`）。主机 `bind` 固定端口并每 1.5 秒广播 `announce`；客户端每次扫描临时绑随机端口广播 `discover`（所以同机开两个实例不会抢端口）。心跳 2 秒，8 秒没心跳判离线。
- **IPC**：`main.js` 暴露 `rpg:net-snapshot/create/scan/join/leave/kick/disband/start/update/max-players`，`preload.js` 映射成 `window.rpgAPI.net*` + `onNetEvent`。
- **渲染层**：`src/party.js` 的 `RPG.Party` 维护 `role / roomId / players / stage / boss`，每 3 秒上报 `{hp, maxHp, level, power, down}`。
- **入口**：HUD 底部第一行常驻提示（`队伍：未组队 · 点击组队` / `队伍 2/4 · 第 24 关 · 你是主机`），点开组队面板（`400×244`，见 `HudScene.buildParty()`）。
  - 未组队：`创建房间` / `扫描局域网`（显示本机 IP，扫到房间可点 `加入`，最多列 3 条）。
  - 已组队：房间名 + 人数 + 关卡，4 行成员（👑 主机 / 名字 / 职业 / 战力 / HP% / 在线·倒下，主机可点选成员），主机的 `开始关卡` / `踢出选中` / `解散队伍`，客户端的 `离开队伍`。
- **同步范围**：关卡与 BOSS 状态全队同步（`applyPartyStage()` → `Stage.jumpTo` + 清场 + 满血复活 + 刷怪/BOSS）；`wipe` 时 `onPartyWipe()` 进度清零、复活满血、原地重刷。
- **本地结算**：金币、套装掉落判定、背包全部本机独立，隐龙金币加成只作用自己，套装掉落每台客户端各自校验。
- **阵亡规则**：单个角色倒下只有自己躺（`reportDown(true)`），全员 `down=true` 时主机广播 `wipe` 并复位。
- **主机权限**：`开始关卡` 仅在主机本关已清时推进下一关并广播，否则广播当前关；客户端不能自己点「挑战下一关」（按钮对客户端隐藏）。
- **联调小工具**：`node test-lan.js`（同进程起主机 + 客户端跑完整协议：建房/扫描/加入/同步/全员阵亡/踢人/解散）、`node join-host.js`（假客户端扫描并加入正在运行的 GUI 房间，用来验证主机侧 UI）。
- 同机开两个实例做联调：`RPG_ALLOW_MULTI=1` 会跳过单实例锁；建议给第二个实例加 `--user-data-dir=<临时目录>` 以免共用存档。

## 美术资源位（`src/assets.js` + `assets/`）

战斗和 HUD 只认"纹理键"，键名固定，所以**换图 = 换文件，业务代码一行都不用动**。

| 素材位 | 纹理键 | 文件 | 尺寸 | 用在哪 |
| --- | --- | --- | --- | --- |
| 角色立绘 | `portrait_<slug>` | `assets/portrait_iron.png` 等 | 128×128 | HUD 角色区（显示 32×32，裁到"头 + 肩"） |
| 战斗玩家精灵 | `battle_<slug>` | `assets/battle_iron.png` 等 | 64×64 | 战斗区勇者（按目标高度 84 反算缩放） |
| 通用小怪精灵 | `monster` | `assets/monster.png` | 64×64 | 战斗区小怪 / BOSS 召唤的小怪（高度 44 / 38） |
| BOSS 精灵 | `boss` | `assets/boss.png` | 128×128 | 战斗区 BOSS（高度 76，站在勇者右侧 `stageCx + 46`） |
| 出手特效 | `fx_<slug>` | `assets/fx_iron.png` 等 | 256×256 / 256×128 | 四职业的**技能**特效（基础攻击用其中三种做小尺寸复用，见下） |
| 隐龙盘龙 | `fx_dragon_spiral` | `assets/fx_dragon_spiral.png` | 1024×1024 | 【敛财】角色身后"龙光闪现"的那条盘龙：由小骤然放大、亮起，随即幻灭（目标高度 196，每次施放只在背后闪一次） |
| 隐龙气态金龙 | `fx_dragon_vapor` | `assets/fx_dragon_vapor.png` | 1024×1024 | 旧第三版"盘龙化气腾空"用的气流龙形，**已停用**（文件保留，`assets.js` 不再加载；旧横向游龙 `fx_dragon_fly` 同样停用） |
| 隐龙符箓 | `fx_charm` | `assets/fx_charm.png` | 竖长条 | 【敛财】里圈三张反向飘的符纸（目标高度 24） |
| 铁甲护体气盾 | `fx_shield` | `assets/fx_shield.png` | 1024×1024 | 【铁壁】罩在勇者身上的青玉能量罩（高度 132、alpha 0.4、压在勇者上层） |

- `slug`：`铁甲→iron`、`疾风→wind`、`岐医→medic`、`隐龙→dragon`；没登记的新角色自动落到当前角色的美术位，不会崩。
- **出手分两层：基础攻击 / 技能**
  - **基础攻击**（`BattleScene.basicAttack(target, onHit)`）：**不消耗 SP、不看冷却，只要活着就一直打**，蓝为 0 也照常出手（实测 SP=0 时 5 秒仍打出 11 次伤害）。表现是轻量小动作：铁甲/隐龙前冲半步 + 一记小刀光（约 0.18 秒），疾风/岐医原地放出小箭 / 小葫芦（约 0.18 秒飞到位）。**掉血与飘字在「打击到达」那一帧才结算**（`onHit` 回调）。
  - **技能**（`RPG.Skills.activate()` → `BattleScene.onSkillCast(skillId, res)`）：这才是那套大特效——铁壁护体气盾罩身呼吸 + 双气刃反向绕身（4 秒一圈）+ 气环脉冲、瞬斩三道箭痕前窜 + 三片风刃绕身快转（3 秒一圈）+ 残影每 420ms 闪一次、圣愈药葫芦升起旋转 + 六团青绿药气绕身升腾 + 药气光环（顺带飘出 `+N` 治疗量）、敛财金环扩散 + 身后金龙"龙光闪现"（由小猛然放大、亮起，随即幻灭，每次施放只闪一次，压在勇者下层，人不被挡）+ 三张符箓在里圈反向飘。**扣 SP、走冷却**，蓝不够就自然跳过（不会卡住基础攻击）。
  - **技能自动释放**：`BattleScene.onSkillTick()` 每 1 秒检查一次（冷却好了 + SP 够就放），**不依赖 AI 开关**；AI 开着时 `ai.js localTick()` 也会抢一次，靠冷却检查自己让路，不会重复放。
- **动作表现（本轮补的）**
  - **勇者挥砍**：`swingHero(dir, power)` 三段 tween —— 后仰 15° + 下蹲（scaleY 0.94）蓄力 → 前倾 24° + 拉长（scaleY 1.04）挥出 → 0.14 秒回正；刀光 `slash` 从 -45° 扫到 +35°，配合 `lunge` 的 15px 前冲，读起来是一"刀"劈出去。远程职业用 `power=0.5`（小后仰，等于拉弓 / 抬手）。
  - **怪物 / BOSS 出手**：`monsterStrike(m)` 先做动作 —— 前倾 16° + 压低 `scaleY` + 跃起 9px，同时放一道 `slash_red` 红刀气扫向勇者（约 0.17 秒）；**伤害延迟 110ms，在"扑到"那一帧才由 `applyMonsterHit(m)` 结算**，所以动作和扣血、闪红、震屏、飘字是同一个节拍。
  - **刀光贴图**：`slash`（勇者，白+淡蓝）和 `slash_red`（怪物，红）都在 `art.js` 里用 Graphics 生成，带一层柔光（6px, alpha 0.35），浅色壁纸上也看得见。注意当前渲染器是 **Canvas**，`setTint` 不可靠 —— 要换颜色就另生成一张贴图，别指望 tint。
- **刷怪站位（本轮改的）**
  - 勇者站在刷怪区间 `[stageLeft+78, stageLeft+292]` 的**正中间**（`stageCx` 由区间算出，默认 185），左右场地一样宽，不再是原来偏右的 230。
  - `spawnX()`：先随机站左 / 右，再让落点离勇者至少 `monsterMinGap`（默认 68px）；某一侧场地本身不够宽时把怪压在场地尽头，**不会刷到人物身上、也不会落到人物另一侧像从背后冒出来**。BOSS 召唤的小怪 (`spawnMinion`) 走同一套。
  - **朝向**：`faceMonsters()` 让所有怪 `flipX = (怪 x > 勇者 x)` —— 素材默认朝右，站在勇者右边就镜像，**不管刷在左还是右，脸都对着勇者**（BOSS 同理）。
  - **游走不再贴脸**：原来的 ±34px 漂移 tween 改成「只往离勇者更远的方向漂」（`drift` 若会让间距小于 `monsterMinGap-10` 就反向）。
- **特效素材怎么做的**：`assets/fx_src/*.png` 是黑底原图（未接进游戏）；`assets/fx_backup/` 是加描影前的备份。当前用的 `assets/fx_*.png` 是「黑底转透明」后的 RGBA，游戏里走**正常混合 + 一层深色描影**（不用 ADD 加色 —— 加色在浅色壁纸上会被吃掉，白 + 白 = 白，等于看不见）。基础攻击的小特效也走同一套 `makeFx()`（描影 + 彩色两层），只是尺寸只有技能的三分之一左右。
- **素材缺席 = 纯色占位**：启动时 `RPG.Assets.probe()` 通过 IPC `rpg:asset-scan` 问主进程哪些 PNG 真的存在（`main.js` 用 `fs.existsSync`），只有存在的才 `load.image`，所以**不会出现 404 报错**；缺席的由 `RPG.Assets.ensure()` 现场生成同键名的纯色占位纹理（人形剪影 / 软泥怪 / 带角 BOSS / 一团光弧）。
- **`asset-scan` 只认 `assets/` 下的纯文件名**（不允许子目录），所以特效图必须平铺在 `assets/`，不能放 `assets/fx/`。
- **换图不改代码**：把图丢进 `assets/` 覆盖同名文件 → 重启即生效。
- **隐龙特效通道**：`RPG.Assets.attachAura(scene, sprite, charId)` 只在 `Characters.def(charId).passive === 'dragon'` 时返回一层 `fx_glow` 加色光晕（呼吸 tween），其他角色返回 `null`，战斗逻辑完全不需要判断角色。HUD 立绘背后那圈微光同理，只在 `rarity === 'rare'` 时创建。
- **词条仍只走 UI**：BOSS 词条是 HUD 上的彩色标签，不绑贴图，同一个 BOSS 形象可复用任意词条组合。

## 目录结构

```
desktop-idle-rpg/
├── main.js              # Electron 主进程：透明置顶窗口、鼠标穿透、全局快捷键、存档 IPC、组队 IPC
├── main-save.js         # 加密存档（AES-256-GCM / save.dat + config.dat / 损坏弹窗 / DEV_MODE / 旧档迁移）
├── main-net.js          # LAN 房间 UDP 网络层（主机广播房间 / 客户端扫描加入 / 心跳 / 踢人 / 解散 / 关卡广播）
├── preload.js           # contextBridge 暴露最小 API（contextIsolation 开启，含 net* 与 onNetEvent）
├── index.html           # 页面骨架（透明背景 + 拖动把手）
├── test-save.js         # 加密存档自测：node test-save.js（27 项，跑在临时目录，不碰真实存档）
├── test-migrate.js      # 存档兼容回归：node test-migrate.js "%APPDATA%\desktop-idle-rpg"（老档必须读得进来）
├── test-autopotion.js   # 自动喝药自测：node test-autopotion.js（12 项，假 RPG 环境跑阈值/冷却）
├── test-lan.js          # 组队协议联调脚本：node test-lan.js（同进程起主机+客户端跑完整流程）
├── CHANGELOG.md         # 每次发版的变更记录（发版预检会校验版本号是否对应）
├── tools/
│   ├── release.ps1      # 发版预检 + 打包（版本号 / CHANGELOG / git / 全部测试）
│   ├── dev/             # 开发期调试脚本（CDP 注入 cdpx / 截图 / 假客户端加入房间）
│   └── *.ps1            # 美术切图、动效条幅、表格图等一次性生成脚本（留档可复现）
├── build/               # 打包资源：icon.ico（多尺寸） / icon.png（1024 源图）
├── release/             # 打包产物（已 gitignore）：安装包 / win-unpacked
├── docs/                # preview.gif / preview-party.gif（README 动图）/ settings.png（设置面板）/ skills_motion_4x2.png（四职业技能动效）；验证截图在 docs/_shots/（不入库）
├── src/
│   ├── config.js        # ← 战斗数值总开关：CONFIG（节奏/怪物/回血/经验金币区间 + ai 分组）
│   ├── ai.js            # ← AI 策略代理：本地固定逻辑 + 真实 fetch 高层战术（动态频率、签名跳过）
│   ├── ailog.js         # ← AI 决策日志缓冲：最近 12 条，供 HUD 侧边小面板展示（不写存档）
│   ├── autopotion.js    # ← 自动喝药：红瓶按血量阈值、蓝瓶按技能 SP 缺口，独立于 AI 开关（1 秒一次）
│   ├── party.js         # ← 渲染层组队状态：RPG.Party（建房/扫描/加入/踢人/上报血量/事件分发）
│   ├── style.css        # 透明窗口样式
│   ├── state.js         # 数值/升级/离线收益/存档净化（含 Inventory / Stage / Characters）
│   ├── art.js           # 用 Graphics 程序化生成像素纹理（金币 / 刀光 / 火花等特效贴图）
│   ├── assets.js        # ← 美术资源位：立绘 / 战斗精灵 / 小怪 / BOSS 的加载、占位、隐龙光晕通道
│   ├── main.js          # 渲染进程入口：读档 → 离线结算 → 素材位探测 → 启动 Phaser → 定时存档
│   └── scenes/
│       ├── BattleScene.js  # 挂机战斗、击杀、升级、死亡复活、组队跳关/全员阵亡、飘字特效
│       └── HudScene.js     # 侧栏（宽 132）：立绘 + 信息区 + BOSS 词条标签 + 挑战按钮 + 药瓶/背包 + 队伍入口与 AI 提示 + 日志面板 + 背包弹窗（底部【设置】）+ 组队面板 + 设置面板
├── assets/              # 美术素材（PNG，透明底）：portrait_*.png / battle_*.png / monster.png / boss.png
└── .npmrc               # 国内镜像（electron 二进制加速）
```

## 关键实现点（改起来会踩坑的地方）

1. **透明窗口**：`transparent: true` + `frame: false` + `backgroundColor: '#00000000'` + `hasShadow: false`，
   Phaser 侧 `transparent: true`，CSS 里 `html/body/canvas` 也必须是透明背景。
2. **鼠标穿透**：默认 `win.setIgnoreMouseEvents(true, { forward: true })`，`forward` 可让页面继续收到 hover；
   需要点击时才 `setIgnoreMouseEvents(false)`。现在这件事**跟着设置面板自动走**：`openSettings()` → `RPG.api.setInteractive(true)`（IPC `rpg:set-interactive`），`closeSettings()` → `setInteractive(false)`；主进程 `setInteractive()` 带"值没变就不重复发事件"的短路，避免递归。
3. **不抢焦点**：`show: false` + `ready-to-show` 时 `showInactive()`，不打断用户当前工作。
4. **置顶层级**：`setAlwaysOnTop(true, 'screen-saver')`，并 `setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })`。
5. **存档**：主进程用 `main-save.js` 加密写到 `app.getPath('userData')`（Windows 一般在
   `%APPDATA%\desktop-idle-rpg\`），见下方「加密存档」；渲染进程每 5 秒存一次，退出前再补存。
6. **离线收益**：存档里记 `lastQuitTime`（每次落盘与关窗都会写当前时间戳），启动时按
   `now - lastQuitTime` 算离线秒数，封顶 `offlineCapSec`（12 小时 = 43200 秒），再按「本关单只耗时」
   折算击杀数（`min(离线秒, 43200) / plannedHits × offlineRate(0.35)`）结算金币/经验，
   结算完把 `lastQuitTime` 推到当前时间，面板上飘一条收益提示。

## 想继续扩展可以先做这几步

- 把 `src/state.js` 里的数值表换成配置表（怪物、装备、技能各自一份 JSON）。
- `BattleScene.spawnEnemy()` 按等级抽不同怪物贴图（`art.js` 里加一个 `makeSlime(color)` 变体即可）。
- 加一个托盘图标（`Tray`）做"暂停挂机 / 显示隐藏"，比全局快捷键更好发现。
- 需要连机同步时，把 `main.js` 的存档读写换成一个小 HTTP 客户端，接口签名不用动（`load`/`save`）。

## 已知取舍

- 打包版已经能用：electron-builder 出 NSIS 安装包 + 图标，**只差代码签名**，首次运行 Windows 会提示"Windows 已保护你的电脑"。
- 挂了多显示器时固定在主显示器选定角，想跟随鼠标所在屏幕可改成 `screen.getDisplayNearestPoint(screen.getCursorScreenPoint())`。
- 窗口尺寸与定位只在 `main.js` 的 `WIN_W/WIN_H` + `computeBounds()` 里定义：当前 460×340，
  `x = 屏幕宽 - 460 - margin`，`y = 工作区底 - 340`（横向按整屏 `bounds`、纵向按可用工作区 `workArea`，
  右下角停靠）。**窗口底边正好压在工作区底边（屏幕 y=1040）＝任务栏顶部**，所以窗口的任何像素都不进入任务栏区域，
  状态栏的亚克力/悬停缩略图不受影响；HUD 面板底边 `p.hDraw = RPG.screenBottom(H) = 340` 与任务栏顶部接壤，
  勇者/小怪脚底 `groundY = RPG.screenBottom(H)` 也踩在这条线上（画布底边即窗口底边）。
  改 `WIN_H` 或 margin 时，`RPG.screenBottom` 会自动跟着窗口算，但勇者贴底、点击坐标要回归一遍。
- 注意：Phaser 画布 460×340（`src/main.js` 的 config），`src/style.css` 里 `#game` 也是 460×340 并贴在窗口右下，
  与窗口同宽，所以画布 1:1 显示、不缩放，勇者站位就是真实屏幕像素。

## 调试技巧

- `RPG_DEBUG_CAPTURE=1 npm start`（PowerShell：`$env:RPG_DEBUG_CAPTURE="1"; npm start`）会在启动 4 秒后把窗口画面存成
  `debug-capture.png`，用来确认渲染是否正常（透明区域在截图里会是白底，这是 capturePage 的正常表现）。
- 想确认窗口真的贴在桌面上，普通截图工具（BitBlt，不含 `CAPTUREBLT`）抓不到分层窗口，会"看不到"宠物；
  用系统自带截图（Win+Shift+S）或带 `CAPTUREBLT` 的抓屏就能看到。
- 渲染进程的 `console.log` 和报错会直接打到启动终端（主进程里监听了 `console-message`、`did-fail-load`、
  `render-process-gone`、`preload-error`）。
- 渲染器已固定为 `Phaser.CANVAS`（原来是 `Phaser.AUTO`）：透明窗口在 WebGL 下，从"穿透"切到"可点击"时
  DWM 重新合成会出现一帧黑底（表现为点/悬停时"闪一下黑框"）；Canvas 渲染器由 2D 上下文直接输出 alpha，
  没有这个问题，460×340 的性能也完全够。
- 同源的另外两处兜底：`BrowserWindow` 加了 `thickFrame: false`（透明无边框窗口在 Windows 上默认仍带 thick frame，
  激活/重合成时会画出黑色边框），并显式 `setBackgroundColor('#00000000')`。
- 热区点击不抢焦点：`applyMouseMode()` 里按 `interactive` 切 `win.setFocusable()`，只有设置面板打开（真交互态）
  窗口才可被点击激活；穿透态下点挑战按钮不会让窗口被激活，避免"激活 → 重新合成 → 闪黑"。




















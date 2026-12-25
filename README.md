# ChainFace · 链上地址社交画像

> **把冷冰冰的 `0x...` 和 Solana 地址，拆成看得懂的「人」与用得上的「信号组」。**  
> 一套面向链上交易员与钱包产品的 AI 辅助聪明钱系统：**查一个人（社交画像） · 整理一群人（清洗与三维分组） · 盯住一群人（同组共振与诚实回测）**。

---

## 为什么做 ChainFace

扫链和跟单的人手里从来不缺地址，真正缺的是**地址判断力**：

- 从群里、榜单、推文收来几百个地址，过一周就变成一堆看不出区别的 `0x...`；
- 只看近几天或单链 PnL，很容易把“靠一单大肉拉正收益的彩票号”当成稳健聪明钱，或者漏掉它在其他链上的亏损；
- 把所有聪明钱混进同一个推送群，早鸟打新号、稳健波段号、高频刷单号互相干扰，信号一多最后全部静音。

**ChainFace 的核心逻辑是：先读懂人，再分组盯盘，最后用回测淘汰拖后腿的地址。**

---

## 三大核心入口

### ① 查一个人 —— 链上地址社交画像

输入任意钱包地址，自动拉取长周期（默认 30 天，支持 90 天）与 EVM 跨链足迹（BSC / Ethereum / Base，及 Solana 单链），生成一张 **6 维度固定结构社交画像卡**：

```text
🎭 钱包社交画像｜wick李｜内盘早鸟嗅觉手（95/100分）
📍 0x7e8f...76c5 ｜ 近3个月 ｜ 7 分钟前活跃 ｜ 跨链（BSC +$20.9K / ETHEREUM -$1.8K / BASE -$1.6K）
🛡️ 画像可信度：高 ｜ 有效交易样本：3083 笔 ｜ 数据覆盖：3/3 条链 ｜ 更新：刚刚更新

🗣️ 性格素描：嗅觉极尖的早鸟玩家，别人还没反应过来时已经踩进新池子；敢在极低市值出手，不怕早期洗盘，近3个月落袋 +$17.5K。
🎯 交易习惯：轻量灵活仓位 · 打新究极选手 · 单手均值 $225 · 专盯早期低市值新盘 · 多为单次出手不恋战
🏆 近期最佳表现：
1. 中国人能飞（+$12.0K / +1992%）
2. 躺赢（+$4.2K / +386%）
3. SWJ（+$3.0K / +1600%）
🧭 观察策略：适合做早期发现源：同组有 2 个以上同类地址同时买入时优先看盘面，别等涨几倍后才后排追高。
```

卡片固定包含 6 个模块：
1. **头部身份与 100 分制评分**：支持自定义昵称 + 9 类行为人格原型（如 `多链撒网赔率手`、`内盘早鸟嗅觉手`、`稳准狠盘手`、`头铁信仰加仓哥` 等）
2. **观察周期与跨链足迹**：优先长周期视角，单链查询失败时会在覆盖率中显式标注，不静默隐藏
3. **画像可信度与样本覆盖**：明确给出 `高 / 中 / 低` 可信度、有效样本笔数与链覆盖比例
4. **性格素描与交易习惯**：按仓位大小、交易频率、入场市值区间、加仓习惯生成可对比的行为标签
5. **近期最佳表现 Top 3**：直观看到它是靠多笔稳健累积，还是单笔彩票暴击
6. **观察策略**：直接给出“当发现源 / 当主力确认源 / 只看叙事不盲跟 / 当噪音排除”的用法建议

命令示例：

```bash
npm run wallet-report -- 0x7e8fb0392542812476d9f2d0d71c01d1fa0776c5 --name "wick李" --days 90 --social
```

---

### ② 整理一群人 —— 批量清洗与三维【信号组】

支持批量导入 **`.json` / `.csv` / `.txt` / 纯地址列表**（自动去重并统计格式无效地址）。清洗引擎通过 `classifyWalletStatus` 将异常地址严格拆开处理：

| 清洗类别 | 判定依据 | 去向 |
|---|---|---|
| 格式无效 / 重复 | 正则校验失败或重复地址 | 导入时剔除并计数 |
| 数据获取失败 | API 请求异常或超时 | 进 `pending_review` 待复查（**不**误判为长期休眠） |
| 0 笔交易 / 样本不足 | 有效交易 `< 8` 笔或交易时间未知 | 进 `pending_review` 待复查 |
| 确认休眠 | 有明确最后成交时间且 `> 14` 天未动 | 进 `excluded_noise` 剔除 |
| 疑似机器人 / 亏损噪音 | 高频流水或收益与胜率双弱 | 进 `excluded_noise` 剔除 |

通过清洗的活跃地址，按 **胜率 × 交易习惯 × 仓位体量** 自动分进 5 个【信号组】，并支持每组单独导出 **JSON / TXT / CSV**（默认输出到 `data/groups/`）：

| 信号组 (`signalGroup3DCode`) | 典型特征 | 默认用法定位 |
|---|---|---|
| `steady_main_confirm`（稳健主力确认组） | 胜率 `>=45%`、正收益、中大仓（`>=$150`） | 适合做主力跟单确认，同组 `>=2` 个 5 分钟内同买推强信号 |
| `conviction_swing`（信仰加仓波段组） | 存在连续重复加仓（`repeatBuyTokens >= 2`） | 盯二次加仓与二段主升浪 |
| `early_sniper_scout`（早鸟低市值打新组） | 高比例切入早期低市值、胜率 `>=30%` | 适合早期发现与轻仓快进快出 |
| `small_odds_radar`（小仓高频赔率扫链组） | 低胜率（`<30%`）正收益赔率流或小仓试错（`<$150`） | 只作题材侦察与风向标，不盲目 1:1 跟单 |
| `observe_potential`（观察验证潜力组） | 其余有效活跃样本 | **仅参与记录与回测，不计入正式核心信号** |

---

### ③ 盯住一群人 —— 同组共振监控、自然语言规则 & 诚实回测

1. **实时监控严格绑定三维分组**
   - [monitor_bsc_signals.mjs](file:///Users/windows/money-money-come/scripts/monitor_bsc_signals.mjs) 通过 [bsc_signal_logic.mjs](file:///Users/windows/money-money-come/scripts/bsc_signal_logic.mjs) 按 `signalGroup3DCode` 做同组计数。
   - 支持在 `config/signal-rules.json` 中为不同组单独配置 `minWallets`、`maxMarketCapUsd`、`minLiquidityUsd`、`maxSoldRatioPercent`。
   - 当安全信号池为空时，**不会**自动回退读取未经筛选的原始地址列表。

2. **自然语言配置规则与自定义 TG 模板**
   - 支持把中文条件直接转成 `config/signal-rules.json`（如“盈利组5个核心地址2分钟内同买，市值50万以下，推送模板只要币名、合约、市值、人数、一句话总结”），实时监控与 Telegram 推送卡片均按生成的规则与 `template` 字段执行。

3. **信号质量回测（T+5m / T+30m / T+4h + 分组 A-B 对照 + 地址池换血）**
   - [replay_signal_journal.mjs](file:///Users/windows/money-money-come/scripts/replay_signal_journal.mjs) 严格区分 **`observed`（真实固定时间点快照）** 与 **`estimated`（估算插值）**，禁止使用期间最高价（`peakPrice`）替代固定退出价。
   - 剔除触发瞬间流动性不足或触发钱包高比例已出货的不可跟单样本，计算延迟 `15s / 1m / 3m` 跟单收益及单地址拖累分（`dragScore`），反哺 [optimize_wallet_pool.mjs](file:///Users/windows/money-money-come/scripts/optimize_wallet_pool.mjs) 生成换血与剔除建议。

---

## 快速开始

### 前置依赖

- Node.js `>= 20`
- 已安装并登录 OKX `onchainos` CLI：

```bash
onchainos wallet login
onchainos wallet status
```

### 常用命令（BSC / EVM 与 Solana）

```bash
# 1. 批量导入地址（支持 json / csv / txt）
npm run import-wallets -- examples/smart_wallets_input.example.json

# 2. 查看单个钱包的社交画像（默认近30天，可指定 --days 90 与自定义昵称）
npm run wallet-report -- 0x7e8fb0392542812476d9f2d0d71c01d1fa0776c5 --name "wick李" --days 90 --social

# 3. 批量拉取 OKX 链上画像（默认近30天 + 仓位均值）
npm run profiles

# 4. 自动清洗异常地址、按三维规则拆成【信号组】并导出各组 JSON/TXT/CSV
npm run wallet-groups

# 5. 用自然语言生成/更新信号规则与 Telegram 推送模板
npm run rules:nl -- --prompt "盈利组5个核心地址2分钟内同买，市值50万以下，推送模板只要币名、合约、市值、人数、一句话总结" --apply

# 6. 信号质量回放与分组 A-B 对照
npm run replay:signals -- --compare-by signalGroup

# 7. 地址池排序、换血建议与精选导出
npm run optimize:pool
npm run export-curated

# Solana 模式（或使用 sol:* 快捷命令）
npm run sol:import-wallets -- examples/solana_wallets_input.example.json
npm run sol:profiles
npm run sol:wallet-groups
npm run sol:optimize-pool
```

### 启动监控与日报

```bash
cp config/signal-rules.example.json config/signal-rules.json
cp deploy/server.env.example deploy/server.env
npm run monitor           # BSC 分组信号与模拟观察
npm run monitor:eth-meme  # ETH Meme 雷达
npm run brief:daily       # 每日 Alpha 与信号结构复盘
```

---

## 本地离线测试

项目内置 7 组离线自测与端到端校验（不发送真实 Telegram 消息，不执行真实交易）：

```bash
npm run test:wallet-persona  # 人设决策与 6 维度社交画像卡断言
npm run test:groups-3d       # 三维信号分组与休眠/噪音剔除测试
npm run test:replay          # observed vs estimated 隔离与 A-B 回测测试
npm run test:optimize-pool   # 地址池晋升、降级与剔除测试
npm run test:rules-nl        # 自然语言规则解析与模板预览测试
npm run test:e2e             # 导入 -> 清洗 -> 画像 -> 分组导出 -> 实时监控规则 -> 回测全链路测试
npm run test:eth-meme        # ETH Meme 雷达分级与卡片格式化自测
```

---

## 安全与使用边界

- **默认只做分析、分组、提醒与回测**，不保存私钥，不自动执行实盘交易。
- `.env`、`deploy/server.env`、`config/signal-rules.json`、`data/` 与 `.ndjson` 日志均已加入 `.gitignore`，不会进入公开仓库。
- 所有地址评分与信号提示仅作为链上研究辅助，不构成任何买入或投资建议；实盘前请自行核对合约权限、池子深度、前十持仓与 Bundler/Dev 风险。

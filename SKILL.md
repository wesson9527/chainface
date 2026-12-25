---
name: money-money-come
description: >-
  ChainFace（链上地址社交画像）— AI-assisted smart-money wallet copilot for BSC, Solana, and EVM:
  generate 6-part social portrait cards with 100-point scoring, nicknames, multi-chain coverage,
  and credibility levels; batch import/clean wallets (JSON/CSV/TXT) and classify into 3D Signal
  Groups (Win Rate x Trading Habit x Position Size) with per-group exports; enforce 3D group rules
  and natural-language Telegram templates in real-time signal monitoring; and run honest signal
  quality replay (observed vs estimated) and pool rotation. Default to analysis, backtesting, and
  alerts only.
---

# ChainFace — 链上地址社交画像（Skill: `money-money-come`）

ChainFace is an on-chain wallet social-portrait and smart-money signal-group copilot built on OKX OnchainOS. It turns raw wallet lists into three practical workflows:
1. **查一个人（链上地址社交画像）**: 6-part social portrait card with 100-point score, custom nickname, multi-chain footprint, sample credibility, Top 3 wins, and observation strategy.
2. **整理一群人（批量清洗与三维信号组）**: batch import (JSON/CSV/TXT), separate API failures / zero trades / thin samples / dormant / bots, and split valid wallets by **胜率 × 交易习惯 × 仓位体量** into actionable signal groups with per-group JSON/TXT/CSV exports.
3. **盯住一群人（同组共振与诚实回测）**: real-time co-buy monitoring wired to `signalGroup3DCode` and per-group NL rules, plus `observed` vs `estimated` signal replay and pool pruning.

## Use This Skill For

- Importing user-supplied smart-money wallet JSON batches
- Screening inactive wallets and keeping active ones
- Generating Wallet Persona profiles with persona name, identity, confidence, evidence, human/bot score, ability radar, and tracking advice
- Generating Wallet Decision outputs with A/B/C/D grade, trust score, watch mode, trigger rule, risks, and invalidation conditions
- Classifying wallets into behavior groups such as:
  - `10K盈利冠军`
  - `百倍金狗选手`
  - `热门土狗命中选手`
  - `信仰加仓选手`
  - `高频交易菜鸡`
  - `休眠地址`
- Producing a concise single-wallet report
- Building a safe signal pool for alerts
- Preparing Telegram alert payloads for grouped concentration buys
- Running a useful baseline workflow with OKX data only, while keeping third-party market feeds as optional enhancers
- Running Solana address analysis with `SMART_WALLET_CHAIN=solana` or the `sol:*` npm scripts
- Configuring private grouped buy rules and OKX official Signal alerts for Telegram
- Turning raw wallet activity into a small set of explainable, high-signal alerts
- Turning raw wallet notes into a practical address book: discovery sources, confirmation sources, background references, and excluded noise
- Running ETH meme radar with OKX Signal + hot-token volume + private watch-wallet first buys
- Reviewing emitted ETH signal journal rows to learn which source combos and stages are noisy
- Generating a Daily Alpha Brief from emitted ETH journal rows

## Safety Defaults

- Default mode is **analysis only**
- Do **not** place trades by default
- Do **not** treat every active address as positive signal
- Exclude or down-rank:
  - `high_frequency_rookie`
  - large realized loss + low win rate wallets
  - stale wallets with no meaningful recent activity
- Before any future execution workflow, require a separate safety layer:
  - liquidity checks
  - token risk scan
  - position sizing
  - stop-loss / take-profit rules

## Primary Files

- Wallet importer: `scripts/import_smart_wallets.mjs`
- Wallet profile builder: `scripts/build_smart_wallet_profiles.mjs`
- Single wallet report (full JSON or `--compact` mobile card): `scripts/report_smart_wallet.mjs`
- Group report and safe signal pool: `scripts/report_smart_wallet_groups.mjs`
- Pool optimizer, pruner & rotation advisor: `scripts/optimize_wallet_pool.mjs`
- Natural-language rule & TG template translator: `scripts/nl_to_signal_rules.mjs`
- Signal quality replay & Group A-B backtester: `scripts/replay_signal_journal.mjs`
- Shared helpers and rules: `scripts/lib_smart_wallets.mjs`
- Existing monitor pipeline: `scripts/monitor_bsc_signals.mjs`
- ETH meme radar: `scripts/monitor_eth_meme_radar.mjs`
- ETH signal journal review: `scripts/review_eth_signal_journal.mjs`
- Daily Alpha Brief: `scripts/daily_alpha_brief.mjs`
- Signal rule template: `config/signal-rules.example.json`
- Setup checklist: `references/setup-checklist.md`

## Chain Selection

BSC is the default chain.

Use Solana mode with:

```bash
SMART_WALLET_CHAIN=solana npm run import-wallets -- <json-file>
npm run sol:profiles
npm run sol:wallet-groups
npm run sol:export-curated
```

Solana outputs use `_solana` filenames:

- `data/smart_wallet_profiles_solana.json`
- `data/smart_wallet_groups_solana.json`
- `data/curated_smart_wallets_solana.json`

Agentic Wallet is the wallet execution layer for login, signing, transfers, and contract calls. Wallet profiling data should still be read through OnchainOS / OKX market, tracker, and portfolio data commands.

## Standard Workflow

### 1. Import wallet batch

Use:

```bash
npm run import-wallets -- <json-csv-or-txt-file>
```

Supports `.json`, `.csv` (with optional `name,emoji` columns), and `.txt` / raw address lists, returning exact counts for newly added, duplicates removed, and invalid formats.

Important:

- The bundled example file is only a format example
- It is not a curated profitable wallet pack
- If those example wallets produce `safeSignalPool = 0`, that does not mean the workflow is broken
- The meaningful use case starts after the user imports their own real smart-money list

### 2. Build wallet profiles

Use OKX official wallet market profile data whenever available:

```bash
npm run profiles
```

This writes:

- `data/smart_wallet_profiles_bsc.json`

Default recommendation:

```bash
OKX_PROFILE_TIME_FRAME_DAYS=3
```

This skill should prefer `3` as the default lookback window because some addresses may return OKX `timeFrame param error` on wider windows.

### 3. Generate grouped output (3D Signal Groups: Win Rate × Habit × Position Size)

```bash
npm run wallet-groups
node scripts/report_smart_wallet_groups.mjs --profiles config/server-core-profiles.json
```

This writes `data/smart_wallet_groups_<chain>.json` (`signalGroups3D`, `excludedWallets`, `signalPool`, `safeSignalPool`, `excludedSignalPool`).

Active wallets are automatically separated from stale/noisy/bot addresses and grouped by **胜率 × 交易习惯 × 仓位体量** into actionable **【信号组】**:

- `大中仓 · 稳健主力确认组`: high win rate (`>=45%`), solid PnL, medium/large bets (`>=$150`). Suitable as primary confirmation for copy-trading.
- `中大仓 · 信仰加仓波段组`: repeated conviction buys (`repeatBuyTokens >= 2`). Suitable for tracking second-leg reload signals.
- `早鸟 · 低市值打新狙击组`: early low-MC snipers with positive PnL and `>=30%` win rate. Suitable for fast early discovery with strict MC/liquidity caps.
- `小仓高频 · 赔率扫链组`: low win rate (`<30%`) but positive PnL or small frequent bets (`<$150`). Suitable for narrative radar only, not blind 1:1 copy-trading.
- `观察验证 · 混合潜力组`: remaining active positive wallets pending backtest promotion.

### 4. Generate single wallet report

```bash
npm run wallet-report -- <wallet-address>
npm run wallet-report -- <wallet-address> --social
npm run wallet-report -- <wallet-address> --days 90 --social
```

Time frames follow OKX `portfolio-overview` (`1=1D, 2=3D, 3=7D, 4=1M, 5=3M`); `report_smart_wallet.mjs` now defaults to `4` (1M / 30 days) and probes `bsc`/`ethereum`/`base` footprint automatically for EVM addresses. Use `--social` (or `--compact`) for a vivid social-portrait card (archetype, multi-chain & long-cycle stats, betting habits, top hit, and how to use this wallet).

Use this when the user asks:

- “分析这个地址”
- “看下这个钱包收益”
- “判断这个地址值不值得跟”

### 5. Optimize, rank, prune, and export curated wallets

```bash
npm run optimize:pool
npm run sol:optimize-pool
npm run export-curated
```

`optimize:pool` combines `walletValueScore`, `trustScore`, `copyability`, recency, and (when available) `data/signal_replay_report.json` drag scores to output:

- `keepCore` / `promoteToCore` / `demoteToObserve` / `pruneAddresses`
- `data/wallet_pool_optimization_report.json`
- updated `data/curated_smart_wallets_<chain>.json` and `.txt`

### 6. Natural-language signal rules & custom Telegram templates

When the user describes alert rules or Telegram card formatting in plain Chinese, translate them into validated `config/signal-rules.json`:

```bash
npm run rules:nl -- --prompt "只看盈利组和百倍组里至少3个聪明钱在2分钟内同买，市值50万以下，卖出率低于45%，推送模板只要币名、合约、市值、人数、一句话总结" --apply
```

The `template` block inside `config/signal-rules.json` controls customizable Telegram card title and fields (`token`, `contract`, `group`, `wallets`, `marketCapUsd`, `liquidityUsd`, `soldRatioPercent`, `holders`, `remark`).

### 7. Signal quality replay & Group A-B backtesting

```bash
npm run replay:signals -- --compare-by signalGroup
npm run replay:signals -- --enrich --compare-by sourceCombo
```

Reads emitted signal journal rows and evaluates:

- T+5m / T+30m / T+4h return, peak gain, and max drawdown
- Delayed-entry copyability (`+15s` / `+1m` / `+3m` return after signal emission)
- Copyability gates (minimum liquidity depth and trigger-wallet `soldRatioPercent`)
- Group A vs Group B comparison (`hitRate20Pct`, `hitRate50Pct`, `medianDelayed1mReturnPct`, `avgMaxDrawdownPct`)
- Per-wallet drag score (`dragScore`) to feed back into `npm run optimize:pool`

### 6. Telegram alert preparation

To enable Telegram alerts, the environment should provide:

```bash
TELEGRAM_BOT_TOKEN=...
TELEGRAM_CHAT_ID=...
```

Optional:

```bash
TELEGRAM_ALLOWED_USER_ID=...
TELEGRAM_PROXY=...
```

The monitor should only send grouped alerts from the **safe signal pool**.

The best version of this skill is not "more alerts"; it is:

- fewer false positives
- clearer stage labels
- cleaner wallet-group reasoning
- a short explanation of why the signal matters
- a memory of what kinds of grouped buys actually worked before

Custom signal rules:

```bash
cp config/signal-rules.example.json config/signal-rules.json
```

Key fields:

- `private.minWallets`: how many private safe wallets must buy the same token
- `private.windowMs`: concentration window
- `private.sameGroupRequired`: require same positive group before formal alert
- `private.observe.enabled`: enable softer observation alerts
- `private.observe.minWallets`: how many safe/observe wallets trigger observation
- `private.observe.windowMs`: observation window; observation alerts do not open paper trades by default
- `okxOfficial.enabled`: read the OKX official Signal feed
- `okxOfficial.forward`: forward OKX official Signal rows to Telegram as their own channel
- `okxOfficial.applyLocalFilters`: optionally apply local noise filters before forwarding OKX official Signal rows
- `okxOfficial.minTriggerWallets`, `maxMarketCapUsd`, `minAmountUsd`, `minLiquidityUsd`: optional OnchainOS `signal list` filters
- `okxOfficial.maxSoldRatioPercent`: optional local filter when `applyLocalFilters=true`

Environment variables override JSON:

```bash
MIN_PRIVATE_WALLETS=3
PRIVATE_WINDOW_MS=120000
OBSERVE_SIGNAL_ENABLED=1
OBSERVE_MIN_WALLETS=2
OBSERVE_WINDOW_MS=300000
OKX_OFFICIAL_SIGNAL_ENABLED=1
OKX_OFFICIAL_FORWARD_ENABLED=1
OKX_OFFICIAL_APPLY_LOCAL_FILTERS=0
```

Important: private grouped alerts and OKX official Signal are separate channels. Private alerts use the user's safe wallet pool and same-group concentration rules. Observation alerts can include the observe pool and should be labeled clearly as observation, not a formal entry. OKX official Signal should be forwarded as-is with an added remark, unless the user explicitly enables local filtering. Do not treat OKX official Signal as proof that the user's private smart-wallet group has converged.

## ETH Meme Radar

Use `npm run monitor:eth-meme` when the user asks to monitor ETH meme tokens, private ETH wallet buys, OKX Signal on Ethereum, sudden ETH token volume spikes, or first-buy alerts from a custom ETH address list.

Inputs:

- OKX Signal: `ETH_OKX_SIGNAL_ENABLED=1`
- Hot token / price-info volume spikes: `ETH_HOT_TOKENS_ENABLED=1`
- Private watch wallets: `ETH_PRIVATE_TRACKER_ENABLED=1` and `ETH_PRIVATE_ADDRESSES_PATH=config/eth-watch-addresses.txt`
- ETH Gas Radar: `ETH_RPC_URL=...` and `ETH_GAS_RADAR_ENABLED=1`

Core rules:

- Private watch-wallet alerts are first-buy based: one wallet buying the same token repeatedly should not keep firing.
- Default private threshold is `ETH_PRIVATE_MIN_WALLETS=2` within `ETH_PRIVATE_WINDOW_MS=300000`.
- Gas Radar only scans recent ETH blocks when gas is elevated or spiking, then counts DEX router buys where users receive a non-base ERC20 token.
- Events are merged per token across OKX Signal, volume spike, private watch-wallet buys, and Gas Radar.
- Every merged event gets:
  - `signalGrade`: `setup`, `confirm`, `late`, or `avoid`
  - `lifecycleStage`: early, confirming, late, overheated, thin, or unknown
  - `riskScore` plus short risk reasons
  - wallet cluster stats when private wallets co-buy repeatedly
- `avoid` and most `late` events should not be sent to Telegram by default.
- Telegram cards should stay compact: name, contract, grade/stage, market cap, smart-money amount, price, holders, one-line remark.

Useful environment variables:

```bash
ETH_MEME_MIN_COMPOSITE_SCORE=5
ETH_MEME_MAX_RISK_SCORE=6
ETH_MEME_ALERT_LATE_SIGNALS=0
ETH_TG_INCLUDE_DIAGNOSTICS=0
ETH_MEME_MIN_VOLUME_5M_USD=10000
ETH_MEME_MIN_TXS_5M=20
ETH_MEME_MAX_MARKET_CAP_USD=20000000
ETH_MEME_MIN_LIQUIDITY_USD=10000
ETH_MEME_MIN_HOLDERS=30
ETH_MEME_MAX_TOP10_HOLDER_PERCENT=45
ETH_LIFECYCLE_EARLY_MAX_MARKET_CAP_USD=500000
ETH_LIFECYCLE_LATE_MIN_MARKET_CAP_USD=5000000
ETH_RPC_URL=
ETH_BLOCK_TRACKING_ENABLED=0
ETH_GAS_RADAR_ENABLED=1
ETH_GAS_RADAR_MIN_GWEI=20
ETH_GAS_RADAR_SPIKE_MULTIPLIER=1.6
ETH_GAS_RADAR_BLOCKS=3
ETH_GAS_RADAR_MIN_BUYS=5
ETH_GAS_RADAR_MIN_BUYERS=3
ETH_GAS_RADAR_TX_LIMIT=160
```

If `ETH_RPC_URL` is configured, the radar can attach block-level evidence for private watch-wallet buy transactions and enable Gas Radar. Keep RPC optional; the monitor must still run without RPC.

For replay:

```bash
npm run test:eth-meme
npm run review:eth-signals
```

`npm run test:eth-meme` runs an offline self-test for grading and Telegram formatting. `npm run review:eth-signals` reads `data/eth_meme_signal_journal.ndjson` and summarizes emitted alerts by grade, lifecycle stage, and source combo. Treat this as the first step toward hit-rate feedback; it does not yet calculate future price performance.

For daily brief:

```bash
npm run brief:daily
ALPHA_BRIEF_SEND_TG=1 npm run brief:daily
```

The brief reads emitted ETH journal rows and summarizes:

- ETH Gas Radar top tokens
- private watch-wallet co-buy tokens
- OKX Signal + hot-token overlaps
- previous-window signal structure
- rules that may be too noisy or too strict

It must not claim hit rate unless replay/performance fields exist in journal rows. Without later price replay, describe the section as signal-structure review only.

## Practical Upgrade Direction

The useful upgrade path is not more abstract scoring language; it is earlier discovery of ETH meme tokens that people are actively buying.

Prioritize:

- Gas-aware discovery: when mainnet gas suddenly rises, scan recent DEX router transactions and find repeated non-base ERC20 buys.
- Cross-source confirmation: promote a token when Gas Radar overlaps with OKX Signal, hot-token volume, or the user's private ETH watch list.
- Cleaner alerts: keep Telegram to name, contract, market cap, smart-money amount, price, holders, and one practical remark.
- Feedback loop: keep writing emitted alerts to `data/eth_meme_signal_journal.ndjson`, then use later price replay to learn which sources actually worked.
- Safer defaults: do not alert `avoid` signals, avoid late/overheated tokens by default, and keep execution out of scope unless the user separately requests it.

The baseline workflow should still be useful with:

- wallet import
- OKX profile generation
- group generation
- Telegram alerts from the safe pool
- OKX official Signal forwarding when enabled
- ETH Gas Radar when an ETH RPC endpoint is configured

### 7. OKX API setup

To use official OKX wallet profile data, the environment should provide:

```bash
OKX_API_KEY=...
OKX_SECRET_KEY=...
OKX_PASSPHRASE=...
```

Then log in:

```bash
onchainos wallet login
```

Validate:

```bash
onchainos wallet status
onchainos market portfolio-supported-chains
```

If login or profile commands fail, the agent should first diagnose:

- missing env vars
- expired login
- invalid API key
- region / network access issues
- unsuitable `OKX_PROFILE_TIME_FRAME_DAYS` value

When walking the user through setup, read `references/setup-checklist.md`.

## Output Style & Standardized Social Portrait Card

When reporting a single wallet to the user (or formatting Telegram / wallet-app UI cards), always render the standardized **6-part 钱包社交画像卡** generated by `buildWalletSocialCard` in `scripts/lib_smart_wallets.mjs`:

1. **头部身份与 100 分制评分**：江湖称呼 + `(XX/100分)`（不输出枯燥的字母评级做主标题）
2. **观察周期与跨链足迹**：时间窗口（优先 `近1个月` / `近3个月`）+ 最近活跃时间 + 跨链盈亏（如 `BSC / ETH / BASE`）
3. **性格素描**（按画像匹配固定口语化模板）：
   - 赔率流（正收益 + 低胜率）：`典型的打一枪换一炮选手，胜率只有 X% 但赔率很凶，经常能抓到大 alpha；平时多数小单当学费试错，靠一两笔大肉直接把账面拉正。`
   - 早期金狗流：`嗅觉极尖的早鸟玩家，别人还没反应过来时已经踩进新池子；敢在极低市值出手，不怕早期洗盘。`
   - 稳健老炮：`不瞎凑热闹的稳健老炮，出手克制、胜率在线，赚了钱懂得落袋，很少把利润坐过山车还回去。`
   - 信仰加仓哥：`认准一个标的就敢越跌越买、涨了还敢加仓的狠角色；吃大波段很猛，但看错方向时也容易扛成深套。`
   - 热点追风手：`哪里热闹往哪钻的轮动选手，题材嗅觉快、切盘极勤，但有时为了追热度频繁换车。`
   - 脚本流水线：`日均 X 笔的机械节奏，进出更像自动化脚本或套利路由，没有情绪也没有叙事信仰。`
   - 情绪后排号：`容易被暴涨 K 线和情绪带节奏，常在热点中后段冲进去接力，遇到回撤容易连续止损。`
   - 沉睡旧地址：`已经超过 X 天没怎么动静，大概率已经换了新小号，当前数据不代表近期手感。`
4. **交易习惯**：按仓位体量 × 交易节奏 × 市值偏好 × 加仓习惯拼接固定标签（例如：`小仓高频试错 · 打新究极选手 · 单手均值 $68 · 专盯早期低市值新盘 · 多为单次出手不恋战`）
5. **近期最佳表现（Top 1 / 2 / 3）**：固定展示前 3 笔代表盈利标的（`1. 代币（+$金额 / +涨幅%）`）
6. **观察策略**（按画像匹配固定实用策略）：
   - 赔率流 / 热点流：`适合看它在扫什么叙事：放进题材侦察组盯早期动向；千万别无脑 1:1 跟买。`
   - 早期金狗流：`适合做早期发现源：同组 2 个以上同类地址同时买入时优先看盘面。`
   - 稳健老炮：`适合做主力确认源：热门题材起势后看它进不进场。`
   - 信仰加仓哥：`适合盯二次加仓信号：第一笔先放观察，二次加仓时重点跟进并紧盯初次减仓。`
   - 脚本 / 后排 / 沉睡：`只做噪音过滤背景` / `适合做反向情绪温度计` / `先留档不触发推送，等重新活跃或追踪新关联号`。

- Keep loss/risk details in JSON or secondary review rather than cluttering the primary social card.

## Wallet Persona Rules

Wallet Persona is not a vibe label. Every persona should be backed by evidence from metrics such as:

- trade sample size and unique token count
- realized PnL and win rate
- low-market-cap buy ratio and median entry market cap
- recent activity and average trades per day
- repeated buys / conviction behavior
- high-frequency or bot-like behavior

Supported persona examples:

- `early_narrative_hunter`: 早期叙事猎人
- `steady_profit_operator`: 稳健盈利派
- `conviction_reloader`: 信仰加仓派
- `hot_rotation_trader`: 热点切换手
- `route_bot`: 链上打点机
- `late_fomo_chaser`: 后排冲锋号
- `sleeping_wallet`: 沉睡旧钱包
- `balanced_observer`: 均衡观察员

Strong claims like project party, insider, entity cluster, or bot should be phrased as candidate/suspected unless the evidence is explicit. Prefer "疑似机器人/高频噪音" over declaring certainty.

## Wallet Decision Rules

Wallet Decision is the practical layer on top of Wallet Persona. It answers: should this address be tracked, and how?

Decision grades:

- `A / 重点跟踪`: core watch candidate. Can act as discovery or confirmation source depending on persona.
- `B / 观察验证`: useful but needs same-group or external confirmation before a formal alert.
- `C / 只看题材`: keep as context only; do not let it trigger alerts alone.
- `D / 排除留档`: exclude from signal pool unless the wallet materially changes behavior later.

Watch modes:

- `discovery_and_confirm`: can be used for both early discovery and grouped confirmation.
- `discovery`: good at surfacing themes, but should wait for another wallet/source before alerting.
- `confirm`: slower but more reliable; useful for confirmation rather than first touch.
- `conviction`: watch repeated buys and exits; do not blindly chase the first buy.
- `background`: context only.
- `archive`: excluded from signal logic.

The decision should include:

- `trustScore`: combined score from value score, reliability, persona confidence, copyability, exit discipline, human score, bot score, sample size, and recency.
- `reasons`: short evidence-backed reasons for the decision.
- `risks`: current reasons to distrust or down-rank the address.
- `triggerRule`: how this wallet should participate in signal rules.
- `invalidators`: what future behavior should lower its weight.

When explaining to the user, make the decision actionable:

- Say whether it should enter the core pool, observe pool, background pool, or exclusion pool.
- Say whether it is a discovery source or confirmation source.
- Avoid saying a single wallet buy is enough unless the user explicitly configures that.
- If the address looks bot-like, say it is useful for noise detection rather than copy-trading.

## Telegram Alert Intent

For future monitoring, grouped alerts should only trigger when:

- multiple wallets from the same **safe** positive group
- buy the same token
- inside the configured time window
- default formal signal threshold is configurable; recommended baseline is `>= 3` core wallets from the same positive group within 2 minutes
- strong signal threshold is configurable; recommended baseline is `>= 3` same-group core wallets, optionally with separate market/risk confirmations
- OKX official Signal should be sent in a separate `OKX 官方 Signal` Telegram card, with a remark that it is not a private-pool grouped signal

Alert payload should include:

- group name
- token name / contract
- number of triggered wallets
- wallet list
- confidence / sentiment score
- action suggestion
- risk note

Preferred Chinese message structure:

- title: `BSC 分组信号`
- token name + contract
- group label + sentiment score
- number of triggered safe wallets
- wallet names
- market cap / liquidity / holders
- short narrative
- reminder that this is analysis/alert, not guaranteed execution advice

## Notes

- The skill is valuable only if it filters noise, not if it forwards every active wallet
- A “热门” label alone is not enough; low win rate / heavy loss wallets should be filtered out of the safe pool
- Prefer `safeSignalPool` over raw profile groups for any user-facing signal workflow

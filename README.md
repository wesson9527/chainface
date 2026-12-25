# ChainFace（链上地址社交画像）

> 把冷冰冰的 `0x...` 和 Solana 地址，拆成看得懂性格、分得清打法的「链上玩家」，再按组盯盘、用数据验真假。

做链上交易久了，收藏夹里通常都会攒出几百个“聪明钱”地址：群友转的、榜单抄的、前几天刚吃过肉顺手记的。  
但过不了两周，这些地址全变成一串毫无感情的字符——你根本记不得谁擅长打极早期内盘、谁是拿二段的稳健老炮，更分不清谁已经换号躺平，或者谁其实 10 单亏 9 单、全靠 1 单彩票把近三天收益撑正。

**ChainFace（Skill 名保留 `money-money-come`）就是用来替你管地址库、看懂每个钱包、并把对的人放进对的信号组里的。**

### 效果预览（产品 Demo）

<table>
  <tr>
    <td align="center" width="33%">
      <img src="./assets/demo-social-card-wickli.jpg" alt="钱包社交画像卡 wick李" width="260" /><br />
      <sub><b>社交画像卡（分享名片）</b></sub>
    </td>
    <td align="center" width="33%">
      <img src="./assets/demo-wallet-portrait-0x3f4f.jpg" alt="聪明钱画像手机端" width="260" /><br />
      <sub><b>单地址跨链画像（App 视角）</b></sub>
    </td>
    <td align="center" width="33%">
      <img src="./assets/demo-signal-group-rules.jpg" alt="安全信号池分组监控与自然语言规则" width="260" /><br />
      <sub><b>分组共振 & 自然语言规则</b></sub>
    </td>
  </tr>
</table>

---

## 它能帮你干哪三件实事

### 1. 查一个人：3 秒看清这人什么路数

丢给它一个地址，ChainFace 会去拉 OKX 链上近 30 天 / 90 天战绩和跨链足迹（BSC / Ethereum / Base 及 Solana），吐出一张像真人名片一样的 **6 维度社交画像卡**：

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

你看一眼就全明白了：这人主战场在 BSC，Ethereum 和 Base 反而在小亏；平时每手也就两百多美金，专门抢极早期的池子；可以放进发现组看他在扫什么新叙事，但不能等涨起来再后排去接。

**怎么查单个地址：**

```bash
# 默认看近 1 个月 + 跨链，加 --days 90 看近 3 个月，--name 加上你自己备注的昵称
npm run wallet-report -- 0x7e8fb0392542812476d9f2d0d71c01d1fa0776c5 --name "wick李" --days 90 --social
```

---

### 2. 整理一群人：把一麻袋杂乱地址洗干净、分好组

手里有一大堆 `.json`、`.csv`、`.txt` 甚至聊天记录里复制出来的地址，往里一丢就行。程序会先做一轮不留情面的体检：

- **格式不对 / 重复的**：导入时就帮你去重筛掉，顺便告诉你删了多少条；
- **接口没拉通 / 0 笔交易 / 样本太薄（<8 笔） / 时间未知**：单独放进 **`待复查`**，绝不会把 API 超时冤枉成“休眠 400 天”；
- **确实超过 14 天没动 / 疑似脚本机器人 / 长期大亏低胜率**：踢进 **`排除池`**，省得占名额、刷噪音。

剩下来的活跃玩家，不按“盈利榜第一名”一锅炖，而是拆成 **胜率 × 交易习惯 × 仓位体量** 三个维度，自动分进 5 个 **【信号组】**，而且每组都能单独导出成 `.json` / `.txt` / `.csv` 拿走用：

| 分到哪个【信号组】 | 什么样的地址会进来 | 怎么配合它玩 |
|---|---|---|
| **稳健主力确认组** | 胜率 `>=45%`、正收益、中大仓（`>=$150`） | 适合做主力跟单确认，同组 2 个 5 分钟内同买就值得认真看 |
| **信仰加仓波段组** | 对同一个币敢分批加仓（`repeatBuyTokens >= 2`） | 第一笔先记账，等它出第二笔加仓或同组共振再看二段 |
| **早鸟低市值打新组** | 专盯早期低市值、胜率 `>=30%` 且赚钱 | 适合抢题材发现，同组 2 个 2 分钟内动手就推快讯，快进快出 |
| **小仓高频赔率扫链组** | 胜率 `<30%` 但赔率高、总账正收益，或百U内试错 | **只拿来看它在扫什么热点**，千万别无脑 1:1 跟，抗不住前面连亏 |
| **观察验证潜力组** | 其余刚达标但特征还不够极端的活跃号 | 只记录不触发正式核心信号，等跑出回测战绩再晋级 |

---

### 3. 盯住一群人：分组发信号、用人话改规则、不掺水回测

- **各自管各自的规则**：[monitor_bsc_signals.mjs](./scripts/monitor_bsc_signals.mjs) 严格按上面的分组代码计数，哪组归哪组，早鸟归早鸟、稳健归稳健，观察组绝不混进核心正式信号里充数。如果安全池清空了，宁可安静等待，也不回退去跑未清洗的原始名单。
- **不想改 JSON？用大白话改**：你可以直接说一句中文，让它翻译成规则文件和 Telegram 推送卡片模板：
  ```bash
  npm run rules:nl -- --prompt "盈利组5个核心地址2分钟内同买，市值50万以下，推送模板只要币名、合约、市值、人数、一句话总结" --apply
  ```
- **发出去的信号，自己算账验真假**：很多回测看着美，是因为拿最高价当卖出价。这里的 [replay_signal_journal.mjs](./scripts/replay_signal_journal.mjs) 把**真实抓到的固定时间点价格（`T+5m / 30m / 4h` 与晚 1 分钟价）**和**缺失补算**分得一清二楚，绝不用最高价假装成交；还会自动过滤流动性太薄、或者聪明钱刚买完自己就砸盘跑路的假阳性信号，把拖垮整组胜率的那几个地址揪出来，交给 [optimize_wallet_pool.mjs](./scripts/optimize_wallet_pool.mjs) 一键换血。

---

## 怎么跑起来

### 准备工作

1. Node.js `>= 20`
2. 装好并登录 OKX `onchainos` CLI（数据全走官方公开市场/组合接口，不需要你到处买第三方昂贵 API Key）：
   ```bash
   onchainos wallet login
   onchainos wallet status
   ```

### 日常 4 步流

```bash
# 1. 导地址（支持 .json / .csv / .txt）
npm run import-wallets -- examples/smart_wallets_input.example.json

# 2. 拉近 30 天链上战绩与仓位数据
npm run profiles

# 3. 自动洗池子、分出 5 个【信号组】，并在 data/groups/ 下生成每组独立文件
npm run wallet-groups

# 4. 定期跑回测 & 地址池换血淘汰
npm run replay:signals -- --compare-by signalGroup
npm run optimize:pool
npm run export-curated
```

如果你主打 **Solana**，前面加 `sol:` 就行：
```bash
npm run sol:import-wallets -- examples/solana_wallets_input.example.json
npm run sol:profiles
npm run sol:wallet-groups
npm run sol:optimize-pool
```

跑后台监控和每日复盘简报：
```bash
cp config/signal-rules.example.json config/signal-rules.json
cp deploy/server.env.example deploy/server.env
npm run monitor           # BSC 分组共振监控（默认仅观察模拟，不碰实盘）
npm run monitor:eth-meme  # ETH Meme 多源雷达
npm run brief:daily       # 每日 Alpha 与信号结构简报
```

---

## 本地测试（不发真实 TG、不碰真实资金）

```bash
npm run test:wallet-persona  # 钱包人设与 6 维度社交画像卡测试
npm run test:groups-3d       # 三维【信号组】分流与休眠排除测试
npm run test:replay          # 真实快照 vs 估算隔离、A-B 回测测试
npm run test:optimize-pool   # 地址池晋升、待复查与剔除测试
npm run test:rules-nl        # 中文自然语言转规则与 TG 模板测试
npm run test:e2e             # 导入 -> 清洗 -> 画像 -> 分组导出 -> 监控逻辑 -> 回测全链路测试
npm run test:eth-meme        # ETH Meme 雷达离线分级测试
```

---

## 安全底线

- 默认只做**链上数据分析、地址分组、信号提醒和质量回测**，不碰你的私钥，也不会帮你自动下单。
- `.env`、`deploy/server.env`、`config/signal-rules.json`、`data/` 等个人配置文件与运行数据全部在 `.gitignore` 里，不会上传仓库。
- 任何地址历史表现都不代表下一单稳赚，动手前请自己再核一遍合约安全、池子深度、筹码集中度和 Dev/Bundler 动向。

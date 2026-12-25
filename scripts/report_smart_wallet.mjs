import {
  dayMs,
  loadJson,
  finite,
  toMs,
  pct,
  mean,
  median,
  runOkxData,
  normalizeOkxOverview,
  normalizeOkxRecentPnl,
  normalizeOkxHistory,
  classifyWallet,
  profileLabel,
  describeWallet,
  signalGroupLabel,
  walletValueScore,
  walletTier,
  walletStyleLabel,
  walletPersona,
  buildWalletSocialCard,
} from "./lib_smart_wallets.mjs";
import { chainConfig, normalizeWalletAddress } from "./chain_config.mjs";

const TIME_FRAME_META = {
  "1": { code: "1", days: 1, label: "近1天" },
  "2": { code: "2", days: 3, label: "近3天" },
  "3": { code: "3", days: 7, label: "近7天" },
  "4": { code: "4", days: 30, label: "近1个月" },
  "5": { code: "5", days: 90, label: "近3个月" },
};

function resolveTimeFrame(argv) {
  const tfIdx = argv.indexOf("--time-frame");
  const daysIdx = argv.indexOf("--days");
  let raw = process.env.OKX_PROFILE_TIME_FRAME || "4";
  if (tfIdx >= 0 && argv[tfIdx + 1]) raw = argv[tfIdx + 1];
  else if (daysIdx >= 0 && argv[daysIdx + 1]) {
    const d = Number(argv[daysIdx + 1]);
    if (d <= 1) raw = "1";
    else if (d <= 3) raw = "2";
    else if (d <= 7) raw = "3";
    else if (d <= 30) raw = "4";
    else raw = "5";
  } else if (process.env.OKX_PROFILE_TIME_FRAME_DAYS && !process.env.OKX_PROFILE_TIME_FRAME) {
    const d = Number(process.env.OKX_PROFILE_TIME_FRAME_DAYS);
    raw = TIME_FRAME_META[String(d)] ? String(d) : d >= 60 ? "5" : d >= 20 ? "4" : "3";
  }
  return TIME_FRAME_META[String(raw)] || TIME_FRAME_META["4"];
}

const args = process.argv.slice(2);
const cfg = chainConfig();
const metaPath = process.env.SMART_WALLET_META_PATH || cfg.defaultMetaPath;
const walletScreenPath = process.env.WALLET_SCREEN_PATH || process.env.BSC_WALLET_SCREEN_PATH || cfg.defaultWalletScreenPath;
const okxChain = process.env.OKX_PROFILE_CHAIN || cfg.okxChain;
const tfMeta = resolveTimeFrame(args);
const compactMode = args.includes("--compact");
const socialMode = args.includes("--social");
const multiChain = !args.includes("--single-chain") && cfg.key !== "solana";
const nameIdx = args.indexOf("--name");
const customNickname = (nameIdx >= 0 && args[nameIdx + 1]) ? args[nameIdx + 1].trim() : "";
const walletArg = normalizeWalletAddress(args.find((arg, idx) => {
  if (arg.startsWith("--")) return false;
  const prev = args[idx - 1];
  return prev !== "--time-frame" && prev !== "--days" && prev !== "--name";
}), cfg);

if (!walletArg) {
  console.error("Usage: node scripts/report_smart_wallet.mjs <wallet-address> [--time-frame 4|5] [--days 30|90] [--name <nickname>] [--social] [--compact]");
  process.exit(1);
}

const metaJson = loadJson(metaPath, { wallets: [] });
const walletScreen = loadJson(walletScreenPath, {});
const meta = (metaJson.wallets || []).find((row) => normalizeWalletAddress(row.address, cfg) === walletArg) || {};
const balance = (walletScreen.keep || []).find((row) => normalizeWalletAddress(row.address, cfg) === walletArg) || {};

const overviewRes = runOkxData([
  "market", "portfolio-overview",
  "--address", walletArg,
  "--chain", okxChain,
  "--time-frame", tfMeta.code,
]);
if (!overviewRes.ok) {
  console.error(JSON.stringify({ ok: false, error: overviewRes.error }, null, 2));
  process.exit(1);
}

const recentRes = runOkxData([
  "market", "portfolio-recent-pnl",
  "--address", walletArg,
  "--chain", okxChain,
  "--limit", "50",
]);
const historyRes = runOkxData([
  "market", "portfolio-dex-history",
  "--address", walletArg,
  "--chain", okxChain,
  "--begin", String(Date.now() - tfMeta.days * dayMs),
  "--end", String(Date.now()),
], 25_000);

const chainFootprint = [];
if (multiChain) {
  for (const probeChain of ["bsc", "ethereum", "base"]) {
    if (probeChain === okxChain) {
      const ov = normalizeOkxOverview(overviewRes.data);
      chainFootprint.push({
        chain: probeChain,
        ok: true,
        realizedPnlUsd: finite(ov?.realizedPnlUsd),
        winRatePct: finite(ov?.winRatePct),
        buyCount: finite(ov?.buyTxCount),
        sellCount: finite(ov?.sellTxCount),
      });
    } else {
      const res = runOkxData(["market", "portfolio-overview", "--address", walletArg, "--chain", probeChain, "--time-frame", tfMeta.code], 15_000);
      if (res.ok) {
        const ov = normalizeOkxOverview(res.data);
        chainFootprint.push({
          chain: probeChain,
          ok: true,
          realizedPnlUsd: finite(ov?.realizedPnlUsd),
          winRatePct: finite(ov?.winRatePct),
          buyCount: finite(ov?.buyTxCount),
          sellCount: finite(ov?.sellTxCount),
        });
      } else {
        chainFootprint.push({
          chain: probeChain,
          ok: false,
          error: res.error || "query failed",
          realizedPnlUsd: 0,
          winRatePct: 0,
          buyCount: 0,
          sellCount: 0,
        });
      }
    }
  }
}

const overview = normalizeOkxOverview(overviewRes.data);
const recentPnl = normalizeOkxRecentPnl(recentRes.ok ? recentRes.data : []);
const history = normalizeOkxHistory(historyRes.ok ? historyRes.data : []);

const buyCount = finite(overview?.buyTxCount);
const sellCount = finite(overview?.sellTxCount);
const tradeCount = Math.max(finite(overview?.txCount), buyCount + sellCount, history.length);
const uniqueTokens = new Set([
  ...recentPnl.map((row) => row.token),
  ...history.map((row) => row.token),
]).size;
const repeatTokenMap = new Map();
for (const row of history.filter((row) => row.side === "1" || row.side.includes("buy"))) {
  repeatTokenMap.set(row.token, (repeatTokenMap.get(row.token) || 0) + 1);
}
const repeatBuyTokens = [...repeatTokenMap.values()].filter((count) => count >= 2).length;
const pnlBuckets = overview?.tokenCountByPnlPercent || {};
const bucketWins = finite(pnlBuckets.over500Percent) + finite(pnlBuckets.zeroTo500Percent);
const bucketLosses = finite(pnlBuckets.overMinus50Percent) + finite(pnlBuckets.zeroToMinus50Percent);
const profitableTokenCount = Math.max(bucketWins, recentPnl.filter((row) => finite(row.pnlUsd) > 0).length);
const losingTokenCount = Math.max(bucketLosses, recentPnl.filter((row) => finite(row.pnlUsd) < 0).length);
const entryMcs = history
  .filter((row) => row.side === "1" || row.side.includes("buy") || !row.side)
  .map((row) => finite(row.marketCapUsd))
  .filter((v) => v > 0);
const latestTradeTime = Math.max(
  ...history.map((row) => toMs(row.tradeTime)),
  ...recentPnl.map((row) => toMs(row.lastActiveTimestamp)),
  0,
);
const activeDaySet = new Set(
  history.map((row) => row.tradeTime ? new Date(toMs(row.tradeTime)).toISOString().slice(0, 10) : "").filter(Boolean)
);
const historyTruncated = buyCount + sellCount > history.length * 1.2;
const effectiveDays = Math.max(1, historyTruncated ? tfMeta.days : (activeDaySet.size || Math.min(tfMeta.days, 7)));

const metrics = {
  walletAddress: walletArg,
  chain: cfg.key,
  chainLabel: cfg.chainLabel,
  timeFrameCode: tfMeta.code,
  timeFrameDays: tfMeta.days,
  timeFrameLabel: tfMeta.label,
  walletName: String(meta.name || ""),
  walletEmoji: String(meta.emoji || ""),
  balanceNative: finite(balance.balanceNative ?? balance.balanceBnb ?? balance.balanceSol),
  balanceBnb: finite(balance.balanceBnb),
  balanceSol: finite(balance.balanceSol),
  nonce: finite(balance.nonce),
  tradeCount,
  buyCount,
  sellCount,
  buyRatioPct: pct(buyCount, Math.max(1, buyCount + sellCount)),
  avgBuyValueUsd: finite(overview?.avgBuyValueUsd),
  uniqueTokens,
  repeatBuyTokens,
  avgBuysPerToken: uniqueTokens ? buyCount / uniqueTokens : 0,
  totalRealizedPnlUsd: finite(overview?.realizedPnlUsd),
  avgRealizedPnlUsd: mean(recentPnl.map((row) => finite(row.realizedPnlUsd)).filter((v) => v !== 0)),
  winRatePct: finite(overview?.winRatePct),
  medianEntryMarketCapUsd: median(entryMcs),
  averageEntryMarketCapUsd: mean(entryMcs),
  latestTradeTime,
  latestTradeAgeHours: latestTradeTime ? (Date.now() - latestTradeTime) / 3600000 : 9999,
  recentActiveDays: activeDaySet.size,
  avgTradesPerDay: tradeCount / effectiveDays,
  profitableTokenCount,
  losingTokenCount,
  lowMcBuyPct: pct(finite(overview?.lowMcBuys), Math.max(1, finite(overview?.lowMcBuys) + finite(overview?.midMcBuys) + finite(overview?.highMcBuys))),
};

const cls = classifyWallet(metrics);
const valueScore = walletValueScore(metrics);
const tier = walletTier({ ...metrics, walletValueScore: valueScore });
const styleLabel = walletStyleLabel(metrics);
const persona = walletPersona({
  ...metrics,
  profile: cls.primary,
  labels: cls.labels,
  reliabilityScore: cls.reliabilityScore,
  walletValueScore: valueScore,
  walletTier: tier,
  walletStyleLabel: styleLabel,
});
const overviewWins = Array.isArray(overview?.topPnlTokenList) ? overview.topPnlTokenList.map((row) => ({
  token: String(row.tokenContractAddress || row.token || "").toLowerCase(),
  tokenSymbol: String(row.tokenSymbol || row.symbol || "UNKNOWN"),
  pnlUsd: finite(row.tokenPnLUsd || row.pnlUsd),
  totalPnlPercent: finite(row.tokenPnLPercent || row.totalPnlPercent),
})) : [];
const recentWins = [...recentPnl]
  .filter((row) => finite(row.pnlUsd) > 0)
  .sort((a, b) => finite(b.pnlUsd) - finite(a.pnlUsd))
  .map((row) => ({
    token: row.token,
    tokenSymbol: row.tokenSymbol,
    pnlUsd: finite(row.pnlUsd),
    totalPnlPercent: finite(row.totalPnlPercent),
  }));
const topWins = (overviewWins.length ? overviewWins : recentWins).slice(0, 3);

const socialPortrait = buildWalletSocialCard({
  metrics: { ...metrics, walletValueScore: valueScore, updatedAtText: "刚刚更新" },
  persona,
  topWins,
  tfLabel: tfMeta.label,
  chainFootprint,
  nickname: customNickname || metrics.walletName,
});
const socialCard = socialPortrait.text;

const report = {
  generatedAt: new Date().toISOString(),
  chain: cfg.key,
  chainLabel: cfg.chainLabel,
  timeFrame: tfMeta,
  walletAddress: walletArg,
  walletName: metrics.walletName,
  walletEmoji: metrics.walletEmoji,
  profile: cls.primary,
  profileLabel: profileLabel(cls.primary),
  signalGroup: signalGroupLabel(cls.primary),
  reliabilityScore: cls.reliabilityScore,
  walletValueScore: valueScore,
  walletTier: tier,
  walletStyleLabel: styleLabel,
  walletPersona: persona,
  personaName: persona.personaName,
  personaCode: persona.personaCode,
  personaIdentity: persona.identity,
  personaConfidence: persona.confidence,
  humanScore: persona.humanScore,
  botScore: persona.botScore,
  copyabilityScore: persona.ability.copyability,
  trackingPool: persona.tracking.pool,
  walletDecision: persona.decision,
  decisionGrade: persona.decision.grade,
  decisionVerdict: persona.decision.verdict,
  trustScore: persona.decision.trustScore,
  watchMode: persona.decision.watchMode,
  watchModeLabel: persona.decision.watchModeLabel,
  socialScore: socialPortrait.score,
  socialPortrait,
  socialCard,
  compactCard: socialCard,
  chainFootprint,
  summary: describeWallet({ ...metrics, profile: cls.primary, walletValueScore: valueScore, walletTier: tier, walletStyleLabel: styleLabel, walletPersona: persona }),
  metrics,
  topWins,
  overview,
};

console.log((compactMode || socialMode) ? socialCard : JSON.stringify(report, null, 2));

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { finite, loadJson, mean, median, runOkxData, saveJson } from "./lib_smart_wallets.mjs";

const args = process.argv.slice(2);
const selfTest = args.includes("--self-test");
const enrichLive = args.includes("--enrich");
const journalPath = argValue("--journal", process.env.SIGNAL_JOURNAL_PATH || process.env.ETH_SIGNAL_JOURNAL_PATH || "data/eth_meme_signal_journal.ndjson");
const outPath = argValue("--out", process.env.SIGNAL_REPLAY_OUT || "data/signal_replay_report.json");
const compareBy = argValue("--compare-by", "signalGroup");
const minLiquidityUsd = Number(argValue("--min-liq", process.env.REPLAY_MIN_LIQUIDITY_USD || 10_000));
const maxSoldRatioPct = Number(argValue("--max-sold", process.env.REPLAY_MAX_SOLD_RATIO_PCT || 70));
const chain = argValue("--chain", process.env.SMART_WALLET_CHAIN || "ethereum");

function argValue(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

function loadNdjson(filePath) {
  try {
    return fs.readFileSync(filePath, "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } catch {
    return [];
  }
}

function saveNdjson(filePath, rows) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
}

function pctReturn(entryPrice, targetPrice) {
  const e = finite(entryPrice);
  const t = finite(targetPrice);
  if (e <= 0 || t <= 0) return null;
  return ((t - e) / e) * 100;
}

function estimateDelayedReturn(entryPrice, snapshots, delaySec, liquidityUsd) {
  const direct = {
    15: snapshots.price15s,
    60: snapshots.price1m,
    180: snapshots.price3m,
  }[delaySec];
  // Strictly use fixed-horizon exit prices (never peakPrice) so backtests are not inflated
  const fixedExit = finite(snapshots.price30m || snapshots.price4h || snapshots.price5m || snapshots.latestPrice);
  if (fixedExit <= 0 || finite(entryPrice) <= 0) return { returnPct: null, mode: "missing" };

  if (finite(direct) > 0 && finite(snapshots.price30m || snapshots.price4h || snapshots.latestPrice) > 0) {
    return { returnPct: Number((((fixedExit - direct) / direct) * 100).toFixed(2)), mode: "observed" };
  }

  // Conservative latency + slippage discount when intermediate tick snapshots are unavailable
  const price5m = finite(snapshots.price5m);
  const move5mPct = price5m > 0 ? Math.max(0, ((price5m - entryPrice) / entryPrice) * 100) : 0;
  const delayFactor = delaySec === 15 ? 0.12 : delaySec === 60 ? 0.35 : 0.6;
  const liqPenaltyPct = finite(liquidityUsd) > 0 && finite(liquidityUsd) < 25_000 ? 3.5 : 1.5;
  const assumedEntry = entryPrice * (1 + (move5mPct * delayFactor + liqPenaltyPct) / 100);
  return {
    returnPct: Number((((fixedExit - assumedEntry) / assumedEntry) * 100).toFixed(2)),
    mode: "estimated",
  };
}

export function evaluateSignalRow(row, options = {}) {
  const minLiq = finite(options.minLiquidityUsd, 10_000);
  const maxSold = finite(options.maxSoldRatioPct, 70);
  const replay = row.replay || row.performance || {};
  const entryPrice = finite(row.priceUsd || row.entryPriceUsd || replay.entryPriceUsd);
  const snapshots = {
    price15s: finite(replay.price15s),
    price1m: finite(replay.price1m),
    price3m: finite(replay.price3m),
    price5m: finite(replay.price5m),
    price30m: finite(replay.price30m),
    price4h: finite(replay.price4h),
    peakPrice: finite(replay.peakPrice),
    lowPrice: finite(replay.lowPrice),
    latestPrice: finite(replay.latestPrice),
  };

  const liquidityUsd = finite(row.liquidityUsd ?? replay.liquidityUsd);
  const soldRatioPercent = finite(row.soldRatioPercent ?? replay.soldRatioPercent, 0);
  const unCopyableReasons = [];
  if (liquidityUsd > 0 && liquidityUsd < minLiq) unCopyableReasons.push(`流动性不足($${Math.round(liquidityUsd)} < $${Math.round(minLiq)})`);
  if (soldRatioPercent > maxSold) unCopyableReasons.push(`触发钱包已卖出${soldRatioPercent.toFixed(0)}%`);
  if (entryPrice <= 0) unCopyableReasons.push("缺少触发价");

  const ret5m = pctReturn(entryPrice, snapshots.price5m);
  const ret30m = pctReturn(entryPrice, snapshots.price30m);
  const ret4h = pctReturn(entryPrice, snapshots.price4h);
  const observedTargets = [snapshots.price5m, snapshots.price30m, snapshots.price4h, snapshots.peakPrice, snapshots.latestPrice].filter((v) => v > 0);
  const peakPrice = snapshots.peakPrice > 0 ? snapshots.peakPrice : (observedTargets.length ? Math.max(...observedTargets) : 0);
  const lowPrice = snapshots.lowPrice > 0 ? snapshots.lowPrice : (observedTargets.length ? Math.min(...observedTargets) : 0);
  const peakReturnPct = pctReturn(entryPrice, peakPrice);
  const maxDrawdownPct = pctReturn(entryPrice, lowPrice);

  const d15 = estimateDelayedReturn(entryPrice, snapshots, 15, liquidityUsd);
  const d60 = estimateDelayedReturn(entryPrice, snapshots, 60, liquidityUsd);
  const d180 = estimateDelayedReturn(entryPrice, snapshots, 180, liquidityUsd);

  // Use fixed-horizon return (T+30m / T+4h / T+5m / latest) for hit evaluation, keeping peakReturnPct separate
  const fixedHorizonReturn = ret30m ?? ret4h ?? ret5m ?? pctReturn(entryPrice, snapshots.latestPrice);
  const hasObservedFixedExit = [snapshots.price30m, snapshots.price4h, snapshots.price5m].some((v) => v > 0);
  const replayDataMode = (d60.mode === "observed" && hasObservedFixedExit)
    ? "observed"
    : fixedHorizonReturn !== null
      ? "estimated"
      : "missing";

  const copyable = unCopyableReasons.length === 0;
  const hit20 = copyable && fixedHorizonReturn !== null && fixedHorizonReturn >= 20;
  const hit50 = copyable && fixedHorizonReturn !== null && fixedHorizonReturn >= 50;
  const severeLoss = fixedHorizonReturn !== null && fixedHorizonReturn <= -30;

  return {
    token: String(row.token || "").toLowerCase(),
    symbol: row.symbol || "UNKNOWN",
    at: row.at || "",
    signalGroup: row.signalGroup || row.groupName || (Array.isArray(row.sources) && row.sources.length ? [...row.sources].sort().join("+") : "default"),
    sourceCombo: Array.isArray(row.sources) && row.sources.length ? [...row.sources].sort().join("+") : "unknown",
    signalGrade: row.signalGrade || "unknown",
    minWalletsBucket: Number(row.triggerWalletCount || 0) >= 3 ? ">=3钱包" : "2钱包",
    wallets: Array.isArray(row.wallets) ? row.wallets.map((w) => String(w).toLowerCase()) : [],
    entryPriceUsd: entryPrice,
    liquidityUsd,
    soldRatioPercent,
    copyable,
    unCopyableReasons,
    replayDataMode,
    return5mPct: ret5m !== null ? Number(ret5m.toFixed(2)) : null,
    return30mPct: ret30m !== null ? Number(ret30m.toFixed(2)) : null,
    return4hPct: ret4h !== null ? Number(ret4h.toFixed(2)) : null,
    fixedHorizonReturnPct: fixedHorizonReturn !== null ? Number(fixedHorizonReturn.toFixed(2)) : null,
    peakReturnPct: peakReturnPct !== null ? Number(peakReturnPct.toFixed(2)) : null,
    maxDrawdownPct: maxDrawdownPct !== null ? Number(maxDrawdownPct.toFixed(2)) : null,
    delayed15sReturnPct: d15.returnPct,
    delayed1mReturnPct: d60.returnPct,
    delayed3mReturnPct: d180.returnPct,
    delayedMode: d60.mode,
    hit20,
    hit50,
    severeLoss,
  };
}

function groupKeyOf(evaluated, field) {
  if (field === "sourceCombo") return evaluated.sourceCombo;
  if (field === "signalGrade") return evaluated.signalGrade;
  if (field === "minWallets") return evaluated.minWalletsBucket;
  return evaluated.signalGroup;
}

export function buildReplayReport(rows, options = {}) {
  const field = options.compareBy || "signalGroup";
  const evaluated = rows.map((row) => evaluateSignalRow(row, options));
  const groupsMap = new Map();
  const walletMap = new Map();

  for (const item of evaluated) {
    const key = groupKeyOf(item, field) || "default";
    const list = groupsMap.get(key) || [];
    list.push(item);
    groupsMap.set(key, list);

    for (const wallet of item.wallets) {
      const stat = walletMap.get(wallet) || {
        walletAddress: wallet,
        participatedSignals: 0,
        copyableSignals: 0,
        hits20: 0,
        severeLosses: 0,
        unCopyableCount: 0,
        peakReturns: [],
        delayed1mReturns: [],
      };
      stat.participatedSignals += 1;
      if (item.copyable) stat.copyableSignals += 1;
      else stat.unCopyableCount += 1;
      if (item.hit20) stat.hits20 += 1;
      if (item.severeLoss) stat.severeLosses += 1;
      if (item.peakReturnPct !== null) stat.peakReturns.push(item.peakReturnPct);
      if (item.delayed1mReturnPct !== null) stat.delayed1mReturns.push(item.delayed1mReturnPct);
      walletMap.set(wallet, stat);
    }
  }

  const abComparison = [...groupsMap.entries()].map(([group, items]) => {
    const withReplay = items.filter((i) => i.fixedHorizonReturnPct !== null);
    const observedItems = withReplay.filter((i) => i.replayDataMode === "observed" && i.copyable);
    const estimatedItems = withReplay.filter((i) => i.replayDataMode === "estimated" && i.copyable);
    const primaryItems = observedItems.length ? observedItems : estimatedItems;
    const delayed1mObserved = observedItems.map((i) => i.delayed1mReturnPct).filter((v) => v !== null);
    const delayed1mPrimary = primaryItems.map((i) => i.delayed1mReturnPct).filter((v) => v !== null);
    const drawdowns = withReplay.map((i) => i.maxDrawdownPct).filter((v) => v !== null);
    const hit20Count = primaryItems.filter((i) => i.hit20).length;
    const hit50Count = primaryItems.filter((i) => i.hit50).length;
    const lossCount = withReplay.filter((i) => i.severeLoss).length;

    return {
      group,
      totalSignals: items.length,
      copyableSignals: items.filter((i) => i.copyable).length,
      observedSignalsCount: observedItems.length,
      estimatedSignalsCount: estimatedItems.length,
      evaluationBasis: observedItems.length ? "observed_snapshots" : "estimated_fallback",
      evaluatedWithPrice: withReplay.length,
      hitRate20Pct: primaryItems.length ? Number(((hit20Count / primaryItems.length) * 100).toFixed(1)) : 0,
      hitRate50Pct: primaryItems.length ? Number(((hit50Count / primaryItems.length) * 100).toFixed(1)) : 0,
      severeLossRatePct: withReplay.length ? Number(((lossCount / withReplay.length) * 100).toFixed(1)) : 0,
      medianFixedExitReturnPct: Number(median(primaryItems.map((i) => i.fixedHorizonReturnPct)).toFixed(1)),
      medianPeakReturnPct: Number(median(primaryItems.map((i) => i.peakReturnPct)).toFixed(1)),
      medianDelayed1mReturnPct: Number(median(delayed1mObserved.length ? delayed1mObserved : delayed1mPrimary).toFixed(1)),
      avgMaxDrawdownPct: Number(mean(drawdowns).toFixed(1)),
    };
  }).sort((a, b) => b.hitRate20Pct - a.hitRate20Pct || b.medianDelayed1mReturnPct - a.medianDelayed1mReturnPct);

  const walletContribution = [...walletMap.values()].map((stat) => {
    const hitRatePct = stat.copyableSignals ? (stat.hits20 / stat.copyableSignals) * 100 : 0;
    const lossRatePct = stat.participatedSignals ? (stat.severeLosses / stat.participatedSignals) * 100 : 0;
    const unCopyableRatePct = stat.participatedSignals ? (stat.unCopyableCount / stat.participatedSignals) * 100 : 0;
    const medianPeak = median(stat.peakReturns);
    const dragScore = Math.round(lossRatePct * 0.6 + unCopyableRatePct * 0.4 - hitRatePct * 0.3);
    return {
      walletAddress: stat.walletAddress,
      participatedSignals: stat.participatedSignals,
      copyableSignals: stat.copyableSignals,
      hitRate20Pct: Number(hitRatePct.toFixed(1)),
      severeLossRatePct: Number(lossRatePct.toFixed(1)),
      unCopyableRatePct: Number(unCopyableRatePct.toFixed(1)),
      medianPeakReturnPct: Number(medianPeak.toFixed(1)),
      medianDelayed1mReturnPct: Number(median(stat.delayed1mReturns).toFixed(1)),
      dragScore,
      verdict: stat.participatedSignals >= 2 && (dragScore >= 20 || (hitRatePct < 25 && lossRatePct >= 50))
        ? "拖累信号质量，建议降权或剔除"
        : hitRatePct >= 55 && stat.participatedSignals >= 2
          ? "正贡献核心地址"
          : "继续观察",
    };
  }).sort((a, b) => b.dragScore - a.dragScore);

  const winnerGroup = abComparison[0] || null;
  const recommendations = [];
  if (abComparison.length >= 2) {
    const top = abComparison[0];
    const bottom = abComparison[abComparison.length - 1];
    recommendations.push(
      `分组 A-B 对照：${top.group}（+20%命中率 ${top.hitRate20Pct}%，晚1分钟中位收益 ${top.medianDelayed1mReturnPct}%）明显优于 ${bottom.group}（命中率 ${bottom.hitRate20Pct}%）。`
    );
  }
  const dragWallets = walletContribution.filter((w) => w.verdict.includes("拖累"));
  if (dragWallets.length) {
    recommendations.push(`回测发现 ${dragWallets.length} 个拖累地址（${dragWallets.slice(0, 3).map((w) => w.walletAddress.slice(0, 8)).join("、")}），建议移出安全信号池。`);
  }
  const unCopyableCount = evaluated.filter((e) => !e.copyable).length;
  if (unCopyableCount > 0) {
    recommendations.push(`共有 ${unCopyableCount}/${evaluated.length} 条信号因流动性不足或触发钱包已砸盘被标记为不可跟单，未计入有效胜率。`);
  }

  return {
    generatedAt: new Date().toISOString(),
    compareBy: field,
    totalSignals: evaluated.length,
    copyableSignals: evaluated.filter((e) => e.copyable).length,
    winnerGroup: winnerGroup ? winnerGroup.group : null,
    abComparison,
    walletContribution,
    recommendations,
    signals: evaluated,
  };
}

function enrichJournalWithLivePrices(rows) {
  const okxChainIndex = chain === "solana" ? "501" : chain === "bsc" ? "56" : "1";
  const pending = rows.filter((row) => row.token && (!row.replay?.latestPrice));
  if (!pending.length) return rows;

  const uniqueTokens = [...new Set(pending.map((r) => String(r.token).toLowerCase()))].slice(0, 30);
  const tokenParam = uniqueTokens.map((t) => `${okxChainIndex}:${t}`).join(",");
  const res = runOkxData(["market", "prices", "--tokens", tokenParam], 20_000);
  if (!res.ok) return rows;

  const list = Array.isArray(res.data) ? res.data : Array.isArray(res.data?.data) ? res.data.data : [];
  const priceMap = new Map();
  for (const item of list) {
    const addr = String(item.tokenContractAddress || item.tokenAddress || "").toLowerCase();
    if (addr) priceMap.set(addr, finite(item.price || item.priceUsd));
  }

  return rows.map((row) => {
    const latest = priceMap.get(String(row.token || "").toLowerCase());
    if (!latest || latest <= 0) return row;
    return {
      ...row,
      replay: {
        ...(row.replay || {}),
        latestPrice: latest,
        enrichedAt: new Date().toISOString(),
      },
    };
  });
}

function runSelfTest() {
  const fixture = [
    {
      at: "2026-12-24T10:00:00Z",
      token: "0xtoken_win_1",
      symbol: "ALPHA",
      signalGroup: "A组_盈利组",
      signalGrade: "confirm",
      triggerWalletCount: 3,
      wallets: ["0xgood1", "0xgood2", "0xgood3"],
      priceUsd: 0.01,
      liquidityUsd: 85_000,
      soldRatioPercent: 12,
      replay: { price1m: 0.011, price5m: 0.013, price30m: 0.019, price4h: 0.024, peakPrice: 0.026, lowPrice: 0.0095 },
    },
    {
      at: "2026-12-24T12:00:00Z",
      token: "0xtoken_win_2",
      symbol: "BETA",
      signalGroup: "A组_盈利组",
      signalGrade: "setup",
      triggerWalletCount: 4,
      wallets: ["0xgood1", "0xgood2", "0xgood4"],
      priceUsd: 0.02,
      liquidityUsd: 120_000,
      soldRatioPercent: 18,
      replay: { price1m: 0.021, price5m: 0.024, price30m: 0.032, price4h: 0.028, peakPrice: 0.036, lowPrice: 0.018 },
    },
    {
      at: "2026-12-24T14:00:00Z",
      token: "0xtoken_loss_1",
      symbol: "RUG1",
      signalGroup: "B组_热点组",
      signalGrade: "late",
      triggerWalletCount: 2,
      wallets: ["0xbad1", "0xbad2"],
      priceUsd: 0.05,
      liquidityUsd: 45_000,
      soldRatioPercent: 35,
      replay: { price1m: 0.052, price5m: 0.04, price30m: 0.025, price4h: 0.01, peakPrice: 0.053, lowPrice: 0.01 },
    },
    {
      at: "2026-12-24T15:00:00Z",
      token: "0xtoken_thin",
      symbol: "THIN",
      signalGroup: "B组_热点组",
      signalGrade: "setup",
      triggerWalletCount: 2,
      wallets: ["0xbad1", "0xbad2"],
      priceUsd: 0.01,
      liquidityUsd: 3_500,
      soldRatioPercent: 82,
      replay: { price1m: 0.015, price5m: 0.02, price30m: 0.008, price4h: 0.004, peakPrice: 0.02, lowPrice: 0.004 },
    },
  ];

  const report = buildReplayReport(fixture, { compareBy: "signalGroup", minLiquidityUsd: 10_000, maxSoldRatioPct: 70 });
  assert.equal(report.totalSignals, 4);
  assert.equal(report.copyableSignals, 3);
  assert.equal(report.winnerGroup, "A组_盈利组");
  assert.equal(report.abComparison[0].observedSignalsCount, 2);
  assert.equal(report.abComparison[0].estimatedSignalsCount, 0);
  assert.equal(report.abComparison[0].hitRate20Pct, 100);
  assert.ok(report.abComparison[0].medianDelayed1mReturnPct > 0);
  assert.equal(report.signals[3].copyable, false);
  assert.ok(report.walletContribution.some((w) => w.walletAddress === "0xbad1" && w.verdict.includes("拖累")));
  console.log(JSON.stringify({ ok: true, selfTest: true, summary: report.recommendations, abComparison: report.abComparison }, null, 2));
}

if (selfTest) {
  runSelfTest();
} else if (process.argv[1] && process.argv[1].endsWith("replay_signal_journal.mjs")) {
  let rows = loadNdjson(journalPath);
  if (enrichLive && rows.length) {
    rows = enrichJournalWithLivePrices(rows);
    saveNdjson(journalPath, rows);
  }
  const report = buildReplayReport(rows, { compareBy, minLiquidityUsd, maxSoldRatioPct });
  saveJson(outPath, report);
  console.log(JSON.stringify({
    ok: true,
    journalPath,
    outPath,
    totalSignals: report.totalSignals,
    copyableSignals: report.copyableSignals,
    winnerGroup: report.winnerGroup,
    abComparison: report.abComparison,
    recommendations: report.recommendations,
  }, null, 2));
}

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { finite, isSafeSignalCandidate, loadJson, saveJson, classifyWalletStatus } from "./lib_smart_wallets.mjs";
import { chainConfig } from "./chain_config.mjs";

const args = process.argv.slice(2);
const selfTest = args.includes("--self-test");
const cfg = chainConfig();
const profilesPath = argValue("--profiles", process.env.SMART_WALLET_PROFILES_PATH || cfg.defaultProfilesPath);
const replayPath = argValue("--replay", process.env.SIGNAL_REPLAY_OUT || "data/signal_replay_report.json");
const outReportPath = argValue("--out", process.env.POOL_OPTIMIZATION_OUT || "data/wallet_pool_optimization_report.json");
const outJsonPath = argValue("--curated-json", process.env.CURATED_WALLETS_JSON_PATH || cfg.defaultCuratedJsonPath);
const outTxtPath = argValue("--curated-txt", process.env.CURATED_WALLETS_TXT_PATH || cfg.defaultCuratedTxtPath);
const maxStaleHours = Number(argValue("--max-stale-hours", 72));

function argValue(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

export function optimizeWalletPool(profiles, replayReport = null, options = {}) {
  const staleLimit = finite(options.maxStaleHours, 72);
  const replayByWallet = new Map();
  if (replayReport && Array.isArray(replayReport.walletContribution)) {
    for (const row of replayReport.walletContribution) {
      replayByWallet.set(String(row.walletAddress || "").toLowerCase(), row);
    }
  }

  const evaluated = (profiles || []).map((row) => {
    const addr = String(row.walletAddress || "").toLowerCase();
    const replay = replayByWallet.get(addr) || null;
    const valueScore = finite(row.walletValueScore);
    const trustScore = finite(row.trustScore ?? row.walletDecision?.trustScore ?? row.walletPersona?.decision?.trustScore);
    const copyability = finite(row.walletPersona?.ability?.copyability, 50);
    const botScore = finite(row.botScore ?? row.walletPersona?.botScore);
    const latestAgeHours = finite(row.latestTradeAgeHours, 9999);
    const winRatePct = finite(row.winRatePct);
    const pnl = finite(row.totalRealizedPnlUsd);
    const dragScore = replay ? finite(replay.dragScore) : 0;

    const compositePoolScore = Math.round(
      valueScore * 0.45
      + trustScore * 0.25
      + copyability * 0.15
      + (latestAgeHours <= 24 ? 10 : latestAgeHours <= staleLimit ? 4 : -15)
      + (replay ? Math.max(-25, Math.min(15, (replay.hitRate20Pct - 40) * 0.3 - dragScore * 0.4)) : 0)
    );

    const cleanStatus = classifyWalletStatus(row);
    const pruneReasons = [];
    if (!cleanStatus.active && cleanStatus.reason) pruneReasons.push(cleanStatus.reason);
    if (replay && replay.participatedSignals >= 2 && (dragScore >= 20 || replay.verdict?.includes("拖累"))) {
      pruneReasons.push(`信号回测拖累整组(命中率${replay.hitRate20Pct}%/拖累分${dragScore})`);
    }

    const wasSafe = isSafeSignalCandidate(row);
    let action = "keep_observe";
    if (cleanStatus.reviewRequired && !pruneReasons.some((r) => r.includes("拖累"))) {
      action = "pending_review";
    } else if (pruneReasons.length > 0) {
      action = wasSafe ? "demote_or_prune" : "prune";
    } else if (compositePoolScore >= 70 && pnl > 0 && winRatePct >= 40 && latestAgeHours <= staleLimit) {
      action = wasSafe ? "keep_core" : "promote_to_core";
    } else if (wasSafe && latestAgeHours > staleLimit) {
      action = "demote_to_observe";
      pruneReasons.push(`超过 ${staleLimit}h 未交易，暂降级观察`);
    }

    return {
      walletAddress: addr,
      walletName: row.walletName || "",
      signalGroup: row.signalGroup || row.profileLabel || "观察组",
      personaName: row.personaName || row.walletPersona?.personaName || "",
      decisionGrade: row.decisionGrade || row.walletDecision?.grade || "",
      walletValueScore: valueScore,
      trustScore,
      copyability,
      winRatePct,
      totalRealizedPnlUsd: pnl,
      latestTradeAgeHours: latestAgeHours,
      cleanStatus: cleanStatus.status,
      replayStats: replay,
      compositePoolScore,
      action,
      reasons: pruneReasons,
    };
  }).sort((a, b) => b.compositePoolScore - a.compositePoolScore || b.totalRealizedPnlUsd - a.totalRealizedPnlUsd);

  const keepCore = evaluated.filter((w) => w.action === "keep_core");
  const promoteToCore = evaluated.filter((w) => w.action === "promote_to_core");
  const demoteToObserve = evaluated.filter((w) => w.action === "demote_to_observe" || w.action === "demote_or_prune");
  const pendingReview = evaluated.filter((w) => w.action === "pending_review");
  const pruneAddresses = evaluated.filter((w) => w.action === "prune" || w.action === "demote_or_prune");
  const curatedPool = [...keepCore, ...promoteToCore].sort((a, b) => b.compositePoolScore - a.compositePoolScore);

  return {
    generatedAt: new Date().toISOString(),
    totalInputWallets: evaluated.length,
    curatedCount: curatedPool.length,
    summary: {
      keepCore: keepCore.length,
      promoteToCore: promoteToCore.length,
      demoteToObserve: demoteToObserve.length,
      pendingReview: pendingReview.length,
      pruneAddresses: pruneAddresses.length,
    },
    curatedPool,
    promoteToCore,
    demoteToObserve,
    pendingReview,
    pruneAddresses,
    rankedAll: evaluated,
  };
}

function runSelfTest() {
  const sampleProfiles = [
    {
      walletAddress: "0xcore_good",
      walletName: "核心盈利1号",
      walletValueScore: 86,
      trustScore: 84,
      reliabilityScore: 95,
      walletTier: "核心",
      profile: "ten_k_profit_champion",
      winRatePct: 62,
      totalRealizedPnlUsd: 24_000,
      tradeCount: 55,
      latestTradeAgeHours: 5,
      personaName: "稳健盈利派",
      decisionGrade: "A",
      walletPersona: { ability: { copyability: 82 }, botScore: 15 },
    },
    {
      walletAddress: "0xobserve_star",
      walletName: "观察池新星",
      walletValueScore: 76,
      trustScore: 75,
      reliabilityScore: 88,
      walletTier: "观察",
      profile: "hundred_x_hunter",
      winRatePct: 55,
      totalRealizedPnlUsd: 9_200,
      tradeCount: 40,
      latestTradeAgeHours: 8,
      personaName: "早期叙事猎人",
      decisionGrade: "B",
      walletPersona: { ability: { copyability: 78 }, botScore: 20 },
    },
    {
      walletAddress: "0xbad_drag",
      walletName: "退化拖累号",
      walletValueScore: 78,
      trustScore: 72,
      reliabilityScore: 92,
      walletTier: "核心",
      profile: "hot_meme_sniper",
      winRatePct: 48,
      totalRealizedPnlUsd: 4_500,
      tradeCount: 45,
      latestTradeAgeHours: 12,
      personaName: "热点切换手",
      decisionGrade: "B",
      walletPersona: { ability: { copyability: 60 }, botScore: 30 },
    },
    {
      walletAddress: "0xzombie",
      walletName: "沉睡旧号",
      walletValueScore: 35,
      trustScore: 30,
      reliabilityScore: 40,
      walletTier: "剔除",
      profile: "sleeping_zombie",
      winRatePct: 25,
      totalRealizedPnlUsd: -1_800,
      tradeCount: 20,
      latestTradeAgeHours: 420,
      personaName: "沉睡旧钱包",
      decisionGrade: "D",
      walletPersona: { ability: { copyability: 15 }, botScore: 10 },
    },
  ];
  const sampleReplay = {
    walletContribution: [
      { walletAddress: "0xcore_good", participatedSignals: 4, hitRate20Pct: 75, dragScore: -10, verdict: "正贡献核心地址" },
      { walletAddress: "0xbad_drag", participatedSignals: 3, hitRate20Pct: 0, dragScore: 42, verdict: "拖累信号质量，建议降权或剔除" },
    ],
  };

  const result = optimizeWalletPool(sampleProfiles, sampleReplay, { maxStaleHours: 72 });
  assert.equal(result.curatedCount, 2);
  assert.equal(result.promoteToCore[0].walletAddress, "0xobserve_star");
  assert.ok(result.pruneAddresses.some((w) => w.walletAddress === "0xzombie"));
  assert.ok(result.pruneAddresses.some((w) => w.walletAddress === "0xbad_drag"));
  console.log(JSON.stringify({ ok: true, selfTest: true, summary: result.summary, curated: result.curatedPool.map((w) => w.walletAddress) }, null, 2));
}

if (selfTest) {
  runSelfTest();
} else if (process.argv[1] && process.argv[1].endsWith("optimize_wallet_pool.mjs")) {
  const profilesJson = loadJson(profilesPath, { profiles: [] });
  const profiles = Array.isArray(profilesJson.profiles) ? profilesJson.profiles : [];
  const replayJson = loadJson(replayPath, null);
  const result = optimizeWalletPool(profiles, replayJson, { maxStaleHours });

  fs.mkdirSync(path.dirname(outReportPath), { recursive: true });
  saveJson(outReportPath, result);
  saveJson(outJsonPath, {
    generatedAt: result.generatedAt,
    chain: cfg.key,
    chainLabel: cfg.chainLabel,
    total: result.curatedCount,
    wallets: result.curatedPool,
  });
  fs.writeFileSync(outTxtPath, `${result.curatedPool.map((row) => row.walletAddress).join("\n")}\n`);

  console.log(JSON.stringify({
    ok: true,
    chain: cfg.key,
    profilesPath,
    outReportPath,
    outJsonPath,
    outTxtPath,
    summary: result.summary,
  }, null, 2));
}

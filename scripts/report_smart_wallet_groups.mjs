import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  loadJson,
  finite,
  signalGroupLabel,
  isPositiveSignalProfile,
  isSafeSignalCandidate,
  classifySignalGroup3D,
} from "./lib_smart_wallets.mjs";
import { chainConfig } from "./chain_config.mjs";

const args = process.argv.slice(2);
const selfTest = args.includes("--self-test");
const cfg = chainConfig();
const profilesArgIdx = args.indexOf("--profiles");
const profilesPath = (profilesArgIdx >= 0 && args[profilesArgIdx + 1])
  ? args[profilesArgIdx + 1]
  : (process.env.SMART_WALLET_PROFILES_PATH || cfg.defaultProfilesPath);
const outArgIdx = args.indexOf("--out");
const outPath = (outArgIdx >= 0 && args[outArgIdx + 1])
  ? args[outArgIdx + 1]
  : (process.env.SMART_WALLET_GROUPS_PATH || cfg.defaultGroupsPath);
const exportDirArgIdx = args.indexOf("--export-dir");
const exportDir = (exportDirArgIdx >= 0 && args[exportDirArgIdx + 1])
  ? args[exportDirArgIdx + 1]
  : (process.env.GROUP_EXPORT_DIR || "data/groups");
const skipGroupExport = args.includes("--no-export-groups");

export function buildGroupedOutput(profiles, chainMeta = cfg) {
  const groups = {};
  const signalGroups3DMap = new Map();
  const excludedWallets = [];

  for (const row of profiles) {
    const profile = String(row.profile || "watch_only");
    const bucket = signalGroupLabel(profile);
    const group3d = classifySignalGroup3D(row);

    const enriched = {
      walletAddress: row.walletAddress,
      walletName: row.walletName || "",
      walletEmoji: row.walletEmoji || "",
      profile,
      profileLabel: row.profileLabel,
      reliabilityScore: finite(row.reliabilityScore),
      walletValueScore: finite(row.walletValueScore),
      walletTier: row.walletTier || "",
      walletStyleLabel: row.walletStyleLabel || "",
      personaName: row.personaName || row.walletPersona?.personaName || "",
      personaIdentity: row.personaIdentity || row.walletPersona?.identity || "",
      personaConfidence: finite(row.personaConfidence ?? row.walletPersona?.confidence),
      trackingPool: row.trackingPool || row.walletPersona?.tracking?.pool || "",
      decisionGrade: row.decisionGrade || row.walletDecision?.grade || row.walletPersona?.decision?.grade || "",
      decisionVerdict: row.decisionVerdict || row.walletDecision?.verdict || row.walletPersona?.decision?.verdict || "",
      trustScore: finite(row.trustScore ?? row.walletDecision?.trustScore ?? row.walletPersona?.decision?.trustScore),
      watchModeLabel: row.watchModeLabel || row.walletDecision?.watchModeLabel || row.walletPersona?.decision?.watchModeLabel || "",
      avgBuyValueUsd: finite(row.avgBuyValueUsd ?? row.okxOverview?.avgBuyValueUsd),
      totalRealizedPnlUsd: finite(row.totalRealizedPnlUsd),
      winRatePct: finite(row.winRatePct),
      lowMcBuyPct: finite(row.lowMcBuyPct),
      analysisSummary: row.analysisSummary || "",
      latestTradeIso: row.latestTradeIso || "",
      latestTradeAgeHours: finite(row.latestTradeAgeHours, 9999),
      winRateTier: group3d.winRateTier,
      habitStyle: group3d.habitStyle,
      positionSizeTier: group3d.positionSizeTier,
      signalGroup3D: group3d.signalGroupName,
      signalGroup3DCode: group3d.groupCode,
      followMode: group3d.followMode,
      triggerRule: group3d.triggerRule,
      positionAdvice: group3d.positionAdvice,
      activeInSignalPool: group3d.active,
      excludeReason: group3d.excludeReason,
    };

    if (!groups[bucket]) groups[bucket] = [];
    groups[bucket].push(enriched);

    if (!group3d.active) {
      excludedWallets.push(enriched);
      continue;
    }

    const entry = signalGroups3DMap.get(group3d.groupCode) || {
      groupCode: group3d.groupCode,
      groupName: group3d.signalGroupName,
      followMode: group3d.followMode,
      triggerRule: group3d.triggerRule,
      positionAdvice: group3d.positionAdvice,
      count: 0,
      wallets: [],
    };
    entry.wallets.push(enriched);
    entry.count = entry.wallets.length;
    signalGroups3DMap.set(group3d.groupCode, entry);
  }

  for (const key of Object.keys(groups)) {
    groups[key].sort((a, b) => (
      b.walletValueScore - a.walletValueScore
      || b.reliabilityScore - a.reliabilityScore
      || b.totalRealizedPnlUsd - a.totalRealizedPnlUsd
    ));
  }

  const signalGroups3D = [...signalGroups3DMap.values()].map((grp) => ({
    ...grp,
    wallets: grp.wallets.sort((a, b) => b.walletValueScore - a.walletValueScore || b.totalRealizedPnlUsd - a.totalRealizedPnlUsd),
    avgWinRatePct: Number((grp.wallets.reduce((s, w) => s + w.winRatePct, 0) / grp.wallets.length).toFixed(1)),
    totalRealizedPnlUsd: Math.round(grp.wallets.reduce((s, w) => s + w.totalRealizedPnlUsd, 0)),
  })).sort((a, b) => b.count - a.count || b.totalRealizedPnlUsd - a.totalRealizedPnlUsd);

  const signalPool = profiles
    .filter((row) => isPositiveSignalProfile(String(row.profile || "")))
    .map((row) => {
      const group3d = classifySignalGroup3D(row);
      return {
        walletAddress: row.walletAddress,
        walletName: row.walletName || "",
        walletEmoji: row.walletEmoji || "",
        profile: row.profile,
        profileLabel: row.profileLabel,
        reliabilityScore: finite(row.reliabilityScore),
        walletValueScore: finite(row.walletValueScore),
        walletTier: row.walletTier || "",
        walletStyleLabel: row.walletStyleLabel || "",
        personaName: row.personaName || row.walletPersona?.personaName || "",
        personaIdentity: row.personaIdentity || row.walletPersona?.identity || "",
        personaConfidence: finite(row.personaConfidence ?? row.walletPersona?.confidence),
        trackingPool: row.trackingPool || row.walletPersona?.tracking?.pool || "",
        decisionGrade: row.decisionGrade || row.walletDecision?.grade || row.walletPersona?.decision?.grade || "",
        decisionVerdict: row.decisionVerdict || row.walletDecision?.verdict || row.walletPersona?.decision?.verdict || "",
        trustScore: finite(row.trustScore ?? row.walletDecision?.trustScore ?? row.walletPersona?.decision?.trustScore),
        watchModeLabel: row.watchModeLabel || row.walletDecision?.watchModeLabel || row.walletPersona?.decision?.watchModeLabel || "",
        emotionWeight: finite(row.emotionWeight, 1),
        winRatePct: finite(row.winRatePct),
        avgBuyValueUsd: finite(row.avgBuyValueUsd ?? row.okxOverview?.avgBuyValueUsd),
        totalRealizedPnlUsd: finite(row.totalRealizedPnlUsd),
        analysisSummary: row.analysisSummary || "",
        signalGroup3D: group3d.signalGroupName,
        signalGroup3DCode: group3d.groupCode,
        followMode: group3d.followMode,
        safeCandidate: isSafeSignalCandidate(row) && group3d.active,
      };
    })
    .sort((a, b) => b.walletValueScore - a.walletValueScore || b.reliabilityScore - a.reliabilityScore);

  const safeSignalPool = signalPool.filter((row) => row.safeCandidate);
  const excludedSignalPool = signalPool.filter((row) => !row.safeCandidate);

  const tgTemplate = {
    title: `${chainMeta.shortLabel} 聪明钱分组信号`,
    triggerRule: "按胜率 × 习惯 × 仓位体量拆成不同【信号组】，同组内安全地址集中买入时按各自组别规则提醒",
    fields: [
      "分组名",
      "代币名/合约",
      "触发地址数量",
      "触发地址名单",
      "综合情绪分",
      "建议动作",
    ],
  };

  return {
    generatedAt: new Date().toISOString(),
    chain: chainMeta.key,
    chainLabel: chainMeta.chainLabel,
    totalProfiles: profiles.length,
    activeCount: profiles.length - excludedWallets.length,
    excludedCount: excludedWallets.length,
    groupNames: Object.keys(groups),
    signalGroups3D,
    excludedWallets,
    pendingReviewWallets: excludedWallets.filter((w) => w.excludeReason && /失败|0笔|未知|不足/.test(w.excludeReason)),
    groups,
    signalPool,
    safeSignalPool,
    excludedSignalPool,
    telegramTemplate: tgTemplate,
    safetyRules: [
      "先剔除超过14天不活跃、高频亏损噪音、botScore>=75 的地址",
      "有效地址按 胜率 × 交易习惯 × 仓位体量 自动归入差异化【信号组】",
      "小仓赔率组默认只做题材发现，大中仓稳健组可做主力确认跟单",
    ],
  };
}

function runSelfTest() {
  const fixture = [
    {
      walletAddress: "0xsteady_big",
      walletName: "大仓稳健1",
      profile: "ten_k_profit_champion",
      walletValueScore: 95,
      reliabilityScore: 100,
      walletTier: "核心",
      winRatePct: 68,
      totalRealizedPnlUsd: 42_000,
      avgBuyValueUsd: 1_500,
      avgTradesPerDay: 3,
      lowMcBuyPct: 40,
      tradeCount: 60,
      latestTradeAgeHours: 2,
    },
    {
      walletAddress: "0xearly_sniper",
      walletName: "早鸟打新1",
      profile: "hundred_x_hunter",
      walletValueScore: 92,
      reliabilityScore: 95,
      walletTier: "核心",
      winRatePct: 42,
      totalRealizedPnlUsd: 18_000,
      avgBuyValueUsd: 220,
      avgTradesPerDay: 6,
      lowMcBuyPct: 98,
      tradeCount: 45,
      latestTradeAgeHours: 1,
    },
    {
      walletAddress: "0xodds_small",
      walletName: "小仓赔率1",
      profile: "hot_meme_sniper",
      walletValueScore: 76,
      reliabilityScore: 90,
      walletTier: "观察",
      winRatePct: 15.4,
      totalRealizedPnlUsd: 1_900,
      avgBuyValueUsd: 68,
      avgTradesPerDay: 5,
      lowMcBuyPct: 98,
      tradeCount: 38,
      latestTradeAgeHours: 0.5,
    },
    {
      walletAddress: "0xdead_zombie",
      walletName: "休眠废号",
      profile: "sleeping_zombie",
      walletValueScore: 25,
      reliabilityScore: 30,
      walletTier: "剔除",
      winRatePct: 18,
      totalRealizedPnlUsd: -2_000,
      avgBuyValueUsd: 50,
      avgTradesPerDay: 0.1,
      tradeCount: 20,
      latestTradeAgeHours: 500,
    },
  ];
  const output = buildGroupedOutput(fixture);
  assert.equal(output.totalProfiles, 4);
  assert.equal(output.activeCount, 3);
  assert.equal(output.excludedCount, 1);
  assert.ok(output.signalGroups3D.some((g) => g.groupCode === "steady_main_confirm"));
  assert.ok(output.signalGroups3D.some((g) => g.groupCode === "early_sniper_scout"));
  assert.ok(output.signalGroups3D.some((g) => g.groupCode === "small_odds_radar"));
  console.log(JSON.stringify({
    ok: true,
    selfTest: true,
    activeCount: output.activeCount,
    excludedCount: output.excludedCount,
    signalGroups3D: output.signalGroups3D.map((g) => ({
      groupName: g.groupName,
      count: g.count,
      followMode: g.followMode,
      wallets: g.wallets.map((w) => w.walletAddress),
    })),
  }, null, 2));
}

function csvEscape(value) {
  const s = String(value ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

export function exportSignalGroupsFiles(output, targetDir) {
  fs.mkdirSync(targetDir, { recursive: true });
  const exportedFiles = [];
  for (const grp of output.signalGroups3D || []) {
    const base = path.join(targetDir, grp.groupCode);
    const jsonFile = `${base}.json`;
    const txtFile = `${base}.txt`;
    const csvFile = `${base}.csv`;

    fs.writeFileSync(jsonFile, JSON.stringify({
      generatedAt: output.generatedAt,
      chain: output.chain,
      groupCode: grp.groupCode,
      groupName: grp.groupName,
      followMode: grp.followMode,
      triggerRule: grp.triggerRule,
      count: grp.count,
      wallets: grp.wallets,
    }, null, 2));

    fs.writeFileSync(txtFile, `${grp.wallets.map((w) => w.walletAddress).join("\n")}\n`);

    const csvHeader = "address,name,winRatePct,totalRealizedPnlUsd,avgBuyValueUsd,winRateTier,habitStyle,positionSizeTier,signalGroup3D";
    const csvRows = grp.wallets.map((w) => [
      w.walletAddress,
      w.walletName,
      w.winRatePct,
      w.totalRealizedPnlUsd,
      w.avgBuyValueUsd,
      w.winRateTier,
      w.habitStyle,
      w.positionSizeTier,
      w.signalGroup3D,
    ].map(csvEscape).join(","));
    fs.writeFileSync(csvFile, `${[csvHeader, ...csvRows].join("\n")}\n`);

    exportedFiles.push({ groupCode: grp.groupCode, jsonFile, txtFile, csvFile });
  }
  return exportedFiles;
}

if (selfTest) {
  runSelfTest();
} else if (process.argv[1] && process.argv[1].endsWith("report_smart_wallet_groups.mjs")) {
  const json = loadJson(profilesPath, { profiles: [] });
  const profiles = Array.isArray(json.profiles) ? json.profiles : [];
  const output = buildGroupedOutput(profiles, cfg);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(output, null, 2));
  const exportedGroupFiles = skipGroupExport ? [] : exportSignalGroupsFiles(output, exportDir);
  console.log(JSON.stringify({
    outPath,
    exportDir: skipGroupExport ? null : exportDir,
    exportedGroupFiles,
    chain: cfg.key,
    totalProfiles: output.totalProfiles,
    activeCount: output.activeCount,
    excludedCount: output.excludedCount,
    signalGroups3D: output.signalGroups3D.map((g) => ({
      groupName: g.groupName,
      count: g.count,
      avgWinRatePct: g.avgWinRatePct,
      totalRealizedPnlUsd: g.totalRealizedPnlUsd,
      followMode: g.followMode,
      triggerRule: g.triggerRule,
      wallets: g.wallets.map((w) => ({
        address: w.walletAddress,
        name: w.walletName,
        winRateTier: w.winRateTier,
        habitStyle: w.habitStyle,
        positionSizeTier: w.positionSizeTier,
      })),
    })),
    excludedWallets: output.excludedWallets.map((w) => ({
      address: w.walletAddress,
      name: w.walletName,
      reason: w.excludeReason,
    })),
    safeSignalPoolSize: output.safeSignalPool.length,
  }, null, 2));
}

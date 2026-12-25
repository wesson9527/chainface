import { classifySignalGroup3D, finite } from "./lib_smart_wallets.mjs";

export const GROUP_ALIAS_TO_CODE = {
  steady_main_confirm: "steady_main_confirm",
  "稳健主力确认组": "steady_main_confirm",
  "稳健主力组": "steady_main_confirm",
  "盈利组": "steady_main_confirm",
  "主力组": "steady_main_confirm",
  ten_k_profit_champion: "steady_main_confirm",

  conviction_swing: "conviction_swing",
  "信仰加仓波段组": "conviction_swing",
  "信仰加仓组": "conviction_swing",
  "加仓组": "conviction_swing",
  conviction_reloader: "conviction_swing",

  early_sniper_scout: "early_sniper_scout",
  "早鸟低市值打新组": "early_sniper_scout",
  "早鸟打新组": "early_sniper_scout",
  "早鸟组": "early_sniper_scout",
  "百倍组": "early_sniper_scout",
  hundred_x_hunter: "early_sniper_scout",

  small_odds_radar: "small_odds_radar",
  "小仓赔率扫链组": "small_odds_radar",
  "赔率扫链组": "small_odds_radar",
  "热点组": "small_odds_radar",
  hot_meme_sniper: "small_odds_radar",

  observe_potential: "observe_potential",
  "观察验证组": "observe_potential",
  "混合潜力观察组": "observe_potential",
};

export const GROUP_CODE_TO_LABEL = {
  steady_main_confirm: "稳健主力确认组",
  conviction_swing: "信仰加仓波段组",
  early_sniper_scout: "早鸟低市值打新组",
  small_odds_radar: "小仓赔率扫链组",
  observe_potential: "观察验证组",
};

export const FORMAL_CORE_GROUP_CODES = new Set([
  "steady_main_confirm",
  "conviction_swing",
  "early_sniper_scout",
  "small_odds_radar",
]);

export function normalizeGroupCode(raw) {
  const key = String(raw || "").trim();
  return GROUP_ALIAS_TO_CODE[key] || key;
}

export function groupDisplayLabel(code) {
  return GROUP_CODE_TO_LABEL[code] || code || "未知组";
}

/**
 * Resolve tracked wallets strictly from curated/safe 3D groups without falling back
 * to unfiltered raw address lists when the safe pool is empty.
 */
export function loadSafeTrackedWalletsFromGroups(groupJson = {}, options = {}) {
  const observeEnabled = options.observeSignalEnabled !== false;
  const targetGroups = Array.isArray(options.targetGroups) && options.targetGroups.length
    ? new Set(options.targetGroups.map(normalizeGroupCode))
    : null;

  const wallets = [];
  if (Array.isArray(groupJson.signalGroups3D) && groupJson.signalGroups3D.length) {
    for (const grp of groupJson.signalGroups3D) {
      const code = normalizeGroupCode(grp.groupCode || grp.groupName);
      if (code === "observe_potential" && !observeEnabled) continue;
      if (targetGroups && code !== "observe_potential" && !targetGroups.has(code)) continue;
      for (const w of grp.wallets || []) {
        if (w.activeInSignalPool === false) continue;
        const addr = String(w.walletAddress || "").toLowerCase();
        if (addr) wallets.push(addr);
      }
    }
    return [...new Set(wallets)];
  }

  const pool = [
    ...(Array.isArray(groupJson.safeSignalPool) ? groupJson.safeSignalPool : []),
    ...(observeEnabled && Array.isArray(groupJson.observeSignalPool) ? groupJson.observeSignalPool : []),
  ];
  for (const row of pool) {
    const addr = String(row.walletAddress || "").toLowerCase();
    if (!addr) continue;
    if (targetGroups) {
      const code = normalizeGroupCode(row.signalGroup3DCode || row.signalGroup3D || row.profile);
      if (!targetGroups.has(code)) continue;
    }
    wallets.push(addr);
  }
  return [...new Set(wallets)];
}

/**
 * Compute 3D Signal Group co-buy statistics with per-group thresholds, strict separation
 * of observe_potential, and targetGroups filtering.
 */
export function groupedProfileStats3D(event, config = {}) {
  const minPrivateWallets = finite(config.minPrivateWallets, 2);
  const strongPrivateWallets = finite(config.strongPrivateWallets, Math.max(3, minPrivateWallets + 1));
  const sameGroupRequired = config.sameGroupRequired !== false;
  const crossGroupObserveEnabled = config.crossGroupObserveEnabled !== false;
  const observeSignalEnabled = config.observeSignalEnabled !== false;
  const observeMinWallets = finite(config.observeMinWallets, 2);
  const observeSameGroupRequired = config.observeSameGroupRequired !== false;
  const observeRequireExternalConfirm = config.observeRequireExternalConfirm === true;
  const groupRules = config.groupRules || {};
  const targetGroups = Array.isArray(config.targetGroups) && config.targetGroups.length
    ? new Set(config.targetGroups.map(normalizeGroupCode))
    : null;

  const profiles = event.smartWalletProfiles || [];
  const counts = {};
  const coreCounts = {};
  const walletsByGroup = {};
  const labelByGroup = {};

  for (const row of profiles) {
    const g3d = row.signalGroup3DCode
      ? { groupCode: row.signalGroup3DCode, signalGroupName: row.signalGroup3D || groupDisplayLabel(row.signalGroup3DCode), active: row.activeInSignalPool !== false }
      : classifySignalGroup3D(row);
    const code = normalizeGroupCode(g3d.groupCode);
    if (!g3d.active || code === "excluded_noise" || code === "pending_review") continue;

    counts[code] = (counts[code] || 0) + 1;
    labelByGroup[code] = groupDisplayLabel(code);
    walletsByGroup[code] = walletsByGroup[code] || [];
    walletsByGroup[code].push(String(row.walletAddress || "").toLowerCase());

    // observe_potential NEVER counts toward formal core signals
    if (FORMAL_CORE_GROUP_CODES.has(code)) {
      if (!targetGroups || targetGroups.has(code)) {
        coreCounts[code] = (coreCounts[code] || 0) + 1;
      }
    }
  }

  const activeGroups = Object.entries(counts).map(([code, count]) => {
    const rule = groupRules[code] || groupRules[groupDisplayLabel(code)] || {};
    const requiredWallets = finite(rule.minWallets, minPrivateWallets);
    const coreCount = coreCounts[code] || 0;
    const isFormalGroup = FORMAL_CORE_GROUP_CODES.has(code) && (!targetGroups || targetGroups.has(code));
    return {
      profile: code,
      groupCode: code,
      label: labelByGroup[code] || groupDisplayLabel(code),
      count,
      coreCount,
      requiredWallets,
      isFormalGroup,
      wallets: walletsByGroup[code] || [],
      rule,
    };
  }).sort((a, b) => b.coreCount - a.coreCount || b.count - a.count);

  const qualifiedGroups = activeGroups.filter((g) => g.isFormalGroup && g.coreCount >= g.requiredWallets);
  const observeQualifiedGroups = activeGroups.filter((g) => g.count >= observeMinWallets);
  const topFormal = qualifiedGroups[0] || activeGroups.find((g) => g.isFormalGroup) || {};
  const topProfile = topFormal.groupCode || "";
  const topCount = Number(topFormal.coreCount || 0);
  const effectiveMinForTop = Number(topFormal.requiredWallets || minPrivateWallets);

  const activeGroupCount = activeGroups.length;
  const qualifiedGroupCount = qualifiedGroups.length;
  const observeQualifiedGroupCount = observeQualifiedGroups.length;
  const crossGroupCount = activeGroups.reduce((sum, g) => sum + g.count, 0);
  const crossGroupCoreCount = Object.values(coreCounts).reduce((sum, c) => sum + c, 0);
  const sources = new Set(event.sources || [event.source]);
  const externalConfirm = ["okx", "gmgn_smartmoney", "gmgn_market", "gmgn_trending", "fourmeme", "binance_meme", "binance_topic"]
    .some((s) => sources.has(s));

  const observeTop = activeGroups[0] || {};
  const observeTopProfile = observeTop.groupCode || "";
  const observeTopCount = Number(observeTop.count || 0);

  const qualifies = sameGroupRequired
    ? qualifiedGroupCount >= 1
    : crossGroupCoreCount >= minPrivateWallets;

  const observeQualifies = !qualifies
    && observeSignalEnabled
    && (!observeRequireExternalConfirm || externalConfirm)
    && (observeSameGroupRequired ? observeTopCount >= observeMinWallets : crossGroupCount >= observeMinWallets);

  const signalLevel = qualifiedGroupCount >= 2 ? "多组强信号"
    : qualifies && (topCount >= strongPrivateWallets || externalConfirm) ? "强信号"
    : qualifies ? "正式信号"
    : observeQualifies ? "观察信号"
    : crossGroupObserveEnabled && activeGroupCount >= 2 && crossGroupCoreCount >= minPrivateWallets ? "跨组观察"
    : profiles.length >= 1 ? "观察信号"
    : "无信号";

  const triggerMode = qualifiedGroupCount >= 2 ? "multi_group"
    : qualifies ? (sameGroupRequired ? "same_group" : "cross_group_formal")
    : observeQualifies ? "observe_group"
    : crossGroupObserveEnabled && activeGroupCount >= 2 ? "cross_group_observe"
    : "observe";

  const matchedRule = qualifiedGroups[0]?.rule || {};

  return {
    counts,
    coreCounts,
    walletsByProfile: walletsByGroup,
    activeGroups,
    qualifiedGroups,
    observeQualifiedGroups,
    activeGroupCount,
    qualifiedGroupCount,
    observeQualifiedGroupCount,
    crossGroupCount,
    crossGroupCoreCount,
    topProfile,
    topCount,
    effectiveMinForTop,
    observeTopProfile,
    observeTopCount,
    triggerCount: profiles.length,
    externalConfirm,
    signalLevel,
    triggerMode,
    qualifies,
    observeQualifies,
    matchedGroupRule: matchedRule,
  };
}

/**
 * Enforce private-pool / per-group marketCap, liquidity, and soldRatio rules.
 */
export function evaluatePrivateSignalRules(event, groupedStats, privateRules = {}) {
  const groupRule = groupedStats?.matchedGroupRule || {};
  const maxMc = finite(groupRule.maxMarketCapUsd ?? privateRules.maxMarketCapUsd, 0);
  const minLiq = finite(groupRule.minLiquidityUsd ?? privateRules.minLiquidityUsd, 0);
  const maxSold = finite(groupRule.maxSoldRatioPercent ?? privateRules.maxSoldRatioPercent, 100);

  const mc = finite(event.currentMarketCapUsd || event.marketCapUsd);
  const liq = finite(event.currentLiquidityUsd || event.liquidityUsd);
  const sold = finite(event.soldRatioPercent, 0);
  const reasons = [];

  if (maxMc > 0 && mc > 0 && mc > maxMc) reasons.push(`市值 $${Math.round(mc)} > 规则上限 $${Math.round(maxMc)}`);
  if (minLiq > 0 && liq > 0 && liq < minLiq) reasons.push(`池子 $${Math.round(liq)} < 规则下限 $${Math.round(minLiq)}`);
  if (maxSold < 100 && sold > maxSold) reasons.push(`已卖出 ${sold}% > 规则上限 ${maxSold}%`);

  return { ok: reasons.length === 0, reasons, applied: { maxMc, minLiq, maxSold } };
}

/**
 * Render Telegram message respecting signalRules.template when configured.
 */
export function renderConfiguredTelegramSignal({ event, groupedStats, template = {}, namesText = "", fallbackText = "" }) {
  if (!template || !Array.isArray(template.fields) || !template.fields.length) return fallbackText;
  const title = template.title || (event.alertOnly ? "BSC 观察信号" : "聪明钱分组共振提醒");
  const groupName = groupedStats?.topProfile ? groupDisplayLabel(groupedStats.topProfile)
    : groupedStats?.observeTopProfile ? groupDisplayLabel(groupedStats.observeTopProfile)
    : (event.sentimentGroup?.label || "观察组");

  const fmtUsdSimple = (v) => {
    const n = finite(v);
    if (!n) return "n/a";
    if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
    if (n >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
    return `$${n.toFixed(0)}`;
  };

  const fieldMap = {
    token: `🪙 <b>${event.symbol || "UNKNOWN"}</b> ｜ ${event.name || event.symbol || "UNKNOWN"}`,
    contract: `🔗 合约：<code>${event.token || "n/a"}</code>`,
    group: `📌 分组：${groupName}（${groupedStats?.signalLevel || "信号"}）`,
    wallets: `🧠 触发：<b>${groupedStats?.topCount || groupedStats?.triggerCount || 0}</b> 个地址${namesText ? `（${namesText}）` : ""}`,
    marketCapUsd: `📊 市值：${fmtUsdSimple(event.currentMarketCapUsd || event.marketCapUsd)}`,
    liquidityUsd: `💧 池子：${fmtUsdSimple(event.currentLiquidityUsd || event.liquidityUsd)}`,
    soldRatioPercent: `📉 已卖出：${finite(event.soldRatioPercent, 0).toFixed(0)}%`,
    holders: `👥 持有人：${event.currentHolders || event.holders || "n/a"}`,
    sentiment: `🔥 情绪分：${event.sentimentGroup?.score ?? "n/a"}`,
    remark: `📝 备注：${event.qualitySummary || event.reason || "命中自定义分组规则，仅供观察"}`,
  };

  const lines = [`${event.alertOnly ? "👀" : "🚨"} <b>${title}</b>`, ""];
  for (const key of template.fields) {
    if (fieldMap[key]) lines.push(fieldMap[key]);
  }
  return lines.join("\n");
}

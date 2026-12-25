import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseWalletInputText } from "./import_smart_wallets.mjs";
import { chainConfig } from "./chain_config.mjs";
import {
  classifyWalletStatus,
  classifySignalGroup3D,
  buildWalletSocialCard,
  walletPersona,
  walletValueScore,
  walletTier,
  classifyWallet,
} from "./lib_smart_wallets.mjs";
import { buildGroupedOutput, exportSignalGroupsFiles } from "./report_smart_wallet_groups.mjs";
import { translateNaturalLanguageToRules } from "./nl_to_signal_rules.mjs";
import {
  loadSafeTrackedWalletsFromGroups,
  groupedProfileStats3D,
  evaluatePrivateSignalRules,
  renderConfiguredTelegramSignal,
} from "./bsc_signal_logic.mjs";
import { evaluateSignalRow, buildReplayReport } from "./replay_signal_journal.mjs";

const cfg = chainConfig();

// 1. Batch import test (CSV + TXT + JSON deduplication & invalid filtering)
const csvText = [
  "address,name,emoji",
  "0x1111111111111111111111111111111111111111,稳健1号,🐋",
  "0x1111111111111111111111111111111111111111,重复行,",
  "not_an_address,坏地址,",
  "0x2222222222222222222222222222222222222222,早鸟1号,🎯",
].join("\n");
const csvParsed = parseWalletInputText(csvText, cfg, "wallets.csv");
assert.equal(csvParsed.validRows.length, 2);
assert.equal(csvParsed.duplicatesRemoved, 1);
assert.equal(csvParsed.invalidRows.length, 1);

const txtParsed = parseWalletInputText(
  "0x3333333333333333333333333333333333333333\n0x4444444444444444444444444444444444444444\nbad_addr",
  cfg,
  "wallets.txt",
);
assert.equal(txtParsed.validRows.length, 2);
assert.equal(txtParsed.invalidRows.length, 1);

// 2. Cleaning edge cases (0 trades, 1 trade, API failure, unknown trade time, confirmed dormant)
const zeroTrades = classifyWalletStatus({ tradeCount: 0, buyCount: 0, sellCount: 0, latestTradeAgeHours: 1, okxAvailable: true });
assert.equal(zeroTrades.active, false);
assert.equal(zeroTrades.status, "zero_trades");

const oneTrade = classifyWalletStatus({ tradeCount: 1, buyCount: 1, sellCount: 0, latestTradeTime: Date.now() - 3600_000, latestTradeAgeHours: 1, okxAvailable: true });
assert.equal(oneTrade.active, false);
assert.equal(oneTrade.status, "thin_sample");

const apiFailed = classifyWalletStatus({ tradeCount: 0, okxAvailable: false, okxError: "timeout", latestTradeAgeHours: 9999 });
assert.equal(apiFailed.active, false);
assert.equal(apiFailed.status, "data_fetch_failed");
assert.equal(apiFailed.reviewRequired, true);
assert.ok(!apiFailed.reason.includes("休眠"));

const safeUnknownTime = classifyWalletStatus({ tradeCount: 25, safeCandidate: true, latestTradeTime: 0, latestTradeAgeHours: 9999 });
assert.equal(safeUnknownTime.status, "active_valid");
const nonSafeUnknownTime = classifyWalletStatus({ tradeCount: 25, latestTradeTime: 0, latestTradeAgeHours: 9999 });
assert.equal(nonSafeUnknownTime.status, "unknown_trade_time");
assert.equal(nonSafeUnknownTime.active, false);

const confirmedDormant = classifyWalletStatus({ tradeCount: 40, safeCandidate: true, latestTradeTime: Date.now() - 20 * 86400_000, latestTradeAgeHours: 20 * 24 });
assert.equal(confirmedDormant.status, "confirmed_dormant");
assert.equal(confirmedDormant.active, false);

// 3. Social portrait with custom nickname + partial chain coverage
const portraitMetrics = {
  walletAddress: "0x7e8fb0392542812476d9f2d0d71c01d1fa0776c5",
  chainLabel: "BNB Chain",
  tradeCount: 186,
  buyCount: 98,
  sellCount: 88,
  avgBuyValueUsd: 226,
  totalRealizedPnlUsd: 20486,
  winRatePct: 41,
  medianEntryMarketCapUsd: 6000,
  latestTradeTime: Date.now() - 360_000,
  latestTradeAgeHours: 0.1,
  avgTradesPerDay: 6.2,
  lowMcBuyPct: 99,
};
const cls = classifyWallet(portraitMetrics);
const vScore = walletValueScore(portraitMetrics);
const persona = walletPersona({
  ...portraitMetrics,
  profile: cls.primary,
  labels: cls.labels,
  reliabilityScore: cls.reliabilityScore,
  walletValueScore: vScore,
  walletTier: walletTier({ ...portraitMetrics, walletValueScore: vScore }),
});
const socialCard = buildWalletSocialCard({
  metrics: { ...portraitMetrics, walletValueScore: vScore },
  persona,
  topWins: [
    { tokenSymbol: "中国人能飞", pnlUsd: 12000, totalPnlPercent: 1992 },
    { tokenSymbol: "躺赢", pnlUsd: 4200, totalPnlPercent: 386 },
  ],
  tfLabel: "近3个月",
  nickname: "wick李",
  chainFootprint: [
    { chain: "bsc", ok: true, buyCount: 98, sellCount: 88, realizedPnlUsd: 20486 },
    { chain: "ethereum", ok: false, error: "rate limit" },
    { chain: "base", ok: true, buyCount: 12, sellCount: 8, realizedPnlUsd: 350 },
  ],
});
assert.ok(socialCard.displayTitle.startsWith("wick李｜"));
assert.equal(socialCard.chainCoverage.text, "2/3 条链");
assert.ok(socialCard.text.includes("画像可信度：中"));
assert.ok(socialCard.text.includes("有效交易样本：186 笔"));

// 4. 3D Grouping + per-group JSON/TXT/CSV export
const profiles = [
  {
    walletAddress: "0xaaaa000000000000000000000000000000000001",
    walletName: "稳健1",
    profile: "ten_k_profit_champion",
    walletValueScore: 92,
    reliabilityScore: 98,
    walletTier: "核心",
    winRatePct: 65,
    totalRealizedPnlUsd: 35_000,
    avgBuyValueUsd: 900,
    avgTradesPerDay: 3,
    lowMcBuyPct: 40,
    tradeCount: 50,
    latestTradeTime: Date.now() - 3600_000,
    latestTradeAgeHours: 1,
  },
  {
    walletAddress: "0xaaaa000000000000000000000000000000000002",
    walletName: "稳健2",
    profile: "ten_k_profit_champion",
    walletValueScore: 89,
    reliabilityScore: 96,
    walletTier: "核心",
    winRatePct: 58,
    totalRealizedPnlUsd: 22_000,
    avgBuyValueUsd: 650,
    avgTradesPerDay: 4,
    lowMcBuyPct: 45,
    tradeCount: 42,
    latestTradeTime: Date.now() - 7200_000,
    latestTradeAgeHours: 2,
  },
  {
    walletAddress: "0xbbbb000000000000000000000000000000000003",
    walletName: "早鸟1",
    profile: "hundred_x_hunter",
    walletValueScore: 85,
    reliabilityScore: 92,
    walletTier: "核心",
    winRatePct: 42,
    totalRealizedPnlUsd: 16_000,
    avgBuyValueUsd: 240,
    avgTradesPerDay: 6,
    lowMcBuyPct: 98,
    tradeCount: 60,
    latestTradeTime: Date.now() - 1800_000,
    latestTradeAgeHours: 0.5,
  },
  {
    walletAddress: "0xcccc000000000000000000000000000000000004",
    walletName: "观察1",
    profile: "balanced_scout",
    walletValueScore: 68,
    reliabilityScore: 80,
    walletTier: "观察",
    winRatePct: 44,
    totalRealizedPnlUsd: 1_200,
    avgBuyValueUsd: 200,
    avgTradesPerDay: 2,
    lowMcBuyPct: 50,
    tradeCount: 25,
    latestTradeTime: Date.now() - 3600_000,
    latestTradeAgeHours: 1,
  },
];
const groupedOutput = buildGroupedOutput(profiles, cfg);
assert.equal(groupedOutput.activeCount, 4);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mmc-groups-"));
const exported = exportSignalGroupsFiles(groupedOutput, tmpDir);
assert.ok(exported.length >= 3);
assert.ok(fs.existsSync(exported[0].jsonFile));
assert.ok(fs.existsSync(exported[0].txtFile));
assert.ok(fs.existsSync(exported[0].csvFile));
fs.rmSync(tmpDir, { recursive: true, force: true });

// 5. Real-time monitor 3D rules & no raw fallback when empty
assert.deepEqual(loadSafeTrackedWalletsFromGroups({ signalGroups3D: [], safeSignalPool: [] }), []);

const byAddr = new Map(profiles.map((p) => [p.walletAddress, { ...p, ...classifySignalGroup3D(p), signalGroup3DCode: classifySignalGroup3D(p).groupCode }]));
const makeEvent = (addrs) => ({
  token: "0xdeadbeef",
  symbol: "TEST",
  name: "Test Token",
  sources: ["private"],
  currentMarketCapUsd: 250_000,
  currentLiquidityUsd: 40_000,
  soldRatioPercent: 10,
  smartWalletProfiles: addrs.map((a) => byAddr.get(a)),
});

// Scenario A: 2 steady_main_confirm -> formal signal
const s1 = groupedProfileStats3D(makeEvent([
  "0xaaaa000000000000000000000000000000000001",
  "0xaaaa000000000000000000000000000000000002",
]), { minPrivateWallets: 2, sameGroupRequired: true });
assert.equal(s1.qualifies, true);
assert.equal(s1.topProfile, "steady_main_confirm");
assert.equal(s1.signalLevel, "正式信号");

// Scenario B: 1 steady + 1 early -> NOT same-group formal signal
const s2 = groupedProfileStats3D(makeEvent([
  "0xaaaa000000000000000000000000000000000001",
  "0xbbbb000000000000000000000000000000000003",
]), { minPrivateWallets: 2, sameGroupRequired: true });
assert.equal(s2.qualifies, false);

// Scenario C: 1 early + 1 observe_potential -> observe_potential must NOT count toward formal core signals
const s3 = groupedProfileStats3D(makeEvent([
  "0xbbbb000000000000000000000000000000000003",
  "0xcccc000000000000000000000000000000000004",
]), { minPrivateWallets: 2, sameGroupRequired: false });
assert.equal(s3.qualifies, false);
assert.equal(s3.crossGroupCoreCount, 1);

// 6. NL Rules parsing + Monitor enforcement + Custom TG Template
const nlRules = translateNaturalLanguageToRules("盈利组5个核心地址2分钟内同买，市值50万以下，推送模板只要币名、合约、市值、人数、一句话总结");
assert.equal(nlRules.private.minWallets, 5);
assert.deepEqual(nlRules.private.targetGroups, ["steady_main_confirm"]);
const sUnder5 = groupedProfileStats3D(makeEvent([
  "0xaaaa000000000000000000000000000000000001",
  "0xaaaa000000000000000000000000000000000002",
]), {
  minPrivateWallets: nlRules.private.minWallets,
  sameGroupRequired: true,
  groupRules: nlRules.private.groupRules,
  targetGroups: nlRules.private.targetGroups,
});
assert.equal(sUnder5.qualifies, false);

const overMcEvent = makeEvent(["0xaaaa000000000000000000000000000000000001", "0xaaaa000000000000000000000000000000000002"]);
overMcEvent.currentMarketCapUsd = 900_000;
const ruleGate = evaluatePrivateSignalRules(overMcEvent, s1, nlRules.private);
assert.equal(ruleGate.ok, false);

const tgCard = renderConfiguredTelegramSignal({
  event: makeEvent(["0xaaaa000000000000000000000000000000000001", "0xaaaa000000000000000000000000000000000002"]),
  groupedStats: s1,
  template: nlRules.template,
  namesText: "稳健1、稳健2",
});
assert.ok(tgCard.includes("TEST"));
assert.ok(tgCard.includes("0xdeadbeef"));
assert.ok(!tgCard.includes("流动性"));

// 7. Replay honesty: missing fixed exit must NOT borrow peakPrice
const peakOnlyRow = evaluateSignalRow({
  token: "0xpeakonly",
  symbol: "PEAKONLY",
  signalGroup: "steady_main_confirm",
  priceUsd: 1.0,
  liquidityUsd: 50_000,
  soldRatioPercent: 10,
  replay: { price1m: 1.05, peakPrice: 5.0 },
});
assert.equal(peakOnlyRow.fixedHorizonReturnPct, null);
assert.equal(peakOnlyRow.delayed1mReturnPct, null);
assert.equal(peakOnlyRow.replayDataMode, "missing");

const observedRow = evaluateSignalRow({
  token: "0xobs",
  symbol: "OBS",
  signalGroup: "steady_main_confirm",
  priceUsd: 1.0,
  liquidityUsd: 50_000,
  soldRatioPercent: 10,
  replay: { price1m: 1.1, price30m: 1.65, peakPrice: 3.0, lowPrice: 0.9 },
});
assert.equal(observedRow.replayDataMode, "observed");
assert.equal(observedRow.fixedHorizonReturnPct, 65);
assert.equal(observedRow.delayed1mReturnPct, 50);

const replaySummary = buildReplayReport([
  { token: "0xobs", symbol: "OBS", signalGroup: "steady_main_confirm", priceUsd: 1.0, liquidityUsd: 50_000, soldRatioPercent: 10, replay: { price1m: 1.1, price30m: 1.65, peakPrice: 3.0, lowPrice: 0.9 } },
  { token: "0xest", symbol: "EST", signalGroup: "small_odds_radar", priceUsd: 1.0, liquidityUsd: 50_000, soldRatioPercent: 10, replay: { price5m: 1.2, price30m: 0.8, lowPrice: 0.7 } },
]);
assert.equal(replaySummary.abComparison.find((g) => g.group === "steady_main_confirm").observedSignalsCount, 1);
assert.equal(replaySummary.abComparison.find((g) => g.group === "small_odds_radar").estimatedSignalsCount, 1);

console.log(JSON.stringify({
  ok: true,
  e2e: "all_passed",
  checks: [
    "batch_import_csv_txt",
    "cleaning_edge_cases",
    "social_portrait_nickname_coverage",
    "3d_groups_export_json_txt_csv",
    "monitor_3d_grouping_no_raw_fallback",
    "nl_rules_5_core_wallets_and_tg_template",
    "replay_observed_vs_estimated_no_peak_leak",
  ],
}, null, 2));

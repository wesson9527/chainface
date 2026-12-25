import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { loadJson, saveJson } from "./lib_smart_wallets.mjs";

const args = process.argv.slice(2);
const selfTest = args.includes("--self-test");
const promptText = argValue("--prompt", "");
const baseRulesPath = argValue("--base", "config/signal-rules.example.json");
const outPath = argValue("--out", "config/signal-rules.json");
const writeFile = args.includes("--apply");

function argValue(flag, fallback) {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}

function parseUsdThreshold(match) {
  if (!match) return null;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) return null;
  const unit = (match[2] || "").toLowerCase();
  if (unit === "w" || unit === "万") return Math.round(num * 10_000);
  if (unit === "k" || unit === "千") return Math.round(num * 1_000);
  if (unit === "m" || unit === "百万") return Math.round(num * 1_000_000);
  return Math.round(num);
}

const TEMPLATE_FIELD_MAP = [
  { keywords: ["币名", "代币", "symbol", "name"], key: "token" },
  { keywords: ["合约", "ca", "地址", "contract"], key: "contract" },
  { keywords: ["分组", "组名", "group"], key: "group" },
  { keywords: ["人数", "钱包数", "几个", "触发钱包", "wallets"], key: "wallets" },
  { keywords: ["市值", "mc", "mcap"], key: "marketCapUsd" },
  { keywords: ["池子", "流动性", "liq"], key: "liquidityUsd" },
  { keywords: ["卖出", "出货", "sold"], key: "soldRatioPercent" },
  { keywords: ["持有人", "holders"], key: "holders" },
  { keywords: ["总结", "结论", "备注", "叙事", "remark"], key: "remark" },
];

export function translateNaturalLanguageToRules(text, baseRules = {}) {
  const input = String(text || "").trim();
  const next = structuredClone(baseRules);
  next.private = next.private || {};
  next.private.observe = next.private.observe || {};
  next.okxOfficial = next.okxOfficial || {};
  next.template = next.template || {
    title: "聪明钱分组共振提醒",
    fields: ["token", "contract", "group", "wallets", "marketCapUsd", "liquidityUsd", "soldRatioPercent", "remark"],
    compact: true,
  };

  // Group filter (canonical 3D group codes)
  const targetGroups = [];
  if (/百倍|早鸟|打新/.test(input)) targetGroups.push("early_sniper_scout");
  if (/盈利|稳健|主力/.test(input)) targetGroups.push("steady_main_confirm");
  if (/热点|赔率|扫链/.test(input)) targetGroups.push("small_odds_radar");
  if (/加仓|信仰|波段/.test(input)) targetGroups.push("conviction_swing");
  if (targetGroups.length) next.private.targetGroups = [...new Set(targetGroups)];

  // Min co-rider wallets (supports "5个核心地址", "3名稳健钱包", etc.)
  const walletMatch = input.match(/(?:至少|>=|满|超过)?\s*(\d+)\s*(?:个|名)?\s*(?:核心|安全|稳健|早鸟|赔率|同组|聪明钱|钱包|地址|号){1,3}/);
  if (walletMatch) {
    const count = Math.max(1, Math.min(20, Number(walletMatch[1])));
    next.private.minWallets = count;
    next.private.strongMinWallets = Math.max(count, next.private.strongMinWallets || count);
  }

  // Time window
  const minMatch = input.match(/(\d+(?:\.\d+)?)\s*(?:分钟|min|m)(?:内|以内)?/i);
  const secMatch = input.match(/(\d+)\s*(?:秒|sec|s)(?:内|以内)?/i);
  if (minMatch) next.private.windowMs = Math.round(Number(minMatch[1]) * 60_000);
  else if (secMatch) next.private.windowMs = Math.round(Number(secMatch[1]) * 1_000);

  // Market cap ceiling
  const mcMatch = input.match(/(?:市值|mc|mcap)[^0-9]{0,8}(\d+(?:\.\d+)?)\s*(万|千|百万|w|k|m)?/i);
  const maxMc = parseUsdThreshold(mcMatch);
  if (maxMc) {
    next.okxOfficial.maxMarketCapUsd = maxMc;
    next.private.maxMarketCapUsd = maxMc;
  }

  // Liquidity floor
  const liqMatch = input.match(/(?:池子|流动性|liq)[^0-9]{0,8}(\d+(?:\.\d+)?)\s*(万|千|百万|w|k|m)?/i);
  const minLiq = parseUsdThreshold(liqMatch);
  if (minLiq) {
    next.okxOfficial.minLiquidityUsd = minLiq;
    next.private.minLiquidityUsd = minLiq;
  }

  // Sold ratio ceiling
  const soldMatch = input.match(/(?:卖出率|出货|已卖)[^0-9]{0,8}(\d+(?:\.\d+)?)\s*%/i);
  if (soldMatch) {
    const maxSold = Math.min(100, Math.max(0, Number(soldMatch[1])));
    next.okxOfficial.maxSoldRatioPercent = maxSold;
    next.private.maxSoldRatioPercent = maxSold;
  } else if (/未出货|没出货|不能出货/.test(input)) {
    next.okxOfficial.maxSoldRatioPercent = 35;
    next.private.maxSoldRatioPercent = 35;
  }

  // Same group toggle
  if (/跨组|不限组/.test(input)) next.private.sameGroupRequired = false;
  else if (/同组/.test(input)) next.private.sameGroupRequired = true;

  // Custom TG template fields if requested
  const templateMatch = input.match(/(?:推送模板|模板|推送卡片|卡片|只留|只发)[^。；\n]*/i);
  if (templateMatch) {
    const templateSlice = templateMatch[0].toLowerCase();
    const fields = [];
    for (const item of TEMPLATE_FIELD_MAP) {
      if (item.keywords.some((kw) => templateSlice.includes(kw))) {
        fields.push(item.key);
      }
    }
    if (fields.length >= 2) {
      next.template.fields = fields;
    }
  }

  // Sync parsed overrides into per-group rules when specific target groups are named
  next.private.groupRules = next.private.groupRules || {};
  for (const code of next.private.targetGroups || []) {
    next.private.groupRules[code] = {
      ...(next.private.groupRules[code] || {}),
      minWallets: next.private.minWallets,
      windowMs: next.private.windowMs,
      ...(next.private.maxMarketCapUsd ? { maxMarketCapUsd: next.private.maxMarketCapUsd } : {}),
      ...(next.private.minLiquidityUsd ? { minLiquidityUsd: next.private.minLiquidityUsd } : {}),
      ...(next.private.maxSoldRatioPercent !== undefined ? { maxSoldRatioPercent: next.private.maxSoldRatioPercent } : {}),
    };
  }

  return next;
}

export function previewTelegramTemplate(rules) {
  const fields = rules.template?.fields || ["token", "contract", "group", "wallets", "marketCapUsd", "remark"];
  const sample = {
    token: "$EXAMPLE ｜ Example Token",
    contract: "0x1234...abcd",
    group: `分组：${(rules.private?.targetGroups || ["盈利组"]).join("/")}`,
    wallets: `同组触发：${rules.private?.minWallets || 3} 个核心地址 (${Math.round((rules.private?.windowMs || 120000) / 1000)}s内)`,
    marketCapUsd: `市值：$320K (上限 ${rules.private?.maxMarketCapUsd ? `$${Math.round(rules.private.maxMarketCapUsd / 1000)}K` : "不限"})`,
    liquidityUsd: `池子：$68K`,
    soldRatioPercent: `已卖出：18% (上限 ${rules.private?.maxSoldRatioPercent ?? 70}%)`,
    holders: "持有人：480",
    remark: "一句话：盈利组同买且暂未明显派发，可先轻仓观察",
  };
  const title = rules.template?.title || "聪明钱分组共振提醒";
  return [`【${title}】`, ...fields.map((f) => sample[f]).filter(Boolean)].join("\n");
}

function runSelfTest() {
  const base = loadJson(baseRulesPath, {});
  const text = "盈利组5个核心地址2分钟内同买，市值50万以下，池子大于2万，卖出率低于45%，推送模板只要币名、合约、市值、人数、一句话总结";
  const translated = translateNaturalLanguageToRules(text, base);
  assert.deepEqual(translated.private.targetGroups, ["steady_main_confirm"]);
  assert.equal(translated.private.minWallets, 5);
  assert.equal(translated.private.groupRules.steady_main_confirm.minWallets, 5);
  assert.equal(translated.private.windowMs, 120_000);
  assert.equal(translated.private.maxMarketCapUsd, 500_000);
  assert.equal(translated.private.minLiquidityUsd, 20_000);
  assert.equal(translated.private.maxSoldRatioPercent, 45);
  assert.deepEqual(translated.template.fields, ["token", "contract", "wallets", "marketCapUsd", "remark"]);
  const preview = previewTelegramTemplate(translated);
  assert.ok(preview.includes("聪明钱分组共振提醒"));
  console.log(JSON.stringify({ ok: true, selfTest: true, translated, preview }, null, 2));
}

if (selfTest) {
  runSelfTest();
} else if (process.argv[1] && process.argv[1].endsWith("nl_to_signal_rules.mjs")) {
  if (!promptText) {
    console.error("Usage: node scripts/nl_to_signal_rules.mjs --prompt \"<自然语言规则>\" [--apply] [--out config/signal-rules.json]");
    process.exit(1);
  }
  const base = loadJson(baseRulesPath, {});
  const translated = translateNaturalLanguageToRules(promptText, base);
  const preview = previewTelegramTemplate(translated);
  if (writeFile) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    saveJson(outPath, translated);
  }
  console.log(JSON.stringify({ ok: true, applied: writeFile, outPath, rules: translated, preview }, null, 2));
}

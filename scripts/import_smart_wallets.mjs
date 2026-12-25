import fs from "node:fs";
import path from "node:path";
import { chainConfig, normalizeWalletAddress } from "./chain_config.mjs";

const args = process.argv.slice(2);
const inputPath = args.find((a) => !a.startsWith("--")) || "data/smart_wallets_input.json";
const cfg = chainConfig();
const outTxtPath = process.env.SMART_WALLET_ADDRESSES_PATH || cfg.defaultAddressesPath;
const outMetaPath = process.env.SMART_WALLET_META_PATH || cfg.defaultMetaPath;

function loadLines(filePath) {
  try {
    return fs.readFileSync(filePath, "utf8")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function saveJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value, null, 2));
}

export function parseWalletInputText(rawText, chainCfg = cfg, filePath = "") {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return { validRows: [], duplicatesRemoved: 0, invalidRows: [], totalRawRows: 0 };

  let rawRows = [];
  const lowerExt = path.extname(filePath).toLowerCase();
  if (lowerExt === ".json" || trimmed.startsWith("[") || trimmed.startsWith("{")) {
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.data) ? parsed.data : Array.isArray(parsed?.wallets) ? parsed.wallets : [];
    rawRows = list.map((row) => (typeof row === "string"
      ? { address: row, name: "", emoji: "" }
      : { address: row?.address ?? row?.walletAddress ?? "", name: String(row?.name ?? row?.walletName ?? "").trim(), emoji: String(row?.emoji ?? "").trim() }));
  } else if (lowerExt === ".csv") {
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const header = lines[0]?.toLowerCase() || "";
    const startIdx = /address|wallet/.test(header) ? 1 : 0;
    for (let i = startIdx; i < lines.length; i += 1) {
      const cols = lines[i].split(",").map((c) => c.trim().replace(/^["']|["']$/g, ""));
      rawRows.push({ address: cols[0] || "", name: cols[1] || "", emoji: cols[2] || "" });
    }
  } else {
    // Plain TXT or space/comma/newline separated list
    const tokens = trimmed.split(/[\r\n,;\s]+/).map((t) => t.trim()).filter(Boolean);
    rawRows = tokens.map((token) => ({ address: token, name: "", emoji: "" }));
  }

  const seen = new Set();
  const validRows = [];
  const invalidRows = [];
  let duplicatesRemoved = 0;

  for (const row of rawRows) {
    const addr = normalizeWalletAddress(row.address, chainCfg);
    if (!addr || !chainCfg.addressPattern.test(addr)) {
      invalidRows.push({ raw: String(row.address || ""), reason: "格式无效" });
      continue;
    }
    if (seen.has(addr)) {
      duplicatesRemoved += 1;
      continue;
    }
    seen.add(addr);
    validRows.push({ address: addr, name: row.name || "", emoji: row.emoji || "" });
  }

  return {
    totalRawRows: rawRows.length,
    validRows,
    duplicatesRemoved,
    invalidRows,
  };
}

if (process.argv[1] && process.argv[1].endsWith("import_smart_wallets.mjs")) {
  const rawText = fs.readFileSync(inputPath, "utf8");
  const parsed = parseWalletInputText(rawText, cfg, inputPath);
  const existingAddresses = new Set(loadLines(outTxtPath).map((line) => line.toLowerCase()));
  const existingMeta = (() => {
    try {
      return JSON.parse(fs.readFileSync(outMetaPath, "utf8"));
    } catch {
      return { wallets: [] };
    }
  })();

  const metaByAddress = new Map((existingMeta.wallets || []).map((row) => [String(row.address || "").toLowerCase(), row]));
  let newlyAdded = 0;
  for (const row of parsed.validRows) {
    if (!existingAddresses.has(row.address)) newlyAdded += 1;
    existingAddresses.add(row.address);
    const prev = metaByAddress.get(row.address) || { address: row.address, name: "", emoji: "" };
    metaByAddress.set(row.address, {
      address: row.address,
      name: row.name || prev.name || "",
      emoji: row.emoji || prev.emoji || "",
    });
  }

  const addresses = [...existingAddresses].sort();
  const wallets = [...metaByAddress.values()].sort((a, b) => a.address.localeCompare(b.address));

  fs.mkdirSync(path.dirname(outTxtPath), { recursive: true });
  fs.writeFileSync(outTxtPath, `${addresses.join("\n")}\n`);
  saveJson(outMetaPath, {
    importedAt: new Date().toISOString(),
    total: wallets.length,
    wallets,
  });

  console.log(JSON.stringify({
    inputPath,
    chain: cfg.key,
    totalRawRows: parsed.totalRawRows,
    validImported: parsed.validRows.length,
    newlyAdded,
    duplicatesRemoved: parsed.duplicatesRemoved,
    invalidFormatCount: parsed.invalidRows.length,
    invalidSamples: parsed.invalidRows.slice(0, 5),
    totalAddresses: addresses.length,
    outTxtPath,
    outMetaPath,
  }, null, 2));
}

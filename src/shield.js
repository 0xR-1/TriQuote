// TriQuote Shield client: reads the on-chain Shield on BNB Chain and builds Agentic Wallet
// contract calls (baw contract-call preview → user confirms → execute). No dependencies.
import { createHash } from "node:crypto";
import fs from "node:fs";
import { runBaw } from "./baw.js";

export const AGENT_ID_REGISTRY = "0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F";
export const BSC_RPC = process.env.TRIQUOTE_BSC_RPC || "https://bsc-dataseed.bnbchain.org";
export const GRADE_CODES = { SAFE: 0, CAUTION: 1, TOXIC: 2, SUSPECT: 3 };
export const ROUTE_BLOCK_REASONS = ["ok", "toxic or suspect grade", "caution not allowed by shield", "premium above shield limit", "flagged by Agent ID holders"];

const SELECTORS = {
  setShield: "0xae174c8d",        // setShield(uint16,bool)
  recordCheck: "0x989ea877",      // recordCheck(address,uint8,int32,uint64,bytes32)
  reportToxic: "0x98269ad9",      // reportToxic(address,int32,bytes32)
  retractReport: "0xd2440e1c",    // retractReport(address)
  shieldOf: "0x214c3696",         // shieldOf(address)
  isFlagged: "0xfef48a99",        // isFlagged(address)
  reportCount: "0x35ca0003",      // reportCount(address)
  checksBy: "0xa8d77efd",         // checksBy(address)
  toxicCaughtBy: "0x627ad80d",    // toxicCaughtBy(address)
  memberCount: "0x11aee380",      // memberCount()
  totalChecks: "0x162e2264",      // totalChecks()
  totalToxicBlocked: "0xd7a3ee2b",// totalToxicBlocked()
  totalReports: "0xb00eba4f"      // totalReports()
};

export function shieldAddress() {
  if (process.env.TRIQUOTE_SHIELD) {
    return process.env.TRIQUOTE_SHIELD;
  }
  try {
    const deployment = JSON.parse(fs.readFileSync(new URL("../shield/deployment.json", import.meta.url), "utf8"));
    return deployment.address || null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- ABI encoding

const isAddress = (value) => /^0x[0-9a-fA-F]{40}$/.test(String(value));
const word = (hex) => hex.padStart(64, "0");

function encAddress(value) {
  if (!isAddress(value)) {
    throw new Error(`Not an address: ${value}`);
  }
  return word(value.slice(2).toLowerCase());
}

function encUint(value, bits) {
  const big = BigInt(value);
  if (big < 0n || big >= 1n << BigInt(bits)) {
    throw new Error(`uint${bits} out of range: ${value}`);
  }
  return word(big.toString(16));
}

function encInt(value, bits) {
  const big = BigInt(Math.round(Number(value)));
  const limit = 1n << BigInt(bits - 1);
  if (big < -limit || big >= limit) {
    throw new Error(`int${bits} out of range: ${value}`);
  }
  return word((big < 0n ? (1n << 256n) + big : big).toString(16));
}

const encBool = (value) => word(value ? "1" : "0");

function encBytes32(hex) {
  const clean = String(hex).replace(/^0x/, "");
  if (!/^[0-9a-fA-F]{64}$/.test(clean)) {
    throw new Error(`Not bytes32: ${hex}`);
  }
  return clean.toLowerCase();
}

export const fingerprint = (value) => "0x" + createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex");
const clampBps = (bps) => Math.max(-(2 ** 31) + 1, Math.min(2 ** 31 - 1, Math.round(bps ?? 0)));

export function encodeSetShield(maxPremiumBps, allowCaution) {
  return SELECTORS.setShield + encUint(maxPremiumBps, 16) + encBool(allowCaution);
}

export function encodeRecordCheck({ token, grade, premiumBps, usdtAmount, quoteHash }) {
  const code = GRADE_CODES[grade];
  if (code === undefined) {
    throw new Error(`Unknown grade: ${grade}`);
  }
  return SELECTORS.recordCheck + encAddress(token) + encUint(code, 8) + encInt(clampBps(premiumBps), 32)
    + encUint(Math.round(usdtAmount * 100), 64) + encBytes32(quoteHash);
}

export function encodeReportToxic({ token, premiumBps, evidenceHash }) {
  return SELECTORS.reportToxic + encAddress(token) + encInt(clampBps(premiumBps), 32) + encBytes32(evidenceHash);
}

export function encodeRetractReport(token) {
  return SELECTORS.retractReport + encAddress(token);
}

// ---------------------------------------------------------------- reads (public RPC)

async function ethCall(to, data) {
  const response = await fetch(BSC_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to, data }, "latest"] })
  });
  const body = await response.json();
  if (body.error) {
    throw new Error(body.error.message || "eth_call failed");
  }
  return body.result.replace(/^0x/, "");
}

const words = (hex) => hex.match(/.{64}/g) ?? [];
const toNum = (w) => Number(BigInt("0x" + w));

export async function readShield(agent, address = shieldAddress()) {
  const result = words(await ethCall(address, SELECTORS.shieldOf + encAddress(agent)));
  return { maxPremiumBps: toNum(result[0]), allowCaution: toNum(result[1]) === 1, custom: toNum(result[2]) === 1, updatedAt: toNum(result[3]) };
}

export async function readFlags(tokens, address = shieldAddress()) {
  const unique = [...new Set(tokens.filter(isAddress).map((t) => t.toLowerCase()))];
  const counts = await Promise.all(unique.map(async (token) => toNum(words(await ethCall(address, SELECTORS.reportCount + encAddress(token)))[0])));
  const flags = await Promise.all(unique.map(async (token) => toNum(words(await ethCall(address, SELECTORS.isFlagged + encAddress(token)))[0]) === 1));
  return Object.fromEntries(unique.map((token, i) => [token, { reports: counts[i], flagged: flags[i] }]));
}

export async function readStats(agent, address = shieldAddress()) {
  const single = async (selector, arg = "") => toNum(words(await ethCall(address, selector + arg))[0]);
  const [members, checks, toxicBlocked, reports] = await Promise.all([
    single(SELECTORS.memberCount), single(SELECTORS.totalChecks), single(SELECTORS.totalToxicBlocked), single(SELECTORS.totalReports)
  ]);
  const stats = { members, checks, toxicBlocked, reports };
  if (agent) {
    const [agentChecks, agentToxic, shield] = await Promise.all([
      single(SELECTORS.checksBy, encAddress(agent)), single(SELECTORS.toxicCaughtBy, encAddress(agent)), readShield(agent, address)
    ]);
    stats.agent = { address: agent, checks: agentChecks, toxicCaught: agentToxic, shield };
  }
  return stats;
}

// ---------------------------------------------------------------- applying the shield to a route summary

/** Same rules as TriQuoteShield.routeAllowed, applied off-chain to every quote of a summary. */
export function routeVerdict(quote, shield, flags) {
  if (!quote.available) {
    return { allowed: false, reason: null };
  }
  if (quote.toxic || quote.suspect) {
    return { allowed: false, reason: 1 };
  }
  if (quote.grade === "CAUTION" && !shield.allowCaution) {
    return { allowed: false, reason: 2 };
  }
  if ((quote.premiumBps ?? 0) > shield.maxPremiumBps) {
    return { allowed: false, reason: 3 };
  }
  if (flags?.[quote.address?.toLowerCase()]?.flagged) {
    return { allowed: false, reason: 4 };
  }
  return { allowed: true, reason: 0 };
}

export function applyShield(summary, shield, flags) {
  const quotes = (summary.quotes ?? []).map((quote) => {
    const verdict = routeVerdict(quote, shield, flags);
    return { ...quote, shield: { ...verdict, why: verdict.reason === null ? null : ROUTE_BLOCK_REASONS[verdict.reason], reports: flags?.[quote.address?.toLowerCase()]?.reports ?? 0 } };
  });
  const available = quotes.filter((quote) => quote.shield.allowed).sort((a, b) => b.sharesOut - a.sharesOut);
  return { ...summary, quotes, available, best: available[0] ?? null, shieldApplied: shield };
}

/** The route worth recording on-chain: the worst blocked route if one was caught, else the chosen one. */
export function receiptRoute(summary) {
  const blocked = [...(summary.toxic ?? []), ...(summary.suspect ?? [])].sort((a, b) => Math.abs(b.premiumBps ?? 0) - Math.abs(a.premiumBps ?? 0));
  if (blocked[0]) {
    return { quote: blocked[0], grade: blocked[0].suspect ? "SUSPECT" : "TOXIC" };
  }
  if (summary.best) {
    return { quote: summary.best, grade: summary.best.grade ?? "SAFE" };
  }
  return null;
}

export function evidenceOf(summary, quote) {
  return {
    ticker: summary.ticker,
    token: quote.address,
    symbol: quote.symbol,
    usdtAmount: summary.usdtAmount,
    pricePerShare: quote.pricePerShare,
    referencePrice: summary.reference?.price,
    premiumBps: quote.premiumBps,
    reasons: quote.reasons,
    quotedAt: summary.quotedAt
  };
}

// ---------------------------------------------------------------- Agentic Wallet calls

export async function agentWalletAddress() {
  const result = await runBaw(["wallet", "address"]);
  const row = (result.data?.addresses ?? []).find((entry) => String(entry.binanceChainId) === "56");
  return isAddress(row?.address) ? row.address : null;
}

export function previewCall({ from, data, to = shieldAddress() }) {
  return runBaw(["contract-call", "preview", "--binanceChainId", "56", "--from", from, "--to", to, "--value", "0", "--inputData", data]);
}

export function executeCall(requestId) {
  return runBaw(["contract-call", "execute", "--requestId", requestId]);
}

// ---------------------------------------------------------------- published verdicts (for agents without the CLI)

/**
 * Turns scan rows into a public verdict file: one entry per ticker with every route's grade and
 * ready-to-preview calldata, so any Agentic Wallet agent (e.g. Binance AI Pro) can act with plain baw.
 */
export function buildVerdicts(rows, { scannedAt, shield = shieldAddress() } = {}) {
  const tickers = rows.filter((row) => row.quotes?.some((quote) => quote.available)).map((row) => {
    const picked = receiptRoute(row);
    const blocked = [...(row.toxic ?? []), ...(row.suspect ?? [])];
    const usdtAmount = row.usdtAmount ?? 5;
    return {
      ticker: row.ticker,
      usdtAmount,
      quotedAt: row.quotedAt,
      reference: row.reference?.price ?? null,
      best: row.best ? { symbol: row.best.symbol, issuer: row.best.issuerName, token: row.best.address, premiumBps: Math.round(row.best.premiumBps ?? 0) } : null,
      routes: row.quotes.filter((quote) => quote.available).map((quote) => ({
        symbol: quote.symbol,
        issuer: quote.issuerName,
        token: quote.address,
        grade: quote.suspect ? "SUSPECT" : quote.grade,
        premiumBps: Math.round(quote.premiumBps ?? 0),
        reasons: quote.reasons ?? []
      })),
      lossAvoidedUsd: row.maxLossAvoidedUsd ?? null,
      recordCheck: picked ? {
        token: picked.quote.address,
        symbol: picked.quote.symbol,
        grade: picked.grade,
        inputData: encodeRecordCheck({
          token: picked.quote.address,
          grade: picked.grade,
          premiumBps: picked.quote.premiumBps,
          usdtAmount,
          quoteHash: fingerprint(evidenceOf(row, picked.quote))
        })
      } : null,
      reportToxic: blocked.map((quote) => ({
        token: quote.address,
        symbol: quote.symbol,
        premiumBps: Math.round(quote.premiumBps ?? 0),
        reasons: quote.reasons,
        inputData: encodeReportToxic({ token: quote.address, premiumBps: quote.premiumBps, evidenceHash: fingerprint(evidenceOf(row, quote)) })
      }))
    };
  });
  return {
    shield,
    chainId: 56,
    agentIdRegistry: AGENT_ID_REGISTRY,
    scannedAt: scannedAt ?? new Date().toISOString(),
    setShieldPresets: {
      strict: { maxPremiumBps: 50, allowCaution: false, inputData: encodeSetShield(50, false) },
      standard: { maxPremiumBps: 100, allowCaution: false, inputData: encodeSetShield(100, false) },
      relaxed: { maxPremiumBps: 200, allowCaution: true, inputData: encodeSetShield(200, true) }
    },
    tickers
  };
}

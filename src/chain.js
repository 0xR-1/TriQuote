import { BSC_RPC } from "./shield.js";

export const ONDO_SYNTHETIC_SHARES_ORACLE = "0xF4Fd8a1B412633e10527454137A29Db7Aa35F15e";
const SELECTORS = {
  multiplier: "0x1b3ed722",
  uiMultiplier: "0xa60bf13d",
  getSValue: "0x0a562827"
};
const MIN_MULTIPLIER = 0.01;
const MAX_MULTIPLIER = 1000;
const RPC_TIMEOUT_MS = 8000;

const encodeAddress = (address) => address.toLowerCase().replace(/^0x/, "").padStart(64, "0");

export function multiplierCall(listing) {
  if (!listing?.address) {
    return null;
  }
  if (listing.issuer === "xstocks") {
    return { to: listing.address, data: SELECTORS.multiplier, method: "multiplier()" };
  }
  if (listing.issuer === "bstocks") {
    return { to: listing.address, data: SELECTORS.uiMultiplier, method: "uiMultiplier()" };
  }
  if (listing.issuer === "ondo") {
    return { to: ONDO_SYNTHETIC_SHARES_ORACLE, data: SELECTORS.getSValue + encodeAddress(listing.address), method: "getSValue(address)" };
  }
  return null;
}

export function decodeMultiplier(result, method) {
  const hex = String(result ?? "").replace(/^0x/, "");
  if (hex.length < 64) {
    return null;
  }
  const multiplier = Number(BigInt("0x" + hex.slice(0, 64))) / 1e18;
  if (!(multiplier >= MIN_MULTIPLIER && multiplier <= MAX_MULTIPLIER)) {
    return null;
  }
  const paused = method === "getSValue(address)" && hex.length >= 128 ? BigInt("0x" + hex.slice(64, 128)) === 1n : false;
  return { multiplier, paused, method };
}

export async function readOnchainMultiplier(listing, rpc = BSC_RPC) {
  const call = multiplierCall(listing);
  if (!call) {
    return null;
  }
  try {
    const response = await fetch(rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: call.to, data: call.data }, "latest"] }),
      signal: AbortSignal.timeout(RPC_TIMEOUT_MS)
    });
    const body = await response.json();
    return body.error ? null : decodeMultiplier(body.result, call.method);
  } catch {
    return null;
  }
}

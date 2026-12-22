import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeMultiplier, multiplierCall, ONDO_SYNTHETIC_SHARES_ORACLE } from "../src/chain.js";

const NVDAON = "0xa9ee28c80f960b889dfbd1902055218cba016f75";
const NVDAX = "0xc845b2894dbddd03858fd2d643b4ef725fe0849d";
const NVDAB = "0x02fca66c1d1afb4e2a7884261eb00f63598a7436";

const word = (value) => BigInt(value).toString(16).padStart(64, "0");

test("each issuer is read from its own on-chain source", () => {
  assert.deepEqual(multiplierCall({ issuer: "xstocks", address: NVDAX }), { to: NVDAX, data: "0x1b3ed722", method: "multiplier()" });
  assert.deepEqual(multiplierCall({ issuer: "bstocks", address: NVDAB }), { to: NVDAB, data: "0xa60bf13d", method: "uiMultiplier()" });
  const ondo = multiplierCall({ issuer: "ondo", address: NVDAON });
  assert.equal(ondo.to, ONDO_SYNTHETIC_SHARES_ORACLE);
  assert.equal(ondo.data, "0x0a562827" + NVDAON.slice(2).padStart(64, "0"));
  assert.equal(multiplierCall({ issuer: "other", address: NVDAX }), null);
  assert.equal(multiplierCall(null), null);
});

test("multipliers decode from 18-decimal words with the Ondo pause flag", () => {
  const xstocks = decodeMultiplier("0x" + word(1002820094544666600n), "multiplier()");
  assert.ok(Math.abs(xstocks.multiplier - 1.0028200945446666) < 1e-12);
  assert.equal(xstocks.paused, false);
  const ondo = decodeMultiplier("0x" + word(1002833173827469000n) + word(1n), "getSValue(address)");
  assert.ok(Math.abs(ondo.multiplier - 1.002833173827469) < 1e-12);
  assert.equal(ondo.paused, true);
});

test("empty or out-of-range answers are ignored", () => {
  assert.equal(decodeMultiplier("0x", "multiplier()"), null);
  assert.equal(decodeMultiplier(null, "multiplier()"), null);
  assert.equal(decodeMultiplier("0x" + word(0n), "multiplier()"), null);
  assert.equal(decodeMultiplier("0x" + word(10n ** 40n), "uiMultiplier()"), null);
});

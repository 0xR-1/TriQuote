import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ganache from 'ganache';
import { ethers } from 'ethers';
import {
  applyShield, encodeRecordCheck, encodeReportToxic, encodeRetractReport, encodeSetShield,
  evidenceOf, fingerprint, receiptRoute,
} from '../../src/shield.js';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../build/${n}.json`, import.meta.url)));
const snapshot = JSON.parse(fs.readFileSync(new URL('../../snapshots/scan-2026-10-10.json', import.meta.url)));
const spy = snapshot.rows.find((row) => row.ticker === 'SPY');
const SPYx = spy.quotes.find((q) => q.symbol === 'SPYx');
const iface = new ethers.Interface(load('TriQuoteShield').abi);

test('calldata matches the ABI encoder', () => {
  const h = fingerprint('x');
  assert.equal(encodeSetShield(80, true), iface.encodeFunctionData('setShield', [80, true]));
  assert.equal(
    encodeRecordCheck({ token: SPYx.address, grade: 'TOXIC', premiumBps: SPYx.premiumBps, usdtAmount: 5, quoteHash: h }),
    iface.encodeFunctionData('recordCheck', [SPYx.address, 2, Math.round(SPYx.premiumBps), 500, h]),
  );
  assert.equal(
    encodeRecordCheck({ token: SPYx.address, grade: 'SAFE', premiumBps: -74.4, usdtAmount: 5, quoteHash: h }),
    iface.encodeFunctionData('recordCheck', [SPYx.address, 0, -74, 500, h]),
  );
  assert.equal(
    encodeReportToxic({ token: SPYx.address, premiumBps: SPYx.premiumBps, evidenceHash: h }),
    iface.encodeFunctionData('reportToxic', [SPYx.address, Math.round(SPYx.premiumBps), h]),
  );
  assert.equal(encodeRetractReport(SPYx.address), iface.encodeFunctionData('retractReport', [SPYx.address]));
  assert.throws(() => encodeSetShield(70000, false));
});

test('receipt records the toxic route that was blocked', () => {
  const picked = receiptRoute(spy);
  assert.equal(picked.quote.symbol, 'SPYx');
  assert.equal(picked.grade, 'TOXIC');
  const evidence = evidenceOf(spy, picked.quote);
  assert.equal(evidence.token, SPYx.address);
  assert.ok(evidence.premiumBps > 100000);
});

test('shield limits and community flags re-pick the route', () => {
  const loose = { maxPremiumBps: 150, allowCaution: false };
  assert.equal(applyShield(spy, loose, {}).best.symbol, spy.best.symbol);
  const flagged = applyShield(spy, loose, { [spy.best.address.toLowerCase()]: { flagged: true, reports: 3 } });
  assert.equal(flagged.best.symbol, spy.best.symbol);
  assert.match(flagged.best.shield.warning, /live check passed/);
  const cautionRoute = { ...spy, quotes: spy.quotes.map((q) => (q.symbol === spy.best.symbol ? { ...q, grade: 'CAUTION' } : q)) };
  const blocked = applyShield(cautionRoute, { maxPremiumBps: 150, allowCaution: true }, { [spy.best.address.toLowerCase()]: { flagged: true, reports: 3 } });
  assert.notEqual(blocked.best.symbol, spy.best.symbol);
  assert.equal(blocked.quotes.find((q) => q.symbol === spy.best.symbol).shield.reason, 4);
  assert.equal(applyShield(spy, { maxPremiumBps: 2000, allowCaution: true }, {}).quotes.find((q) => q.symbol === 'SPYx').shield.allowed, false);
});

let provider, holder, shield;
before(async () => {
  provider = new ethers.BrowserProvider(ganache.provider({ logging: { quiet: true }, chain: { hardfork: 'merge' } }));
  const deployer = await provider.getSigner(0);
  holder = await provider.getSigner(1);
  const M = load('MockAgentID');
  const S = load('TriQuoteShield');
  const agentId = await new ethers.ContractFactory(M.abi, M.bytecode, deployer).deploy();
  shield = await new ethers.ContractFactory(S.abi, S.bytecode, deployer).deploy(await agentId.getAddress());
  await (await agentId.mint(await holder.getAddress())).wait();
});

test('client calldata executes on a deployed Shield', async () => {
  const to = await shield.getAddress();
  const send = async (data) => (await (await holder.sendTransaction({ to, data, value: 0 })).wait()).status;
  const picked = receiptRoute(spy);
  assert.equal(await send(encodeSetShield(80, false)), 1);
  assert.equal(await send(encodeRecordCheck({ token: picked.quote.address, grade: picked.grade, premiumBps: picked.quote.premiumBps, usdtAmount: 5, quoteHash: fingerprint(evidenceOf(spy, picked.quote)) })), 1);
  assert.equal(await send(encodeReportToxic({ token: SPYx.address, premiumBps: SPYx.premiumBps, evidenceHash: fingerprint(evidenceOf(spy, SPYx)) })), 1);
  const me = await holder.getAddress();
  assert.equal((await shield.shieldOf(me)).maxPremiumBps, 80n);
  assert.equal(await shield.toxicCaughtBy(me), 1n);
  assert.equal(await shield.reportCount(SPYx.address), 1n);
});

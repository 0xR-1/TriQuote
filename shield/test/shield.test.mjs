import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ganache from 'ganache';
import { ethers } from 'ethers';

const load = (n) => JSON.parse(fs.readFileSync(new URL(`../build/${n}.json`, import.meta.url)));
const Grade = { SAFE: 0, CAUTION: 1, TOXIC: 2, SUSPECT: 3 };
const SPYx = '0x' + '11'.repeat(20);
const SPYon = '0x' + '22'.repeat(20);
const h = ethers.id('quote');

let provider, signers, agentId, shield;
const as = (i) => shield.connect(signers[i]);

before(async () => {
  provider = new ethers.BrowserProvider(
    ganache.provider({ logging: { quiet: true }, chain: { hardfork: 'merge' }, wallet: { totalAccounts: 8 } }),
  );
  signers = await Promise.all([...Array(8).keys()].map((i) => provider.getSigner(i)));
  const M = load('MockAgentID');
  const S = load('TriQuoteShield');
  agentId = await new ethers.ContractFactory(M.abi, M.bytecode, signers[0]).deploy();
  shield = await new ethers.ContractFactory(S.abi, S.bytecode, signers[0]).deploy(await agentId.getAddress());
  for (const i of [1, 2, 3, 4, 5]) await (await agentId.mint(await signers[i].getAddress())).wait();
});

const fails = (txPromise) => assert.rejects(async () => { const tx = await txPromise; const r = await tx.wait(); if (r.status !== 1) throw new Error('reverted'); });

test('non-holders are rejected on every write', async () => {
  await fails(as(6).setShield(100, false));
  await fails(as(6).recordCheck(SPYon, Grade.SAFE, -74, 500, h));
  await fails(as(6).reportToxic(SPYx, 104249, h));
  assert.equal(await shield.memberCount(), 0n);
});

test('default shield applies until an agent publishes its own', async () => {
  const a1 = await signers[1].getAddress();
  let s = await shield.shieldOf(a1);
  assert.equal(s.maxPremiumBps, 150n);
  assert.equal(s.custom, false);
  await (await as(1).setShield(80, true)).wait();
  s = await shield.shieldOf(a1);
  assert.equal(s.maxPremiumBps, 80n);
  assert.equal(s.allowCaution, true);
  assert.equal(s.custom, true);
  assert.equal(await shield.memberCount(), 1n);
});

test('shield bounds are enforced', async () => {
  await fails(as(1).setShield(0, false));
  await fails(as(1).setShield(2001, false));
  await (await as(1).setShield(2000, false)).wait();
  await (await as(1).setShield(80, true)).wait();
});

test('check receipts count toxic catches', async () => {
  const a2 = await signers[2].getAddress();
  await (await as(2).recordCheck(SPYon, Grade.SAFE, -74, 500, h)).wait();
  await (await as(2).recordCheck(SPYx, Grade.TOXIC, 104249, 500, h)).wait();
  assert.equal(await shield.checksBy(a2), 2n);
  assert.equal(await shield.toxicCaughtBy(a2), 1n);
  assert.equal(await shield.totalChecks(), 2n);
  assert.equal(await shield.totalToxicBlocked(), 1n);
  await fails(as(2).recordCheck(ethers.ZeroAddress, Grade.SAFE, 0, 1, h));
});

test('one report per Agent ID per token, flag at threshold, retract works', async () => {
  await (await as(1).reportToxic(SPYx, 104249, h)).wait();
  assert.equal(await shield.hasReported(SPYx, await signers[1].getAddress()), true);
  await fails(as(1).reportToxic(SPYx, 104249, h));
  await (await as(2).reportToxic(SPYx, 104249, h)).wait();
  assert.equal(await shield.isFlagged(SPYx), false);
  const r = await (await as(3).reportToxic(SPYx, 104249, h)).wait();
  const flagged = r.logs.map((l) => shield.interface.parseLog(l)).find((e) => e?.name === 'RouteFlagged');
  assert.ok(flagged, 'RouteFlagged emitted');
  assert.equal(await shield.isFlagged(SPYx), true);
  await (await as(3).retractReport(SPYx)).wait();
  assert.equal(await shield.isFlagged(SPYx), false);
  await fails(as(3).retractReport(SPYx));
  await (await as(3).reportToxic(SPYx, 104249, h)).wait();
  assert.equal(await shield.reportCount(SPYx), 3n);
});

test('routeAllowed applies grade, shield and community flags', async () => {
  const a1 = await signers[1].getAddress();
  const a4 = await signers[4].getAddress();
  const check = async (a, t, g, p) => {
    const [ok, reason] = await shield.routeAllowed(a, t, g, p);
    return [ok, Number(reason)];
  };
  assert.deepEqual(await check(a1, SPYon, Grade.SAFE, -74), [true, 0]);
  assert.deepEqual(await check(a1, SPYon, Grade.TOXIC, 0), [false, 1]);
  assert.deepEqual(await check(a4, SPYon, Grade.CAUTION, 0), [false, 2]);
  assert.deepEqual(await check(a1, SPYon, Grade.CAUTION, 50), [true, 0]);
  assert.deepEqual(await check(a1, SPYon, Grade.SAFE, 81), [false, 3]);
  assert.deepEqual(await check(a4, SPYon, Grade.SAFE, 149), [true, 0]);
  assert.deepEqual(await check(a1, SPYx, Grade.SAFE, 0), [false, 4]);
});

test('member count tracks distinct Agent ID holders', async () => {
  assert.equal(await shield.memberCount(), 3n);
  await (await as(5).setShield(100, false)).wait();
  assert.equal(await shield.memberCount(), 4n);
});

test('contract cannot receive BNB', async () => {
  await fails(signers[1].sendTransaction({ to: await shield.getAddress(), value: 1n }));
});

test('reports expire after the report window and can be filed again', async () => {
  const T = '0x' + '33'.repeat(20);
  const period = Number(await shield.REPORT_PERIOD());
  const now = (await provider.getBlock('latest')).timestamp;
  await provider.send('evm_increaseTime', [period - (now % period) + 3600]);
  await provider.send('evm_mine', []);
  for (const i of [1, 2, 3]) await (await as(i).reportToxic(T, 5000, h)).wait();
  assert.equal(await shield.isFlagged(T), true);
  await fails(as(1).reportToxic(T, 5000, h));
  await provider.send('evm_increaseTime', [8 * 86400]);
  await provider.send('evm_mine', []);
  assert.equal(await shield.reportCount(T), 3n);
  assert.equal(await shield.isFlagged(T), true);
  await fails(as(1).reportToxic(T, 5000, h));
  await provider.send('evm_increaseTime', [8 * 86400]);
  await provider.send('evm_mine', []);
  assert.equal(await shield.reportCount(T), 0n);
  assert.equal(await shield.isFlagged(T), false);
  assert.equal(await shield.hasReported(T, await signers[1].getAddress()), false);
  await fails(as(1).retractReport(T));
  const again = await (await as(1).reportToxic(T, 5000, h, { gasLimit: 300000 })).wait();
  assert.equal(again.status, 1);
  assert.equal(await shield.reportCount(T), 1n);
});

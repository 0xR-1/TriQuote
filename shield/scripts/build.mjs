// Compiles the Shield (and the test-only mock) with solc 0.8.24, EVM "paris", optimizer 200 runs.
// Output: build/<Contract>.json with abi + bytecode, and build/standard-input.json for BscScan verification.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import solc from 'solc';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sources = {
  'contracts/TriQuoteShield.sol': fs.readFileSync(path.join(root, 'contracts/TriQuoteShield.sol'), 'utf8'),
  'test/MockAgentID.sol': fs.readFileSync(path.join(root, 'test/MockAgentID.sol'), 'utf8'),
};

const settings = {
  optimizer: { enabled: true, runs: 200 },
  evmVersion: 'paris',
  outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object'] } },
};

const input = { language: 'Solidity', sources: Object.fromEntries(Object.entries(sources).map(([k, v]) => [k, { content: v }])), settings };
const out = JSON.parse(solc.compile(JSON.stringify(input)));

const errors = (out.errors || []).filter((e) => e.severity === 'error');
for (const e of out.errors || []) console.error(e.formattedMessage);
if (errors.length) process.exit(1);

fs.mkdirSync(path.join(root, 'build'), { recursive: true });
for (const [file, contracts] of Object.entries(out.contracts)) {
  for (const [name, c] of Object.entries(contracts)) {
    fs.writeFileSync(
      path.join(root, 'build', `${name}.json`),
      JSON.stringify({ contractName: name, sourceName: file, abi: c.abi, bytecode: '0x' + c.evm.bytecode.object }, null, 2),
    );
  }
}

// Standard JSON input with only the Shield, for "Solidity (Standard-Json-Input)" verification on BscScan.
const verifyInput = {
  language: 'Solidity',
  sources: { 'contracts/TriQuoteShield.sol': { content: sources['contracts/TriQuoteShield.sol'] } },
  settings: { optimizer: settings.optimizer, evmVersion: settings.evmVersion, outputSelection: { '*': { '*': ['abi', 'evm.bytecode', 'evm.deployedBytecode', 'metadata'] } } },
};
fs.writeFileSync(path.join(root, 'build', 'standard-input.json'), JSON.stringify(verifyInput, null, 2));
console.log(`compiled with solc ${solc.version()}`);

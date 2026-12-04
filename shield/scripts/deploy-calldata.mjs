// Builds the CREATE2 deployment for the Agentic Wallet: one contract call to the public deterministic
// deployer (Arachnid, 0x4e59b448...), so the Shield is deployed from your own Agentic Wallet with no private key export.
import fs from 'node:fs';
import { ethers } from 'ethers';

const FACTORY = '0x4e59b44847b379578588920cA78FbF26c0B4956C';
const AGENT_ID = '0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F';
const salt = ethers.id('TriQuoteShield-v1');
const S = JSON.parse(fs.readFileSync(new URL('../build/TriQuoteShield.json', import.meta.url)));
const initCode = S.bytecode + ethers.AbiCoder.defaultAbiCoder().encode(['address'], [AGENT_ID]).slice(2);
const predicted = ethers.getCreate2Address(FACTORY, salt, ethers.keccak256(initCode));
const inputData = salt + initCode.slice(2);
const out = { factory: FACTORY, agentIdRegistry: AGENT_ID, salt, predictedAddress: predicted, constructorArgs: ethers.AbiCoder.defaultAbiCoder().encode(['address'], [AGENT_ID]), inputData };
fs.writeFileSync(new URL('../build/deploy.json', import.meta.url), JSON.stringify(out, null, 2));
console.log(`Predicted Shield address: ${predicted}`);
console.log(`Calldata bytes: ${(inputData.length - 2) / 2}`);
console.log(`\nbaw contract-call preview --binanceChainId 56 --from <YOUR_AGENTIC_WALLET> --to ${FACTORY} --value 0 --inputData $(node -p "require('./build/deploy.json').inputData") --json`);

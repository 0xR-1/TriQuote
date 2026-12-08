#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function readArgs(argv) {
  const args = { snapshot: null, out: join(PROJECT_ROOT, "docs", "dashboard") };
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--snapshot") {
      args.snapshot = argv[index + 1];
      index += 1;
    } else if (argv[index] === "--out") {
      args.out = argv[index + 1];
      index += 1;
    }
  }
  return args;
}

function toStaticHtml(html) {
  const replacements = [
    ["fetch(`/api/scan?usdt=${usdt}${refresh ? \"&refresh=1\" : \"\"}`)", "fetch(\"scan.json\", { cache: \"no-store\" })"],
    ["fetch(\"/api/trades\")", "fetch(\"trades.json\", { cache: \"no-store\" })"],
    ["fetch(\"/api/wallet\")", "fetch(\"wallet.json\", { cache: \"no-store\" })"]
  ];
  let output = html;
  for (const [from, to] of replacements) {
    if (!output.includes(from)) {
      throw new Error(`Dashboard source changed, cannot find: ${from}`);
    }
    output = output.replace(from, to);
  }
  return output;
}

async function main() {
  const args = readArgs(process.argv.slice(2));
  if (!args.snapshot) {
    throw new Error("Usage: node src/export-dashboard.js --snapshot snapshots/scan.json [--out docs/dashboard]");
  }
  const snapshot = JSON.parse(await readFile(resolve(args.snapshot), "utf8"));
  if (!Array.isArray(snapshot.rows)) {
    throw new Error("Snapshot has no rows");
  }
  const html = await readFile(join(PROJECT_ROOT, "public", "index.html"), "utf8");
  const out = resolve(args.out);
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "index.html"), toStaticHtml(html));
  await writeFile(join(out, "scan.json"), JSON.stringify({ ...snapshot, replay: true, cached: true }));
  await writeFile(join(out, "trades.json"), JSON.stringify({ trades: Array.isArray(snapshot.trades) ? snapshot.trades : [] }));
  await writeFile(join(out, "wallet.json"), JSON.stringify({ connected: false, replay: true }));
  console.log(`Static dashboard written to ${out} (scan ${snapshot.scannedAt}, ${snapshot.rows.length} tickers)`);
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});

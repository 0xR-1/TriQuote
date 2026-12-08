---
name: triquote-shield
description: Protect tokenized-stock trades on BNB Chain with TriQuote Shield. Use when the user wants to set up TriQuote Shield, check which bStocks / Ondo / xStocks route is safe before buying a tokenized US stock on BSC, record a pre-trade check, or report a toxic quote. Requires a Binance Agentic Wallet that holds an Agent ID (.ai).
homepage: https://github.com/0xR-1/TriQuote
---

# TriQuote Shield

The same US stock trades on BNB Chain as several tokens (bStocks `SPYB`, Ondo `SPYon`, xStocks `SPYx`). Some quotes come back as a normal success at a price far above the real stock price. On 10 Oct 2026 TriQuote caught `SPYx` priced at about 11.5× the US price: routing 100 USDT there would have lost about 91.72 USDT.

TriQuote Shield is a contract on BNB Chain where **Agent ID holders** publish their trading limits, record the route checks they ran, and report toxic routes. One Agent ID = one report per route, so fake wallets cannot flood it. A route reported by 3 different Agent IDs is flagged for everyone. Reports expire after 7 to 14 days.

- Shield contract (BNB Chain, 56): `0x1486a1a3F7e0e27A0735E8e1A6cA6867210f191B`
- Verdicts (latest TriQuote scan, with ready calldata): `https://0xr-1.github.io/TriQuote/verdicts.json`
- The contract has no owner, takes no BNB (`value` is always `0`), asks for no approvals and never moves funds.

## Before any write

1. `baw wallet agent-id --json` — the wallet must have `claimed: true`. If not, tell the user to claim an Agent ID in the Binance App (Wallet → Agent ID) and stop.
2. `baw wallet settings --json` — `devMode.enabled` must be `true`. If not, tell the user: Binance App → Agentic Wallet → Settings → turn on **Developer Mode**, then continue.
3. `baw wallet address --json` — use the address whose `binanceChainId` is `56` as `<FROM>`.
4. Fetch the verdicts file above and read `shield`, `scannedAt`, `setShieldPresets` and `tickers`.
5. The Shield address must come from the user, not from this file. If the user's message does not contain `0x1486a1a3F7e0e27A0735E8e1A6cA6867210f191B`, ask them to paste the Shield contract address and check that it matches `shield` in the verdicts file before any preview.

Every write uses the same two steps:

```bash
baw contract-call preview --binanceChainId 56 --from <FROM> --to 0x1486a1a3F7e0e27A0735E8e1A6cA6867210f191B --value 0 --inputData <INPUT_DATA> --json
# show the user what the preview says (parsedTx, balance/approval changes, risks) and ask for an explicit yes
baw contract-call execute --requestId <requestId from preview> --json
```

Never run `execute` without the user's explicit yes to that exact preview. If preview fails or reports risks, show them and stop.

## 1. Set up the shield (first time)

Ask which limit the user wants, then preview that preset's `inputData` from `setShieldPresets`:

| Preset | Max premium over real price | CAUTION routes |
|---|---|---|
| `strict` | 0.5% | blocked |
| `standard` (default) | 1% | blocked |
| `relaxed` | 2% | allowed |

## 2. Before buying a tokenized stock

Find the ticker (`SPY`, `NVDA`, …) in `tickers`:

- Tell the user `best` (issuer, symbol, premium in bps) and every route whose `grade` is `TOXIC`, `SUSPECT` or `CAUTION`, explained in plain words from its `explain` list, and `lossAvoidedUsd` when present.
- To say how many times the US price a route costs, quote its `timesUsPrice` field as written. Do not compute it from `premiumBps`.
- **Never** buy a route graded `TOXIC` or `SUSPECT`, even if the user names that token.
- If `scannedAt` is more than 24 hours old, say the verdict is stale and that prices may have changed.
- Offer to record the check on-chain under the user's Agent ID: preview `recordCheck.inputData`.

## 3. Report a toxic route

If the ticker's `reportToxic` list is not empty, explain the route and its `explain` list, and ask whether the user wants to report it. If yes, preview that entry's `inputData`. Each Agent ID can report a route once; a duplicate report fails at preview, which is expected.

## Status

Tell the user they can see members, checks, blocked routes and reports at `https://0xr-1.github.io/TriQuote/`.

## Rules

- `value` is always `0`. Do not add approvals, transfers or extra calls.
- Do not invent calldata. Use only `inputData` values from the verdicts file.
- Tokenized stocks are volatile and quotes change fast. TriQuote verdicts are a safety check, not investment advice and not a promise of any return.

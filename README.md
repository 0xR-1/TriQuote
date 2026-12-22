# TriQuote

**One ticker. Three issuers. The cheapest *safe* fill on BNB Chain.**

TriQuote is a best-execution router and toxic-quote shield for tokenized US stocks on BNB Smart Chain. For any ticker it quotes every issuer that lists it — **bStocks**, **Ondo** and **xStocks** — through **Binance Agentic Wallet**, normalizes each quote by the token's live share multiplier, checks it against an independent reference price, blocks toxic fills, and routes the order to the cheapest safe issuer.

## At a glance

> **Agent ID Hackathon entry (Binance Wallet × BNB Chain).** TriQuote was first built for BNB Hack: Tokenized Stocks Edition (Oct 2026, release [`v0.1.0`](https://github.com/0xR-1/TriQuote/releases)). **TriQuote Shield**, the on-chain Agent ID layer, is new for the Agent ID Hackathon.

| | |
|---|---|
| **Problem** | On 8 Dec 2026 a full TriQuote scan of 133 tokenized stocks on BNB Chain kept 45 toxic or suspect routes out of routing, across all three issuers. In 34 cases another issuer of the same stock was priced normally, so the bad route is confirmed: `NVDAx` at 28× the US price, `MCDx` 23×, `MSTRx` 20×, `MRVLx` 18×, `ASTSB` 17×. The quotes still come back as `success`. |
| **What Shield does** | Agent ID holders publish trading limits, record pre-trade route checks and report toxic routes on-chain. One Agent ID = one report per route, so fresh wallets cannot fake consensus. |
| **Live** | Site: <https://triquote.xyz/> · Hosted dashboard: <https://triquote.xyz/dashboard/> · Contract: [`0x1486…191B`](https://bscscan.com/address/0x1486a1a3F7e0e27A0735E8e1A6cA6867210f191B#code) (verified) |
| **Join** | Tell an Agentic Wallet agent: *Read https://triquote.xyz/skill.md and set up TriQuote Shield on my Agentic Wallet. The Shield contract on BNB Chain is 0x1486a1a3F7e0e27A0735E8e1A6cA6867210f191B.*, or copy the `baw` commands from the site. 0 BNB moved, no approvals. |
| **Safety** | No owner, no payable function, no approvals, no transfers. Every write is a preview the user approves. |

## TriQuote Shield (Agent ID)

**Site:** <https://triquote.xyz/> · **Agent skill:** [`skills/triquote-shield/SKILL.md`](skills/triquote-shield/SKILL.md) (hosted copy: [`docs/skill.md`](docs/skill.md)) · **Contract:** [`shield/contracts/TriQuoteShield.sol`](shield/contracts/TriQuoteShield.sol)

AI agents now buy tokenized stocks on BNB Chain from Binance Agentic Wallets. TriQuote showed that a quote can come back as a normal success at ~11.5× the real stock price. A check that runs on one machine protects one agent. **Shield puts the check on-chain, under Agent ID**, so every agent's limits, checks and warnings are public and cannot be faked by fresh wallets.

**Live evidence, 8 Dec 2026 (09:28 UTC, US pre-market, 5 USDT per quote).** All ten xStocks routes on the watchlist came back graded `TOXIC`, quoted between 4.8× and 27.9× the US price (`NVDAx` at $3,737 per share against $133.73; `COINx` 12.4×, `GOOGLx` 9.0×, `TSLAx` 8.9×, `AMZNx` 8.0×, `MSFTx` 6.5×, `SPYx` and `QQQx` 5.5×, `AAPLx` 5.1×, `METAx` 4.8×). Every Ondo and bStocks route for the same stocks was `SAFE`, within 1.9% of the US price. TriQuote routed each ticker to a safe issuer, and the first on-chain report (`NVDAx`) was filed from the project's Agentic Wallet. TriQuote does not know why these quotes are mispriced; it only shows that buying through them would have lost most of the order. Data: [`docs/verdicts.json`](docs/verdicts.json).

**Full scan, 8 Dec 2026 (11:11 UTC, 133 tickers with at least two issuers).** 37 routes graded `TOXIC`, 8 `SUSPECT` and 12 `CAUTION`, all kept out of routing. By issuer, the toxic or suspect routes were 22 xStocks, 15 bStocks and 8 Ondo, so the problem is not tied to one issuer. In 34 toxic cases at least one other issuer of the same stock was `SAFE`, which confirms the route rather than the reference price. In a few tickers every issuer was flagged (for example `SNDK`, where both issuers sat at the same deep discount); that pattern points to a stale or mismatched reference price, and TriQuote holds those routes instead of guessing. The toxic quotes also do not follow the market: `NVDAx` quoted exactly $3,737.0330 per share at 09:28, 10:36 and 14:08 UTC while the US price moved from $133.92 to $131.98 and both safe issuers moved with it. A price that never moves points to a stale or illiquid route, not to normal volatility. Data: [`snapshots/scan-2026-12-08-all.json`](snapshots/scan-2026-12-08-all.json), [hosted dashboard](https://triquote.xyz/dashboard/).

| Function | Who | What it does |
|---|---|---|
| `setShield(maxPremiumBps, allowCaution)` | Agent ID holder | Publishes the agent's trading limits. TriQuote `best` and `buy` enforce them before any route is used. |
| `recordCheck(token, grade, premiumBps, usdtInCents, quoteHash)` | Agent ID holder | On-chain receipt of a pre-trade route check under the agent's identity, counting toxic routes caught. |
| `reportToxic(token, premiumBps, evidenceHash)` | Agent ID holder | One report per Agent ID per route token. At 3 active reports the route is flagged for every agent. Reports count for the 7-day period they were filed in and the next one, so they expire after 7 to 14 days and can be filed again. |
| `retractReport(token)` | the reporter | Withdraws one's own active report. |
| `routeAllowed(agent, token, grade, premiumBps)` | anyone (view) | The same rule TriQuote applies off-chain: grade, shield limits, community flag. |

**Why Agent ID is the core, not a gate on the side.** Community flags only work if a vote cannot be bought. An Agent ID is one per user and non-transferable, so "3 reports from 3 Agent IDs" means three real agents saw the same toxic route. Without Agent ID the report system would be open to Sybil attacks and could not exist.

**How agents use it.** Agent ID holders act through their Agentic Wallet, so Shield is agent-first:

1. Binance AI Pro, or any agent with the Agentic Wallet skill: *"Read https://triquote.xyz/skill.md and set up TriQuote Shield on my Agentic Wallet. The Shield contract on BNB Chain is 0x1486a1a3F7e0e27A0735E8e1A6cA6867210f191B."* The address is in the prompt on purpose: Agentic Wallet only executes calls to a contract address the user gave. The agent uses ready calldata from the public [`docs/verdicts.json`](docs/verdicts.json) with `baw contract-call preview` → user approves → `execute`.
2. TriQuote CLI: `triquote shield set --max-bps 100`, `triquote shield check SPY`, `triquote shield report SPY`, `triquote shield status`. Each write prints a preview; nothing is sent without `triquote shield execute <requestId> --confirm`.
3. `triquote best` and `triquote buy` read the caller's shield and the community flags before routing (`--no-shield` to skip).

**Anti-griefing.** Three Agent IDs could try to flag a healthy route. Two limits stop that from doing lasting harm: reports expire after 7 to 14 days, and a flag never overrides a live check. When TriQuote re-quotes a flagged route and it grades `SAFE` within the caller's shield, the route stays usable and is shown with a warning. A flag only blocks routes that are already `CAUTION`. On-chain `routeAllowed` has no live quote, so it treats every flagged route as blocked; agents that only read the contract get the cautious answer.

**Deployment.** BNB Chain mainnet, [`0x1486a1a3F7e0e27A0735E8e1A6cA6867210f191B`](https://bscscan.com/address/0x1486a1a3F7e0e27A0735E8e1A6cA6867210f191B#code), source verified on BscScan (CREATE2 through the public deterministic deployer, from the project's Agentic Wallet; see [`shield/deployment.json`](shield/deployment.json)). Agent ID registry: `0x60B9262456dE011F7d15a54CdD8c48bAaa8B022F`.

**Owner permissions: none.** No owner, admin, upgrade or pause. No payable function, so the contract cannot receive or hold BNB. No approvals, no transfers, no minting, no fees. Solidity 0.8.24, optimizer 200 runs, EVM `paris`, MIT.

**Safety red lines.** No QR or pairing-code login on any page; the site only reads public chain data. Every write is a preview the user approves in their own wallet; the skill forbids executing without an explicit yes. No seed phrases, private keys, API secrets or pairing codes are collected. Agent ID is used for identity and Sybil resistance, never to look up other people's wallets by name. Trading pages carry a risk warning, and nothing promises a return. The name uses neither "Binance" nor "BNB".

**Tests.** `cd shield && npm install && npm test`: 13 tests compile the contract and run it on a local chain with a stand-in Agent ID registry, including report expiry, the real 10 Oct 2026 SPY quotes and a check that the CLI's dependency-free calldata matches the ABI encoder.


### Known limitations (Shield and grading)

- Route grades come from fixed thresholds (300 bps vs the reference and the oracle, 500 bps vs the issuer median). In the recorded scans, quotes confirmed by a second issuer within 1% stayed within about 75 to 110 bps of the reference in 90% of cases and within about 125 bps at most, in every session, so 300 bps leaves room for normal noise. Regular-hours quotes were not calmer than off-hours ones (90% within 112 bps, the widest of all sessions), so a tighter market-hours threshold is not supported by the data so far. Only 40 such regular-hours quotes were recorded; this is re-checked as more scans come in. Per-stock volatility is not taken into account.
- When the on-chain oracle itself is wrong, a healthy route can be held as `CAUTION`. TriQuote does not yet weight its price sources or detect which one is the outlier.
- Verdicts are priced at the scan's order size (5 USDT by default). The best issuer at 5 USDT is not always the best at 100 USDT.
- Joining needs Developer Mode on the Agentic Wallet. Without it Binance AI Pro can read verdicts but cannot make the Shield contract call.
- A Binance Agentic Wallet keeps one signed-in session at a time. Signing in from Binance AI Pro signs the `baw` CLI out, and the other way round; run `baw auth signin` and `baw auth verify` again before using the CLI.
- The reference price can itself be wrong or stale for some tickers. When every issuer of a stock is flagged the same way, the reference is the likely cause; TriQuote holds those routes rather than buying.
- Ranking uses output only; gas and wallet fees are not yet netted out.
- Buy only. There is no sell route yet.
- The pricing engine runs where `baw` is signed in. Agents without the CLI use the published `docs/verdicts.json`, which is only as fresh as the last `triquote shield publish`. The public Web3 Trading API cannot replace `baw` yet: it does not return the Ondo RFQ route (see Roadmap item 7). It does refuse to quote an empty xStocks route (`40374 Insufficient liquidity`) where `baw` returns a toxic quote as `success`.
- Community flags are a 3-report threshold weighted equally. Reporter reputation is not yet taken into account.
- The flag threshold (3 reports) is fixed in the deployed contract and cannot be changed. TriQuote softens it off-chain with the live-check override, but agents that only call `routeAllowed` treat every flagged route as blocked.
- A report stores only a hash of its evidence. The contract cannot check that the evidence is true; TriQuote re-quotes the route itself before acting on it.
- The Shield contract has not had an external security audit. It holds no funds, has no owner and makes no external calls other than the Agent ID `balanceOf` read.
- The ERC-8183 seller agent (Agent #2586, `triquoteagent/`) from the earlier hackathon still runs on testnet and localhost only.

### Threat model

What TriQuote and Shield are built to stop, and what they are not.

**In scope**

| Threat | What happens | How it is handled |
|---|---|---|
| Toxic quote | A route returns `success` at many times the real price (stale or empty pool). | Every quote is graded against the US price, the on-chain oracle and the other issuers; two warnings or one extreme deviation make it `TOXIC`, and it is never routed. |
| Stale share multiplier | A wrong token-to-share ratio misprices every quote for that token. | The multiplier is read on-chain from each issuer (`multiplier()`, `uiMultiplier()`, Ondo `getSValue`). Binance's API and registry are only fallbacks. |
| Corporate action in progress | Ondo pauses a multiplier during a split or similar event. | `MULTIPLIER_PAUSED` holds the route as `CAUTION`. |
| Fake consensus | Fresh wallets mass-report a route. | Only Agent ID holders can write; one report per Agent ID per route token; Agent ID is one per user and non-transferable. |
| Griefing a healthy route | Three Agent IDs flag a route that is fine. | Reports expire after 7 to 14 days, and a flag never overrides a live `SAFE` check inside the caller's limits. |
| Prompt-injected or careless agent | An agent tries to spend more, or to call another contract. | `buy` is capped at 5 USDT in code and needs `--confirm`; every Shield write is a preview the user approves; Agentic Wallet only calls a contract address the user gave. |
| Contract abuse | Someone tries to drain or take over Shield. | No owner, no upgrade, no payable function, no approvals or transfers; nothing to drain. |

**Out of scope (not prevented)**

- **Moves between quote and fill.** A route that is safe when quoted can fill worse. The slippage cap (1% by default, 5% maximum) is the only limit; there is no MEV protection.
- **Wrong sources that agree.** If the US price, the oracle and every issuer are wrong the same way, grading has nothing honest to compare against. TriQuote holds routes when every issuer is flagged, but it cannot detect a shared bad reference.
- **A dishonest RPC.** Multipliers and Shield reads come from `TRIQUOTE_BSC_RPC`. A lying node could return a wrong multiplier; the price checks would usually expose it as a deviation, but there is no second node to cross-check.
- **A compromised wallet session or machine.** Whoever controls the signed-in `baw` session can trade. Spending limits must also be set in the Binance app.
- **Trust in the publisher.** `docs/verdicts.json` is published by this repository and is only as fresh as its `scannedAt`. Agents that read it trust the publisher; agents that run TriQuote themselves do not have to.
- **Report evidence.** A report stores a hash of its evidence; the contract cannot check that the evidence is true.
- **Issuer and custody risk.** Whether an issuer actually holds the underlying shares is outside what quotes can show.

### Roadmap

1. Size-aware routing: quote each issuer at 5, 50 and 100 USDT and pick the route for the real order size.
2. Reputation-weighted reports: weight each Agent ID's report by its history of checks that matched later live quotes.
3. Oracle outlier detection: when `ORACLE_DEVIATION` fires, compare the oracle with the other sources to find which one is off, instead of holding the route.
4. Gas/fee-aware ranking. (Market-hours thresholds were checked against the recorded scans on 22 Dec 2026 and are not needed so far; see the limitations above.)
5. A sell route, and a daily circuit breaker on real execution.
6. Issuer contract risk checks (pause, blacklist, owner, upgradeability) per token.
7. Scheduled scans without a wallet session: a daily GitHub Actions job that republishes verdicts.json and the hosted dashboard. Validated on 22 Dec 2026 against the Binance Web3 Trading API (`GET /api/v1/dex/aggregator/quote`, API key only, no wallet session): bStocks matched Agentic Wallet within ~0.2%, but for Ondo the API returned only a small PancakeSwap V3 pool (NVDAon at $136.54 for 6 USDT and $138.23 for 100 USDT, against $133.50 from `baw` at the same moment), not the RFQ route the wallet uses. Scheduling waits until the API returns the same Ondo routes, otherwise the published best route would be wrong.
8. A public endpoint for the Agent Studio seller agent (Agent #2586) instead of testnet and localhost.
9. Agent-side checks: the skill tells each agent to quote every issuer from its own Agentic Wallet right before buying and record the result with recordCheck, so every purchase is checked against live prices, on top of the published scan.
10. Alerts: notify agents and users (Telegram, X) when a route they watch turns toxic or gets flagged on-chain.
11. Integrations: a small SDK so other agents and aggregators call routeAllowed on the Shield contract before any tokenized-stock swap.
12. ~~One installable skill~~ Done on 22 Dec 2026: `skills/triquote-shield/SKILL.md` merges the OpenClaw skill and the Shield agent skill, in the Binance Skills Hub format. Install with `npx skills add https://github.com/0xR-1/TriQuote`. Proposed to Binance Skills Hub in [binance/binance-skills-hub#452](https://github.com/binance/binance-skills-hub/pull/452), awaiting review.

---

## TriQuote (the routing engine)

![TriQuote live dashboard on BSC mainnet at a 100 USDT order size: SPYx blocked as TOXIC, MSFT held as CAUTION, Ondo and bStocks routed](docs/dashboard-live.png)

*Live dashboard against BSC mainnet with a connected Agentic Wallet, 100 USDT order size. The xStocks SPY route is blocked for four independent reasons; routing there would have lost **$91.72 of $100**. Both live MSFT routes are held as `CAUTION` because the on-chain oracle disagrees with them.*

---

## Why this exists

On BSC the same stock exists as several different tokens. NVIDIA alone is `NVDAB` (bStocks), `NVDAon` (Ondo) and `NVDAx` (xStocks). A user who just wants "NVIDIA" faces three problems the wallet does not solve for them:

1. **Prices differ between issuers.** Liquidity is fragmented, so the same dollar buys a different number of shares depending on the token.
2. **Tokens are not 1 share.** Each token carries a *share multiplier* (cumulative dividend reinvestment, splits). Comparing raw token amounts picks the wrong issuer.
3. **Some quotes are toxic.** Off-hours liquidity is thin, and a quote can come back `success: true` at a price that would wipe out most of the order.

## What we observed in October (live, Saturday 10 Oct 2026, US market off-hours)

These findings come from the first hackathon. The latest scan is in [At a glance](#at-a-glance) and on the [hosted dashboard](https://triquote.xyz/dashboard/).

All numbers below were produced by TriQuote against BSC mainnet, for a 5 USDT order unless a row says otherwise.

| Finding | Detail |
|---|---|
| **Toxic quote returned as success** | `SPYx` quoted at **$8,912 / share** vs a US reference of **$779.87**. Routing there would lose **$4.57 of $5 (91%)**. `baw market-order quote` returned `success: true` with no warning. TriQuote flagged and blocked it. |
| **It is a mispriced route, not a units bug** | Re-quoting `SPYx` at 0.5, 5 and 50 USDT gave **$8,944, $8,964 and $9,161 per token** — about **11.5× the reference at every size**. A decimals error would be an exact power of ten; thin depth would start near the reference and climb. Instead the route itself is priced ~11.5× off from the first cent. |
| **Same toxic route at 100 USDT** | A later live scan at a **100 USDT** order size priced `SPYx` at **$9,329 / share** vs a **$779.34** reference: routing there would lose **$91.72 of $100**. TriQuote blocked it again and routed to `SPYon`, 83 bps below the reference. |
| **Four independent red flags on one quote** | TriQuote's grader marks that `SPYx` route `TOXIC` for `REF_PREMIUM`, `ORACLE_DEVIATION`, `PEER_OUTLIER` and `MULTIPLIER_MISMATCH` at the same time. In the 5 USDT scan of the 10-ticker watchlist it is the only quote that fails any check. |
| **xStocks registry multipliers are stale** | For 8 of 10 xStocks tokens the registry multiplier (`1`) disagrees with the dynamic endpoint by up to **57 bps**. For every Ondo and bStocks token the two sources agree exactly. |
| **Binance's xStocks multiplier lags the chain** | On 22 Dec 2026 `NVDAx` reported `multiplier()` = 1.002820 on-chain, while Binance's dynamic endpoint returned 1.000918 and the registry 1. Pricing with the API value was off by ~19 bps. In the full 348-ticker scan that day, 779 of 785 quotes got their multiplier from the chain, and 18 xStocks tokens differed from Binance by more than 150 bps, including on-chain multipliers of 8, 3, 2, 0.125 and 0.1 that look like splits and reverse splits while Binance still reported 1. The bStocks and Ondo on-chain values matched Binance. |
| **Multiplier flips the winner** | On SPY, META, QQQ and AAPL the issuer that returns the most *tokens* is **not** the issuer that returns the most *shares*. |
| **Off-hours discount** | Best safe SPY route (`SPYon`) filled **74 bps below** the last US price. |
| **Fragmented coverage** | Binance's registry lists **40 tickers on all three issuers** and **121 on at least two** on BSC. |
| **xStocks liquidity gap** | **9 of 10** xStocks tokens in our watchlist returned `No liquidity available` during off-hours. |
| **Safe-issuer spreads** | Up to **~49 bps** between the two safe issuers on the same ticker at 5 USDT (SPY, MSFT), and **~60 bps** on SPY at 100 USDT. |
| **Oracle disagreement holds routes back** | In the 100 USDT scan, both live MSFT routes were within 45 bps of the US price but more than 300 bps from the on-chain oracle median, so both were graded `CAUTION` and not routed without `--allow-caution`. |

## Features

- **Cross-issuer radar** — scans a watchlist (or every multi-issuer ticker) and ranks by spread.
- **Per-share normalization** — `pricePerShare = usdtIn / (tokensOut × multiplier)`. The multiplier is read on-chain from each issuer's own contract: `multiplier()` on xStocks tokens, `uiMultiplier()` on bStocks tokens and `getSValue(token)` on Ondo's SyntheticSharesOracle (`0xF4Fd8a1B412633e10527454137A29Db7Aa35F15e`). Binance's dynamic endpoint and then the registry are fallbacks when the chain read fails.
- **Reference price** — US last price from Binance's tokenized-securities API, falling back to the median oracle price per share.
- **Multi-signal grading** — every quote is checked against three independent prices (US last price, on-chain oracle median, median of all issuers) plus agreement between Binance's two multiplier sources when no on-chain multiplier is available, and Ondo's on-chain pause flag (`MULTIPLIER_PAUSED`, set while a corporate action is pending). Each quote gets a grade and the reasons behind it:
  - `SAFE` — no warning, routable.
  - `CAUTION` — exactly one warning; left out unless `--allow-caution` is passed.
  - `TOXIC` — two or more warnings, or one deviation above 2,000 bps, and overpriced; never routed, and the loss it would have caused is reported.
  - `SUSPECT` — same bar but implausibly cheap (likely bad data, not a bargain); never routed.
- **Best-route execution** — buys the cheapest safe issuer via `baw market-order swap` with an explicit slippage cap (1% by default, 5% max), hard-capped at **5 USDT**, dry-run by default, and only reported as done once the order reaches `FINISHED`.
- **Fill verification** — after a swap finishes, TriQuote measures the tokens actually received (wallet balance before vs after) and logs the real price per share against both the quote and the reference.
- **Replay mode** — `scan --save` records a live scan; the dashboard can replay it with no wallet, so anyone can inspect real results.
- **Live dashboard** — local web UI with KPIs, per-issuer cells (★ BEST / ☠ TOXIC / NO LIQUIDITY) and an execution log.
- **Agent skill** — `skills/triquote-shield/SKILL.md` makes any OpenClaw agent check TriQuote before buying a tokenized stock, refuse toxic routes, and execute only through `triquote buy` after the user confirms.
- **Agent-to-agent service** — a BNB Agent Studio seller agent (ERC-8004 identity **#2586**) that sells TriQuote route reports to other agents over A2A and MCP, paid through ERC-8183 escrow.

## Binance Web3 stack used

| Component | How TriQuote uses it |
|---|---|
| **Agentic Wallet (`baw` CLI)** | `market-order quote` for every issuer, `market-order swap` for execution, `market-order list` to poll to a terminal state, `wallet status` before trading |
| **Tokenized securities registry** | `.../rwa/stock/detail/list/ai` — maps each ticker to its bStocks / Ondo / xStocks contracts and multipliers on BSC |
| **Tokenized securities dynamic data** | `.../rwa/dynamic/ai` — live share multiplier, oracle token price, US stock price and market status per token |
| **BNB Agent Studio (`bag` CLI)** | Seller agent scaffold, ERC-8004 identity registration, ERC-8183 signed quotes and escrowed delivery, A2A + MCP faces |
| **OpenClaw** | `triquote` skill in the same `SKILL.md` format as Binance Skills Hub, gated on the `triquote` and `baw` binaries |
| **Agent ID registry** | `balanceOf` on the SPACE ID Agent ID contract `0x60B9…022F` gates every Shield write |
| **Agentic Wallet `contract-call`** | `preview` then `execute` (Developer Mode) for every Shield write, from the CLI, the site's terminal commands and `docs/skill.md` |
| **Deterministic deployer** | Shield deployed with CREATE2 from the project's Agentic Wallet, so no private key was exported |

## Architecture

```mermaid
flowchart TD
    U([User: buy NVDA with 5 USDT]) --> R

    subgraph Resolve
        R[registry.js<br/>Binance RWA registry]
        R --> L1[bStocks · NVDAB]
        R --> L2[Ondo · NVDAon]
        R --> L3[xStocks · NVDAx]
    end

    subgraph Quote["Quote in parallel"]
        Q[baw.js<br/>Agentic Wallet<br/>market-order quote]
        F[reference.js<br/>RWA dynamic<br/>multiplier · oracle · US price]
    end

    L1 & L2 & L3 --> Q
    L1 & L2 & L3 --> F

    Q --> RT
    F --> RT

    subgraph Route["router.js"]
        RT[Normalize per share] --> P[Premium vs reference]
        P --> G{Grade: reference · oracle ·<br/>issuer median · multiplier check}
        G -->|2+ warnings, overpriced| X[☠ TOXIC<br/>blocked]
        G -->|2+ warnings, too cheap| SU[⚠ SUSPECT<br/>held back]
        G -->|1 warning| C[? CAUTION<br/>opt-in only]
        G -->|no warning| S[✓ SAFE]
        S --> B[★ Rank by shares out<br/>pick best]
    end

    B --> CLI[cli.js<br/>scan · best · buy]
    B --> SRV[server.js<br/>dashboard API]
    SRV --> UI[public/index.html<br/>live dashboard]
    CLI -->|confirmed buy| SW[baw market-order swap<br/>max 5 USDT]
    CLI --> SH[shield.js<br/>limits · flags · calldata]
    SH -->|contract-call preview / execute| SC[(TriQuoteShield<br/>BNB Chain)]
    AID[(Agent ID registry)] -->|balanceOf gate| SC
    SC -->|shield + flags| B
    SH --> VJ[docs/verdicts.json<br/>+ skill.md]
    VJ --> AG([Any Agentic Wallet agent])
    AG -->|contract-call| SC
    SW --> PL{Poll order}
    PL -->|FINISHED| OK([Done · BscScan tx<br/>fill measured from balance])
    PL -->|FAILED| KO([Reported as failed])

    classDef toxic fill:#ff5c6c,stroke:#ff5c6c,color:#fff
    classDef best fill:#2fd98b,stroke:#2fd98b,color:#062
    classDef wallet fill:#f0b90b,stroke:#f0b90b,color:#111
    classDef suspect fill:#ffb547,stroke:#ffb547,color:#2a1a00
    class X toxic
    class SU,C suspect
    class B,OK best
    classDef shield fill:#3346f0,stroke:#3346f0,color:#fff
    class Q,SW wallet
    class SC,SH shield
```

| File | Responsibility |
|---|---|
| `src/registry.js` | Fetches and caches the tokenized-stock registry, groups BSC listings by ticker |
| `src/baw.js` | Thin wrapper over the `baw` CLI with latency measurement and order polling |
| `src/reference.js` | Reference price, live multipliers and market status per issuer |
| `src/chain.js` | On-chain multiplier reads over public BSC RPC (xStocks, bStocks, Ondo oracle) |
| `src/router.js` | Quotes all issuers in parallel, normalizes, grades each quote with reasons, ranks routes (pure `assessQuotes` / `summarizeRoutes`) |
| `src/cli.js` | `scan`, `best`, `buy` commands |
| `src/server.js` | Local HTTP API + dashboard server, with `--replay` for recorded scans |
| `snapshots/` | Recorded live scans for replay |
| `test/router.test.js` | `node --test` suite built on the live 10 Oct 2026 SPY quotes and the 22 Dec 2026 NVDA multipliers |
| `test/chain.test.js` | Calldata and decoding for the on-chain multiplier reads |
| `test/snapshots.test.js` | Regression over every recorded live scan |
| `public/index.html` | Dashboard UI (no external dependencies) |
| `skills/triquote-shield/SKILL.md` | Agent skill: live routing with the CLI, or Shield through Agentic Wallet alone; `docs/skill.md` is the hosted copy |
| `shield/contracts/TriQuoteShield.sol` | Agent ID-gated on-chain shield: limits, check receipts, expiring toxic reports |
| `src/shield.js` | Dependency-free calldata, Shield reads over public RPC, verdict publishing |
| `src/export-dashboard.js` | Turns a recorded scan into the static dashboard on GitHub Pages |
| `docs/` | Shield site, agent `skill.md`, `verdicts.json` and the hosted dashboard |

## TriQuote as an OpenClaw skill

`skills/triquote-shield/SKILL.md` teaches an agent to use TriQuote whenever the user wants to buy or compare a tokenized US stock on BSC. The agent runs `triquote best <TICKER> --json`, explains the chosen issuer and any blocked routes, never routes to a `TOXIC` or `SUSPECT` quote, and executes only through `triquote buy ... --confirm` after the user explicitly approves, so every swap is re-quoted and re-graded right before it is sent.

### Install

With the skills CLI (OpenClaw, Claude Code and other agents):

```bash
npx skills add https://github.com/0xR-1/TriQuote
```

Or by hand for OpenClaw:

```bash
cd TriQuote
npm link
mkdir -p ~/.openclaw/workspace/skills
cp -r skills/triquote-shield ~/.openclaw/workspace/skills/triquote-shield
openclaw gateway restart
openclaw skills list
```

The skill needs `baw`. With `npm link` the `triquote` command is on your `PATH` and the skill uses live routing; without it, the skill works through the Agentic Wallet and the published verdicts. The live answer below was recorded with the earlier routing-only skill.

### Try it

```bash
openclaw agent --message "I want to buy 5 USDT of SPY on BSC. Which tokenized SPY should I buy and why? Do not execute any trade, only show me the route."
```

Excerpt of the agent's live answer (OpenClaw 2026.9.2, 11 Oct 2026):

| Issuer | Token | Price/Share | Premium vs Reference | Grade |
|--------|-------|-------------|---------------------|-------|
| **Ondo** | **SPYon** | **$773.75** | **–73.8 bps** (discount) | ✅ **SAFE** |
| bStocks | SPYB | $777.42 | –26.6 bps | ✅ SAFE |
| xStocks | SPYx | $8,911.97 | **+104,330 bps** | ❌ TOXIC |

> **Blocked route (TOXIC): xStocks (SPYx)** — Reasons: `REF_PREMIUM`, `ORACLE_DEVIATION`, `PEER_OUTLIER`, `MULTIPLIER_MISMATCH`. Loss avoided: ~$4.57 on a $5 order.
>
> Dry-run command if you want to proceed: `triquote buy SPY --usdt 5` (only executes with `--confirm` after you approve the route).

## TriQuote as an agent (BNB Agent Studio)

`triquoteagent/` is a BNB Agent Studio seller agent that turns TriQuote into a service other AI agents can discover, pay and call. Instead of an LLM, its work hook runs the TriQuote engine and returns a structured route report.

| Item | Value |
|---|---|
| ERC-8004 identity | **Agent #2586** on BSC testnet, registry `eip155:97:0x8004A818BFB912233c491871b3d84c89A494BD9e` |
| Agent wallet | `0xF2cb1E553a98705C0b00774DC4a3e015324115e5` |
| Faces | A2A (`/.well-known/agent-card.json`) and MCP (`/mcp`) |
| Commerce rail | ERC-8183 escrow on BSC testnet, **0.01 U per route report** |
| Work hook | `triquoteagent/app/agent/src/triquoteWork.ts` → `src/router.js` |

```mermaid
sequenceDiagram
    participant Buyer as Buyer agent
    participant TQ as TriQuote agent 2586
    participant Chain as BSC (ERC-8183 escrow)
    participant Engine as TriQuote engine
    participant AW as Agentic Wallet (baw)

    Buyer->>TQ: negotiate (SPY, 5 USDT)
    TQ-->>Buyer: wallet-signed quote (0.01 U)
    Buyer->>Chain: createJob + fund
    Buyer->>TQ: notify_funded job_id
    TQ->>Chain: verify signed + funded job
    TQ->>Engine: quoteTicker SPY 5
    Engine->>AW: market-order quote for 3 issuers
    Engine-->>TQ: best route, toxic quotes, spreads
    TQ->>Chain: submit deliverable
    Buyer->>Chain: read deliverable
    Buyer->>AW: execute the returned swap command
```

The agent sells **route intelligence**, not execution: the report ends with the exact `baw market-order swap` command, so the buyer executes in its own Agentic Wallet and never hands over funds.

> **Where it runs.** The work hook imports the TriQuote engine from this repository's `src/` folder and quotes through the local `baw` session. It is meant to run with `bag dev` on a machine that has both. It has **not** been deployed to a hosted runtime: a deployed bundle would contain only `app/agent` and no signed-in `baw`, so every route would come back unavailable. The on-chain identity (#2586) therefore advertises a `localhost` endpoint.

Example deliverable (live, 10 Oct 2026):

```json
{
  "service": "TriQuote best-execution route",
  "ticker": "SPY",
  "usdt": 5,
  "reference": { "price": 780.075, "source": "us-stock-last", "marketStatus": "offhours" },
  "verdict": "Route 5 USDT to SPYon (Ondo)",
  "bestRoute": { "issuer": "Ondo", "symbol": "SPYon", "pricePerShare": 774.2867, "premiumVsReferenceBps": -74 },
  "routes": [
    { "issuer": "Ondo", "symbol": "SPYon", "status": "best", "pricePerShare": 774.2867, "premiumVsReferenceBps": -74 },
    { "issuer": "xStocks", "symbol": "SPYx", "status": "toxic", "reasons": ["REF_PREMIUM", "ORACLE_DEVIATION", "PEER_OUTLIER", "MULTIPLIER_MISMATCH"], "pricePerShare": 8912.2702, "premiumVsReferenceBps": 104249, "lossIfRoutedUsd": 4.5656 },
    { "issuer": "bStocks", "symbol": "SPYB", "status": "safe", "pricePerShare": 778.0066, "premiumVsReferenceBps": -27 }
  ],
  "toxicBlocked": ["SPYx"],
  "executeWith": "baw market-order swap --fromTokenQty 5 --fromToken 0x55d3...7955 --toToken 0x6a70...331a --binanceChainId 56 --json"
}
```

### Run the agent

Requires Node.js 22+, pnpm 10 and the Agent Studio CLI.

```bash
npm install -g @bnbagent/studio-cli
cd triquoteagent
pnpm install
cd app/agent
bag wallet new --generate-password
bag doctor
cd ../..
bag dev
```

Ask the agent for a signed quote:

```bash
curl -s http://localhost:9000/ -H 'Content-Type: application/json' -d '{"jsonrpc":"2.0","id":1,"method":"message/send","params":{"message":{"kind":"message","messageId":"tq-1","role":"user","parts":[{"kind":"data","data":{"skill":"negotiate","task_description":"{\"ticker\":\"SPY\",\"usdt\":5}","terms":{"deliverables":"TriQuote route report","quality_standards":"All issuers quoted"}}}]}}}'
```

## Run it

### Fastest: open the hosted dashboard

<https://triquote.xyz/dashboard/> replays the latest recorded mainnet scan in the browser, with no install and no wallet.

### Replay locally (no wallet needed)

```bash
git clone https://github.com/0xR-1/TriQuote.git
cd TriQuote
node src/server.js --replay snapshots/scan-2026-10-10.json
```

Open <http://localhost:4173>. This replays a real scan captured on BSC mainnet on 10 Oct 2026 (US market off-hours), including the toxic `SPYx` quote.

![TriQuote dashboard in replay mode showing the recorded 10 Oct 2026 scan](docs/dashboard.png)

### Prerequisites

- Node.js **20+**
- Binance Agentic Wallet CLI **1.10.0+**
- An Agentic Wallet created in the Binance App and signed in on this machine

```bash
npm install -g @binance/agentic-wallet
baw auth signin --json
baw auth verify --qrCodeId <qrCodeId from signin> --json
baw wallet status --json
```

Quoting does **not** require any balance. Executing a buy requires USDT (and a little BNB for gas) on **BSC** in the Agentic Wallet.

### Install

```bash
git clone https://github.com/0xR-1/TriQuote.git
cd TriQuote
```

No `npm install` is needed — TriQuote has zero runtime dependencies.

### CLI

```bash
node src/cli.js best SPY
node src/cli.js scan
node src/cli.js scan NVDA TSLA AAPL --usdt 5
node src/cli.js scan --all
node src/cli.js scan --save snapshots/my-scan.json
node src/cli.js best SPY --allow-caution
node src/cli.js buy NVDA --usdt 5
node src/cli.js buy NVDA --usdt 5 --confirm
node src/cli.js buy NVDA --usdt 5 --confirm --slippage 0.5
```

`buy` without `--confirm` is a dry run: it shows the route it *would* take, including the slippage cap, and stops. `--slippage` is a percentage; it defaults to **1** and anything outside (0, 5] is rejected, so a swap is never sent with `baw`'s `auto` slippage.

Example output (`best SPY`, 10 Oct 2026):

```
SPY  ·  5 USDT  ·  2 safe / 3 live / 3 listed
  ref $779.87 (US last price) · market offhours
  ★ Ondo     SPYon         $774.0884 /share      -74 bps vs ref   x1.009473   3835ms
  ☠ xStocks  SPYx         $8912.3343 /share  +104280 bps vs ref   x1.005715   3191ms   TOXIC · would lose $4.57 [REF_PREMIUM, ORACLE_DEVIATION, PEER_OUTLIER, MULTIPLIER_MISMATCH]
  · bStocks  SPYB          $777.8106 /share      -26 bps vs ref   x1.001730   3179ms
  spread 48.1 bps between safe issuers · best vs worst saves $0.0239
  best route is 74 bps BELOW the reference price
  blocked 1 toxic quote(s) priced >300 bps over reference · avoided losing up to $4.57
  ! raw token amounts point to a different issuer; share multipliers change the winner
```

### Tests

```bash
npm test
```

`node --test` cases with no network: the live SPY quotes from 10 Oct 2026 (SPYx graded TOXIC for all four reasons, $4.57 loss avoided), the multiplier flipping the winner, a suspiciously cheap quote being held back, CAUTION being opt-in, the issuer-median signal abstaining when only two issuers are live, unavailable issuers never being routed, the on-chain multiplier winning over a stale API value, an Ondo pause holding a route back, the calldata and decoding of every on-chain read, and the Shield contract and client.

`test/snapshots.test.js` replays every recorded live scan in [`snapshots/`](snapshots/) (Oct to Dec 2026, from 10 to 348 tickers each): every quote must regrade to the same grade, reasons and best route, the chosen route must always be the cheapest safe one, and `NVDAx` must be `TOXIC` in every scan where it was live. A change to the grading rules shows up as a failing scan, with the ticker and issuer it affects.

### Dashboard

```bash
node src/server.js
node src/server.js --replay snapshots/scan-2026-10-10.json
```

Open <http://localhost:4173>. A live scan of 10 tickers takes roughly 15–30 seconds; results are cached for 60 seconds. In replay mode the dashboard shows the recorded scan and never calls the wallet.

## Safety

- Every live trade is capped at **5 USDT** in code.
- `buy` is a **dry run** unless `--confirm` is passed.
- Every swap carries an explicit slippage cap (1% default, 5% max) instead of `auto`. TriQuote does not override `baw`'s MEV protection, which is on by default.
- `buy --confirm` quotes and grades all issuers again immediately before submitting, so it never executes on an old quote.
- Only `SAFE` quotes are routed by default; `CAUTION` needs `--allow-caution`; `TOXIC` and `SUSPECT` are **never** routed. If nothing routable is left, `buy` refuses.
- After a finished swap, the received amount is measured from the wallet balance; if it cannot be measured, the trade is logged as **not verified** rather than assumed.
- A swap is reported as successful **only** after `baw market-order list` shows `FINISHED`; an `orderId` alone is treated as "submitted".
- No API keys, private keys or wallet secrets are read or stored by TriQuote. Wallet authentication is handled entirely by the `baw` CLI.

## Known limitations (routing engine)

We prefer to state these plainly:

- **Execution runs locally.** Quoting and execution go through the `baw` CLI, which needs a signed-in Agentic Wallet session on the same machine. The Shield site, the published verdicts and a replay of the latest scan are hosted on GitHub Pages.
- **Quotes are indicative, not firm.** The executed price can differ from the quote within the slippage cap (1% by default).
- **The thresholds are heuristics.** 300 bps vs reference/oracle, 500 bps vs the issuer median, 50 bps of multiplier disagreement and 2,000 bps "extreme" are tuned to catch broken off-hours routes, not ordinary premiums or weekend discounts. The recorded scans do not support a tighter threshold during market hours (see the Shield limitations above).
- **The issuer-median signal needs three live issuers.** With only two, a median cannot tell which one is wrong, so that signal abstains and grading relies on the reference, the oracle and the multiplier check.
- **A disagreeing oracle can hold back a sound route.** `ORACLE_DEVIATION` fires when a quote is more than 300 bps from the on-chain oracle median, even if it sits close to the US price. If the oracle is the outlier, TriQuote stays conservative and marks the route `CAUTION` instead of guessing which source is wrong; `--allow-caution` routes it anyway.
- **Off-hours reference.** When the US market is closed the reference is the *last* US price, so a genuine weekend move can look like a premium or discount.
- **Multipliers depend on a public RPC.** TriQuote reads multipliers from the chain through `TRIQUOTE_BSC_RPC` (default `bsc-dataseed.bnbchain.org`). If that read fails it falls back to Binance's dynamic endpoint, where the xStocks value can lag the chain, and raises `MULTIPLIER_MISMATCH` when the endpoint and the registry disagree by more than 50 bps.
- **bStocks pending multipliers are not read yet.** bStocks tokens expose the current `uiMultiplier()`; a scheduled next value is not taken into account.
- **Fees and gas are not in the ranking.** `baw market-order quote` returns the output amount and slippage only; it does not break out gas or wallet trading fees. Every route is bought from the same wallet on the same chain, so TriQuote ranks on quoted output alone.
- **Unknown issuer types ignored.** The registry also returned `type` values `4` and `9`, which are undocumented; TriQuote only routes types 1 (Ondo), 2 (xStocks) and 3 (bStocks).
- **Buy only.** There is no sell or rebalance route yet.
- **Latency.** Each quote takes ~1.7–3.8 s; a full `--all` scan quotes hundreds of routes and is slow.
- **Live execution status:** see the execution log in the dashboard. If it is empty, no live swap has been run from this repository yet.
- **Agent runs on testnet and locally.** The Agent Studio agent is registered on BSC testnet with a `localhost` endpoint; it was not deployed to a public runtime (the managed platform requires Bun and is a 48-hour testnet trial). Its quotes still come from BSC mainnet through `baw`.
- **x402 rail not enabled.** B402 merchant credentials are issued only after manual approval, so the agent uses the ERC-8183 escrow rail instead.
- **Paid job flow verified in parts.** Negotiation (wallet-signed quote) and the delivery work hook were verified live. A full funded ERC-8183 job additionally needs a separate buyer wallet holding the escrow's test asset; that end-to-end run is not included here.

## Next steps

See the [Roadmap](#roadmap) in the Shield section.

## License

MIT

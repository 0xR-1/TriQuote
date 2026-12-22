import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { assessQuotes, summarizeRoutes, GRADES } from "../src/router.js";

const SNAPSHOT_DIR = fileURLToPath(new URL("../snapshots/", import.meta.url));
const snapshots = fs
  .readdirSync(SNAPSHOT_DIR)
  .filter((name) => name.endsWith(".json"))
  .sort()
  .map((name) => ({ name, data: JSON.parse(fs.readFileSync(SNAPSHOT_DIR + name, "utf8")) }));

const withoutGrades = ({ grade, reasons, signals, toxic, suspect, caution, ...quote }) => quote;

function referenceOf(row) {
  return {
    referencePrice: row.reference.price,
    referenceSource: row.reference.source,
    usStockPrice: row.reference.usStockPrice,
    oracleMedian: row.reference.oracleMedian,
    marketStatus: row.reference.marketStatus
  };
}

function regrade(row) {
  const reference = referenceOf(row);
  const quotes = assessQuotes(row.quotes.map(withoutGrades), reference);
  return summarizeRoutes({
    ticker: row.ticker,
    usdtAmount: row.usdtAmount,
    quotedAt: row.quotedAt,
    listingsCount: row.issuersListed,
    reference,
    quotes,
    allowCaution: row.allowCaution
  });
}

test("recorded scans are available for regression", () => {
  assert.ok(snapshots.length >= 5, `only ${snapshots.length} snapshots`);
  const dates = new Set(snapshots.map(({ data }) => data.scannedAt.slice(0, 10)));
  assert.ok(dates.size >= 5, `only ${dates.size} distinct scan dates`);
});

for (const { name, data } of snapshots) {
  test(`${name}: every recorded quote regrades to the same grade, reasons and best route`, () => {
    for (const row of data.rows) {
      const summary = regrade(row);
      summary.quotes.forEach((quote, index) => {
        const recorded = row.quotes[index];
        assert.equal(quote.grade, recorded.grade, `${recorded.symbol} grade`);
        assert.deepEqual(quote.reasons, recorded.reasons ?? [], `${recorded.symbol} reasons`);
      });
      assert.equal(summary.best?.symbol ?? null, row.best?.symbol ?? null, `${row.ticker} best route`);
    }
  });

  test(`${name}: the chosen route is always safe and the cheapest safe route`, () => {
    for (const row of data.rows) {
      const summary = regrade(row);
      if (!summary.best) {
        continue;
      }
      const allowed = row.allowCaution ? [GRADES.SAFE, GRADES.CAUTION] : [GRADES.SAFE];
      assert.ok(allowed.includes(summary.best.grade), `${row.ticker} best is ${summary.best.grade}`);
      assert.equal(summary.best.toxic, false);
      assert.equal(summary.best.suspect, false);
      for (const quote of summary.quotes) {
        if (quote.available && allowed.includes(quote.grade)) {
          assert.ok(quote.sharesOut <= summary.best.sharesOut + 1e-12, `${quote.symbol} beats ${summary.best.symbol}`);
        }
      }
    }
  });
}

test("NVDAx is graded TOXIC in every recorded scan where it was live", () => {
  let seen = 0;
  for (const { data } of snapshots) {
    for (const row of data.rows.filter((item) => item.ticker === "NVDA")) {
      const nvdax = regrade(row).quotes.find((quote) => quote.symbol === "NVDAx" && quote.available);
      if (nvdax) {
        seen += 1;
        assert.equal(nvdax.grade, GRADES.TOXIC);
        assert.equal(nvdax.toxic, true);
      }
    }
  }
  assert.ok(seen >= 5, `NVDAx was live in only ${seen} scans`);
});

import fs from "node:fs";
import path from "node:path";
import { generateAllFixtures, type FixtureExpectation } from "./generate-fixtures.js";
import { createLocalOcrWorker, readStatementOnDevice } from "./reader.js";

interface SpikeResultRow {
  file: string;
  layout: string;
  mode: string;
  debitsFound: number;
  debitsExpected: string;
  computedTotal: number;
  totalCorrect: string;
  seconds: number;
}

async function main() {
  const spikeDataDir = path.resolve("spike-data");
  let targets: Array<{ file: string; expectation?: FixtureExpectation }> = [];

  if (fs.existsSync(spikeDataDir)) {
    const entries = fs
      .readdirSync(spikeDataDir)
      .filter((f) => /\.(pdf|png|jpe?g)$/i.test(f));
    if (entries.length > 0) {
      targets = entries.map((f) => ({ file: path.join(spikeDataDir, f) }));
    }
  }

  if (targets.length === 0) {
    const fixtures = generateAllFixtures();
    targets = fixtures.map((fx) => ({ file: fx.file, expectation: fx }));
  }

  const worker = await createLocalOcrWorker();
  const results: SpikeResultRow[] = [];

  try {
    for (const target of targets) {
      const start = performance.now();
      const { extraction, totals, mode } = await readStatementOnDevice(
        target.file,
        worker
      );
      const seconds = Number(((performance.now() - start) / 1000).toFixed(2));

      const debitRows = extraction.transactions.filter(
        (t) => t.direction === "debit"
      );

      let totalCorrect: string;
      if (target.expectation) {
        const matchesExpected =
          Math.abs(totals.computed_total_debit - target.expectation.expectedDebitTotal) < 0.01;
        totalCorrect = matchesExpected ? "YES" : `NO (got ${totals.computed_total_debit})`;
      } else {
        totalCorrect =
          totals.totals_match_status === "matches"
            ? "YES"
            : totals.totals_match_status === "mismatch"
              ? `NO (diff ${totals.difference})`
              : "UNVERIFIABLE";
      }

      results.push({
        file: path.basename(target.file),
        layout: target.expectation?.bankLayout ?? (extraction.bank_detected ?? "unknown"),
        mode,
        debitsFound: debitRows.length,
        debitsExpected: target.expectation
          ? String(target.expectation.expectedDebitRows)
          : "N/A",
        computedTotal: totals.computed_total_debit,
        totalCorrect,
        seconds,
      });
    }
  } finally {
    await worker.terminate();
  }

  // Print ONLY aggregate metrics (never statement contents)
  console.log(JSON.stringify(results, null, 2));

  const allPass = results.every(
    (r) =>
      r.totalCorrect === "YES" &&
      (r.debitsExpected === "N/A" || r.debitsFound === Number(r.debitsExpected)) &&
      r.seconds < 60
  );
  console.log(`VERDICT: ${allPass ? "GO" : "NO-GO"}`);
}

main().catch((err) => {
  console.error("Spike failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});

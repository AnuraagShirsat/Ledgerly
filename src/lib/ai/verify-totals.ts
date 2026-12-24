import {
  VerifyTotalsOutputSchema,
  type ExtractedTransaction,
  type VerifyTotalsOutput,
} from "../../types";

export interface VerifyTotalsInput {
  transactions: Pick<ExtractedTransaction, "amount" | "direction">[];
  declared_statement_total: number | null;
  opening_balance?: number | null;
  closing_balance?: number | null;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Plain-code total verification (CONTRACT §3.3).
 * Matches only when |difference| < 0.01; returns unverifiable if neither
 * declared_statement_total nor both opening/closing balances are present.
 */
export function verifyTotals(input: VerifyTotalsInput): VerifyTotalsOutput {
  let debitSum = 0;
  let creditSum = 0;

  for (const txn of input.transactions) {
    if (txn.direction === "debit") {
      debitSum += txn.amount;
    } else if (txn.direction === "credit") {
      creditSum += txn.amount;
    }
  }

  const computedTotalDebit = roundCurrency(debitSum);

  if (
    input.declared_statement_total !== null &&
    input.declared_statement_total !== undefined &&
    Number.isFinite(input.declared_statement_total)
  ) {
    const difference = roundCurrency(
      computedTotalDebit - input.declared_statement_total
    );
    const status = Math.abs(difference) < 0.01 ? "matches" : "mismatch";
    return VerifyTotalsOutputSchema.parse({
      computed_total_debit: computedTotalDebit,
      totals_match_status: status,
      difference,
    });
  }

  if (
    input.opening_balance !== null &&
    input.opening_balance !== undefined &&
    input.closing_balance !== null &&
    input.closing_balance !== undefined &&
    Number.isFinite(input.opening_balance) &&
    Number.isFinite(input.closing_balance)
  ) {
    const expectedNetDebit = roundCurrency(
      input.opening_balance - input.closing_balance
    );
    const computedNetDebit = roundCurrency(debitSum - creditSum);
    const difference = roundCurrency(computedNetDebit - expectedNetDebit);
    const status = Math.abs(difference) < 0.01 ? "matches" : "mismatch";
    return VerifyTotalsOutputSchema.parse({
      computed_total_debit: computedTotalDebit,
      totals_match_status: status,
      difference,
    });
  }

  return VerifyTotalsOutputSchema.parse({
    computed_total_debit: computedTotalDebit,
    totals_match_status: "unverifiable",
    difference: null,
  });
}

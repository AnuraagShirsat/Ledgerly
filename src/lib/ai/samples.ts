import { createHash } from "node:crypto";
import {
  ExtractTransactionsOutputSchema,
  type ExtractTransactionsOutput,
} from "../../types";

export interface SampleFixtureResult {
  is_sample_data: true;
  sample_label: string;
  extraction: ExtractTransactionsOutput;
  opening_balance?: number;
  closing_balance?: number;
}

export const BUNDLED_SAMPLE_STATEMENT_TEXT = [
  "HDFC BANK STATEMENT",
  "Opening Balance: 15000.00",
  "15/12/2026 UPI-SWIGGY-swiggy@ybl Ref 409812233445 349.00 Dr",
  "16/12/2026 UPI-SWIGGY-swiggy@ybl Ref 409812233999 1200.00 Dr",
  "17/12/2026 ATM CASH WDL 2000.00 Dr",
  "18/12/2026 UPI-CHAI POINT-chaipoint@okicici Ref 409812234111 89.00 Dr",
  "Total Debits: 3638.00",
  "Closing Balance: 11362.00",
].join("\n");

function sha256Hex(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

const BUNDLED_SAMPLES_BY_HASH = new Map<string, SampleFixtureResult>([
  [
    sha256Hex(BUNDLED_SAMPLE_STATEMENT_TEXT),
    {
      is_sample_data: true,
      sample_label: "Sample Data: HDFC Demo Statement",
      opening_balance: 15000,
      closing_balance: 11362,
      extraction: ExtractTransactionsOutputSchema.parse({
        bank_detected: "HDFC Bank",
        declared_statement_total: 3638,
        transactions: [
          {
            txn_date: "2026-12-15",
            description_raw: "UPI-SWIGGY-swiggy@ybl Ref 409812233445",
            amount: 349,
            direction: "debit",
            reference_number: "409812233445",
            payee_raw_name: "SWIGGY",
            is_uncertain: false,
            uncertain_reason: null,
          },
          {
            txn_date: "2026-12-16",
            description_raw: "UPI-SWIGGY-swiggy@ybl Ref 409812233999",
            amount: 1200,
            direction: "debit",
            reference_number: "409812233999",
            payee_raw_name: "SWIGGY",
            is_uncertain: false,
            uncertain_reason: null,
          },
          {
            txn_date: "2026-12-17",
            description_raw: "ATM CASH WDL",
            amount: 2000,
            direction: "debit",
            reference_number: null,
            payee_raw_name: "ATM CASH WDL",
            is_uncertain: false,
            uncertain_reason: null,
          },
          {
            txn_date: "2026-12-18",
            description_raw: "UPI-CHAI POINT-chaipoint@okicici Ref 409812234111",
            amount: 89,
            direction: "debit",
            reference_number: "409812234111",
            payee_raw_name: "CHAI POINT",
            is_uncertain: false,
            uncertain_reason: null,
          },
        ],
      }),
    },
  ],
]);

/**
 * Matches only bundled sample files by SHA-256 content hash, never by filename.
 */
export function matchBundledSampleByContent(
  contents: ReadonlyArray<Uint8Array | string>
): SampleFixtureResult | null {
  if (contents.length !== 1) return null;
  const digest = sha256Hex(contents[0]);
  return BUNDLED_SAMPLES_BY_HASH.get(digest) ?? null;
}

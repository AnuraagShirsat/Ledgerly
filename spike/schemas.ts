import { z } from "zod";

export const ExtractedTransactionSchema = z.object({
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description_raw: z.string().min(1),
  amount: z.number().positive(),
  direction: z.enum(["debit", "credit"]),
  reference_number: z.string().nullable(),
  payee_raw_name: z.string().min(1),
  is_uncertain: z.boolean(),
  uncertain_reason: z.string().nullable(),
});

export type ExtractedTransaction = z.infer<typeof ExtractedTransactionSchema>;

export const ExtractTransactionsOutputSchema = z.object({
  transactions: z.array(ExtractedTransactionSchema),
  declared_statement_total: z.number().nullable(),
  bank_detected: z.string().nullable(),
});

export type ExtractTransactionsOutput = z.infer<typeof ExtractTransactionsOutputSchema>;

export const VerifyTotalsOutputSchema = z.object({
  computed_total_debit: z.number(),
  totals_match_status: z.enum(["matches", "mismatch", "unverifiable"]),
  difference: z.number().nullable(),
});

export type VerifyTotalsOutput = z.infer<typeof VerifyTotalsOutputSchema>;

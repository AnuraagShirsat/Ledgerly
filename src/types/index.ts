import { z } from "zod";

export const StatementStatusSchema = z.enum([
  "uploading",
  "processing",
  "needs_password",
  "needs_review",
  "ready",
  "failed",
]);
export type StatementStatus = z.infer<typeof StatementStatusSchema>;

export const TotalsMatchStatusSchema = z.enum([
  "matches",
  "mismatch",
  "unverifiable",
]);
export type TotalsMatchStatus = z.infer<typeof TotalsMatchStatusSchema>;

export const SourceTypeSchema = z.enum(["pdf", "jpg", "png"]);
export type SourceType = z.infer<typeof SourceTypeSchema>;

export const DirectionSchema = z.enum(["debit", "credit"]);
export type Direction = z.infer<typeof DirectionSchema>;

export const UserSchema = z.object({
  id: z.string().uuid(),
  google_sub: z.string().min(1),
  email: z.string().email(),
  created_at: z.string(),
});
export type User = z.infer<typeof UserSchema>;

export const StatementSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  status: StatementStatusSchema,
  extracted_total_debit: z.number().nullable(),
  statement_declared_total: z.number().nullable(),
  totals_match_status: TotalsMatchStatusSchema,
  bank_label: z.string().nullable(),
  uploaded_at: z.string(),
});
export type Statement = z.infer<typeof StatementSchema>;

export const StatementFileSchema = z.object({
  id: z.string().uuid(),
  statement_id: z.string().uuid(),
  user_id: z.string().uuid(),
  page_order: z.number().int().min(1),
  source_type: SourceTypeSchema,
  password_required: z.boolean(),
  storage_path: z.string().min(1),
});
export type StatementFile = z.infer<typeof StatementFileSchema>;

export const TransactionSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  payee_id: z.string().uuid().nullable(),
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description_raw: z.string().min(1),
  amount: z.number().positive(),
  direction: DirectionSchema,
  reference_number: z.string().nullable(),
  is_cash_withdrawal: z.boolean(),
  is_own_account: z.boolean(),
  is_uncertain: z.boolean(),
  uncertain_reason: z.string().nullable(),
  is_corrected: z.boolean(),
  dedup_key: z.string().nullable(),
});
export type Transaction = z.infer<typeof TransactionSchema>;

export const StatementTransactionSchema = z.object({
  statement_id: z.string().uuid(),
  transaction_id: z.string().uuid(),
  user_id: z.string().uuid(),
  created_at: z.string(),
});
export type StatementTransaction = z.infer<typeof StatementTransactionSchema>;

export const PayeeSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  identifier: z.string().nullable(),
  raw_name: z.string().min(1),
  alias: z.string().nullable(),
  merged_into_id: z.string().uuid().nullable(),
  created_at: z.string(),
});
export type Payee = z.infer<typeof PayeeSchema>;

export const PayeeMergeSchema = z.object({
  id: z.string().uuid(),
  user_id: z.string().uuid(),
  primary_payee_id: z.string().uuid(),
  merged_payee_id: z.string().uuid(),
  merged_at: z.string(),
  unmerged_at: z.string().nullable(),
});
export type PayeeMerge = z.infer<typeof PayeeMergeSchema>;

// Contract §3 Extraction & Verification Schemas
export const ExtractedTransactionSchema = z.object({
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  description_raw: z.string().min(1),
  amount: z.number().positive(),
  direction: DirectionSchema,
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

export const IdentifyPayeeOutputSchema = z.object({
  identifier: z.string().nullable(),
  display_name: z.string().min(1),
  is_cash_withdrawal: z.boolean(),
});
export type IdentifyPayeeOutput = z.infer<typeof IdentifyPayeeOutputSchema>;

export const VerifyTotalsOutputSchema = z.object({
  computed_total_debit: z.number(),
  totals_match_status: TotalsMatchStatusSchema,
  difference: z.number().nullable(),
});
export type VerifyTotalsOutput = z.infer<typeof VerifyTotalsOutputSchema>;

// Contract §2 API Request Schemas
export const PasswordSubmitRequestSchema = z.object({
  password: z.string().min(1),
});

export const DeleteAllStatementsRequestSchema = z.object({
  confirm: z.literal(true),
});

export const PatchTransactionRequestSchema = z.object({
  amount: z.number().positive().optional(),
  payee_raw_name: z.string().min(1).optional(),
  direction: DirectionSchema.optional(),
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const CreateTransactionRequestSchema = z.object({
  statement_id: z.string().uuid(),
  amount: z.number().positive(),
  direction: DirectionSchema,
  txn_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  payee_raw_name: z.string().min(1),
});

export const OwnAccountRequestSchema = z.object({
  is_own_account: z.boolean(),
});

export const PatchAliasRequestSchema = z.object({
  alias: z.string().trim().min(1).nullable(),
});

export const MergePayeesRequestSchema = z.object({
  primary_payee_id: z.string().uuid(),
  merged_payee_id: z.string().uuid(),
});

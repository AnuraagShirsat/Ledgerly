import type {
  Direction,
  ExtractTransactionsOutput,
  IdentifyPayeeOutput,
  SourceType,
  StatementStatus,
  VerifyTotalsOutput,
} from "../../types";
import {
  PasswordRequiredError,
  RateLimitError,
  WrongPasswordError,
} from "./errors";
import {
  parseStatementText,
  readStatementPages,
  type StatementPageInput,
} from "./extract";
import { identifyPayee } from "./payee";
import { matchBundledSampleByContent } from "./samples";
import { verifyTotals } from "./verify-totals";

export interface StoredStatementFile {
  id: string;
  statement_id: string;
  user_id: string;
  page_order: number;
  source_type: SourceType;
  storage_path: string;
}

export interface PersistedPayeeRecord {
  id: string;
  user_id: string;
  identifier: string | null;
  raw_name: string;
  alias: string | null;
  merged_into_id: string | null;
}

export interface TransactionInsertRow {
  user_id: string;
  payee_id: string;
  txn_date: string;
  description_raw: string;
  amount: number;
  direction: Direction;
  reference_number: string | null;
  is_cash_withdrawal: boolean;
  is_own_account: boolean;
  is_uncertain: boolean;
  uncertain_reason: string | null;
  is_corrected: boolean;
}

export interface StatementUpdatePatch {
  status: StatementStatus;
  extracted_total_debit?: number | null;
  statement_declared_total?: number | null;
  totals_match_status?: VerifyTotalsOutput["totals_match_status"];
  bank_label?: string | null;
}

export interface PipelineLogger {
  info(event: { statementId: string; status: StatementStatus }): void;
  error(event: { statementId: string; errorCode: string }): void;
}

export interface PipelineDeps {
  getStatementFiles(statementId: string): Promise<StoredStatementFile[]>;
  downloadFile(storagePath: string): Promise<Uint8Array>;
  deleteFiles(storagePaths: string[]): Promise<void>;
  findPayeeByIdentifier(
    userId: string,
    identifier: string
  ): Promise<PersistedPayeeRecord | null>;
  createPayee(input: {
    user_id: string;
    identifier: string | null;
    raw_name: string;
  }): Promise<PersistedPayeeRecord>;
  saveTransactionsAndLink(
    statementId: string,
    userId: string,
    rows: TransactionInsertRow[]
  ): Promise<void>;
  updateStatement(
    statementId: string,
    patch: StatementUpdatePatch
  ): Promise<void>;
  checkRateLimit?(userId: string): Promise<boolean> | boolean;
  readPages?: (
    pages: ReadonlyArray<StatementPageInput>,
    password?: string
  ) => Promise<string[]>;
  logger?: PipelineLogger;
}

export interface ProcessStatementInput {
  statementId: string;
  userId: string;
  bankLabelHint?: string;
  password?: string;
}

export interface ProcessStatementResult {
  statementId: string;
  status: StatementStatus;
  extraction?: ExtractTransactionsOutput;
  payees?: IdentifyPayeeOutput[];
  totals?: VerifyTotalsOutput;
  is_sample_data: boolean;
  sample_label?: string;
  filesDeleted: boolean;
}

const defaultLogger: PipelineLogger = {
  info(event) {
    // Only logs non-sensitive metadata; never logs file contents or passwords.
    console.info(JSON.stringify(event));
  },
  error(event) {
    console.error(JSON.stringify(event));
  },
};

export async function processStatementPipeline(
  input: ProcessStatementInput,
  deps: PipelineDeps
): Promise<ProcessStatementResult> {
  const logger = deps.logger ?? defaultLogger;
  const readPages = deps.readPages ?? readStatementPages;
  let storagePaths: string[] = [];
  let keepFilesForPassword = false;
  let filesDeleted = false;

  try {
    const files = await deps.getStatementFiles(input.statementId);
    const orderedFiles = [...files].sort(
      (a, b) => a.page_order - b.page_order
    );
    storagePaths = orderedFiles.map((f) => f.storage_path);

    if (deps.checkRateLimit) {
      const allowed = await deps.checkRateLimit(input.userId);
      if (!allowed) {
        throw new RateLimitError();
      }
    }

    const downloadedPages: StatementPageInput[] = await Promise.all(
      orderedFiles.map(async (file) => ({
        page_order: file.page_order,
        source_type: file.source_type,
        bytes: await deps.downloadFile(file.storage_path),
      }))
    );

    const sampleMatch = matchBundledSampleByContent(
      downloadedPages.map((p) => p.bytes)
    );

    let extraction: ExtractTransactionsOutput;
    let openingBalance: number | null = null;
    let closingBalance: number | null = null;

    if (sampleMatch) {
      extraction = sampleMatch.extraction;
      openingBalance = sampleMatch.opening_balance ?? null;
      closingBalance = sampleMatch.closing_balance ?? null;
    } else {
      const pageTexts = await readPages(downloadedPages, input.password);
      const parsed = parseStatementText(pageTexts, input.bankLabelHint);
      extraction = parsed.output;
      openingBalance = parsed.metadata.opening_balance;
      closingBalance = parsed.metadata.closing_balance;
    }

    const identifiedPayees: IdentifyPayeeOutput[] = [];
    const payeeCacheByUpi = new Map<string, PersistedPayeeRecord>();
    const txRows: TransactionInsertRow[] = [];

    for (const txn of extraction.transactions) {
      const payeeInfo = identifyPayee(
        txn.description_raw,
        txn.direction,
        txn.payee_raw_name
      );
      identifiedPayees.push(payeeInfo);

      let payeeRecord: PersistedPayeeRecord | null = null;

      // Auto-merge ONLY on an identical UPI ID (identifier)
      if (payeeInfo.identifier) {
        payeeRecord = payeeCacheByUpi.get(payeeInfo.identifier) ?? null;
        if (!payeeRecord) {
          payeeRecord = await deps.findPayeeByIdentifier(
            input.userId,
            payeeInfo.identifier
          );
        }
        if (!payeeRecord) {
          payeeRecord = await deps.createPayee({
            user_id: input.userId,
            identifier: payeeInfo.identifier,
            raw_name: payeeInfo.display_name,
          });
        }
        payeeCacheByUpi.set(payeeInfo.identifier, payeeRecord);
      } else {
        payeeRecord = await deps.createPayee({
          user_id: input.userId,
          identifier: null,
          raw_name: payeeInfo.display_name,
        });
      }

      txRows.push({
        user_id: input.userId,
        payee_id: payeeRecord.id,
        txn_date: txn.txn_date,
        description_raw: txn.description_raw,
        amount: txn.amount,
        direction: txn.direction,
        reference_number: txn.reference_number,
        is_cash_withdrawal: payeeInfo.is_cash_withdrawal,
        is_own_account: false,
        is_uncertain: txn.is_uncertain,
        uncertain_reason: txn.uncertain_reason,
        is_corrected: false,
      });
    }

    const totals = verifyTotals({
      transactions: extraction.transactions,
      declared_statement_total: extraction.declared_statement_total,
      opening_balance: openingBalance,
      closing_balance: closingBalance,
    });

    await deps.saveTransactionsAndLink(input.statementId, input.userId, txRows);

    const hasUncertain = extraction.transactions.some((t) => t.is_uncertain);
    const finalStatus: StatementStatus = hasUncertain
      ? "needs_review"
      : "ready";

    await deps.updateStatement(input.statementId, {
      status: finalStatus,
      extracted_total_debit: totals.computed_total_debit,
      statement_declared_total: extraction.declared_statement_total,
      totals_match_status: totals.totals_match_status,
      bank_label: extraction.bank_detected ?? input.bankLabelHint ?? null,
    });

    logger.info({ statementId: input.statementId, status: finalStatus });

    return {
      statementId: input.statementId,
      status: finalStatus,
      extraction,
      payees: identifiedPayees,
      totals,
      is_sample_data: Boolean(sampleMatch),
      sample_label: sampleMatch?.sample_label,
      filesDeleted: storagePaths.length > 0,
    };
  } catch (err) {
    if (err instanceof PasswordRequiredError) {
      keepFilesForPassword = true;
      await deps.updateStatement(input.statementId, {
        status: "needs_password",
      });
      logger.info({ statementId: input.statementId, status: "needs_password" });
      return {
        statementId: input.statementId,
        status: "needs_password",
        is_sample_data: false,
        filesDeleted: false,
      };
    }

    if (err instanceof WrongPasswordError) {
      keepFilesForPassword = true;
      await deps.updateStatement(input.statementId, {
        status: "needs_password",
      });
      logger.error({
        statementId: input.statementId,
        errorCode: err.code,
      });
      throw err;
    }

    const baseCode =
      err instanceof Error && "code" in err
        ? String((err as { code: unknown }).code)
        : "processing_failed";
    const errorCode =
      baseCode === "processing_failed" && err instanceof Error
        ? `${baseCode}:${err.name}`
        : baseCode;
    await deps.updateStatement(input.statementId, { status: "failed" });
    logger.error({ statementId: input.statementId, errorCode });
    throw err;
  } finally {
    if (!keepFilesForPassword && storagePaths.length > 0) {
      await deps.deleteFiles(storagePaths);
      filesDeleted = true;
    }
    void filesDeleted;
  }
}

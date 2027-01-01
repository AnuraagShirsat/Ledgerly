import type { SupabaseClient } from "@supabase/supabase-js";
import {
  WrongPasswordError,
  processStatementPipeline,
  type PipelineDeps,
} from "../ai";
import type { SourceType } from "../../types";

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const STATEMENT_UPLOADS_BUCKET = "statement-uploads";

export interface UploadedStatementPage {
  page_order: number;
  source_type: SourceType;
  bytes: Uint8Array;
  contentType: string;
}

export function detectSourceType(
  fileName: string,
  mimeType: string
): SourceType | null {
  const mime = mimeType.toLowerCase();
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";

  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (mime === "image/jpeg" || mime === "image/jpg" || ext === "jpg" || ext === "jpeg") {
    return "jpg";
  }
  if (mime === "image/png" || ext === "png") return "png";
  return null;
}

export function createSupabasePipelineDeps(
  adminSupabase: SupabaseClient
): PipelineDeps {
  return {
    async getStatementFiles(statementId) {
      const { data, error } = await adminSupabase
        .from("statement_files")
        .select("*")
        .eq("statement_id", statementId)
        .order("page_order", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    async downloadFile(storagePath) {
      const { data, error } = await adminSupabase.storage
        .from(STATEMENT_UPLOADS_BUCKET)
        .download(storagePath);
      if (error || !data) throw error ?? new Error("Download failed");
      return new Uint8Array(await data.arrayBuffer());
    },
    async deleteFiles(storagePaths) {
      if (storagePaths.length === 0) return;
      await adminSupabase.storage
        .from(STATEMENT_UPLOADS_BUCKET)
        .remove(storagePaths);
    },
    async findPayeeByIdentifier(userId, identifier) {
      const { data, error } = await adminSupabase
        .from("payees")
        .select("*")
        .eq("user_id", userId)
        .eq("identifier", identifier)
        .is("merged_into_id", null)
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    async createPayee(input) {
      const { data, error } = await adminSupabase
        .from("payees")
        .insert({
          user_id: input.user_id,
          identifier: input.identifier,
          raw_name: input.raw_name,
        })
        .select("*")
        .single();
      if (error) throw error;
      return data;
    },
    async saveTransactionsAndLink(statementId, userId, rows) {
      for (const row of rows) {
        let transactionId: string | null = null;
        if (row.reference_number) {
          const { data: existing } = await adminSupabase
            .from("transactions")
            .select("id")
            .eq("user_id", userId)
            .eq("reference_number", row.reference_number)
            .maybeSingle();
          if (existing?.id) {
            transactionId = existing.id as string;
          }
        }

        if (!transactionId) {
          const { data: inserted, error: insertErr } = await adminSupabase
            .from("transactions")
            .insert(row)
            .select("id")
            .single();
          if (insertErr) throw insertErr;
          transactionId = inserted.id as string;
        }

        const { error: linkErr } = await adminSupabase
          .from("statement_transactions")
          .upsert(
            {
              statement_id: statementId,
              transaction_id: transactionId,
              user_id: userId,
            },
            { onConflict: "statement_id,transaction_id" }
          );
        if (linkErr) throw linkErr;
      }
    },
    async updateStatement(statementId, patch) {
      const { error } = await adminSupabase
        .from("statements")
        .update(patch)
        .eq("id", statementId);
      if (error) throw error;
    },
  };
}

export async function listStatements(
  supabase: SupabaseClient,
  userId: string
) {
  const { data, error } = await supabase
    .from("statements")
    .select("id, status, uploaded_at, totals_match_status")
    .eq("user_id", userId)
    .order("uploaded_at", { ascending: false });

  if (error) throw error;
  return data ?? [];
}

export async function getStatementWithFlaggedRows(
  supabase: SupabaseClient,
  userId: string,
  statementId: string
) {
  const { data: statement, error: stmtErr } = await supabase
    .from("statements")
    .select("*")
    .eq("id", statementId)
    .eq("user_id", userId)
    .maybeSingle();

  if (stmtErr) throw stmtErr;
  if (!statement) return null;

  const { data: links, error: linkErr } = await supabase
    .from("statement_transactions")
    .select("transaction_id")
    .eq("statement_id", statementId)
    .eq("user_id", userId);
  if (linkErr) throw linkErr;

  const txnIds = (links ?? []).map((l) => l.transaction_id as string);
  if (txnIds.length === 0) {
    return { statement, flagged_rows: [] };
  }

  const { data: flaggedRows, error: txnErr } = await supabase
    .from("transactions")
    .select("*")
    .in("id", txnIds)
    .eq("user_id", userId)
    .eq("is_uncertain", true)
    .order("txn_date", { ascending: true });
  if (txnErr) throw txnErr;

  return { statement, flagged_rows: flaggedRows ?? [] };
}

export async function createStatementWithFiles(
  supabase: SupabaseClient,
  adminSupabase: SupabaseClient,
  userId: string,
  pages: UploadedStatementPage[],
  scheduleTask: (task: () => Promise<unknown>) => void = (task) => {
    void task();
  }
): Promise<{ statement_id: string; status: "processing" }> {
  const { data: statement, error: stmtErr } = await supabase
    .from("statements")
    .insert({
      user_id: userId,
      status: "processing",
      totals_match_status: "unverifiable",
    })
    .select("id")
    .single();

  if (stmtErr) throw stmtErr;
  const statementId = statement.id as string;

  const fileRows = [];
  for (const page of pages) {
    const storagePath = `tmp/${statementId}/p${page.page_order}.${page.source_type}`;
    const { error: uploadErr } = await adminSupabase.storage
      .from(STATEMENT_UPLOADS_BUCKET)
      .upload(storagePath, page.bytes, {
        contentType: page.contentType,
        upsert: true,
      });
    if (uploadErr) throw uploadErr;

    fileRows.push({
      statement_id: statementId,
      user_id: userId,
      page_order: page.page_order,
      source_type: page.source_type,
      password_required: false,
      storage_path: storagePath,
    });
  }

  const { error: filesErr } = await supabase
    .from("statement_files")
    .insert(fileRows);
  if (filesErr) throw filesErr;

  // Run on-device pipeline in background (via Next.js `after()` in API route so Vercel keeps lambda alive)
  scheduleTask(() =>
    processStatementPipeline(
      { statementId, userId },
      createSupabasePipelineDeps(adminSupabase)
    ).catch(() => {
      // Pipeline updates statement status and logs sanitized error metadata internally.
    })
  );

  return { statement_id: statementId, status: "processing" };
}

export async function submitStatementPassword(
  supabase: SupabaseClient,
  adminSupabase: SupabaseClient,
  userId: string,
  statementId: string,
  password: string
): Promise<
  | { status: "ok" }
  | { status: "not_found" }
  | { status: "wrong_password" }
  | { status: "failed" }
> {
  const { data: statement, error: findErr } = await supabase
    .from("statements")
    .select("id")
    .eq("id", statementId)
    .eq("user_id", userId)
    .maybeSingle();

  if (findErr) throw findErr;
  if (!statement) return { status: "not_found" };

  try {
    await processStatementPipeline(
      { statementId, userId, password },
      createSupabasePipelineDeps(adminSupabase)
    );
    return { status: "ok" };
  } catch (err) {
    if (err instanceof WrongPasswordError) {
      return { status: "wrong_password" };
    }
    // Pipeline already marked the statement as "failed" and deleted uploaded files.
    return { status: "failed" };
  }
}

/**
 * Hard-deletes a single statement for the authenticated user.
 * Cascading deletes remove statement_files and statement_transactions;
 * the DB trigger cleans up transactions no longer referenced by any statement.
 */
export async function deleteStatementById(
  supabase: SupabaseClient,
  userId: string,
  statementId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("statements")
    .delete()
    .eq("id", statementId)
    .eq("user_id", userId)
    .select("id");

  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

/**
 * Hard-deletes all statements, transactions, payees, and merges for a user (F22).
 */
export async function deleteAllUserData(
  supabase: SupabaseClient,
  userId: string
): Promise<number> {
  const { data: deletedStatements, error: stmtErr } = await supabase
    .from("statements")
    .delete()
    .eq("user_id", userId)
    .select("id");
  if (stmtErr) throw stmtErr;

  const { error: mergeErr } = await supabase
    .from("payee_merges")
    .delete()
    .eq("user_id", userId);
  if (mergeErr) throw mergeErr;

  const { error: payeeErr } = await supabase
    .from("payees")
    .delete()
    .eq("user_id", userId);
  if (payeeErr) throw payeeErr;

  return deletedStatements?.length ?? 0;
}

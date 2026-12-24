import type { SupabaseClient } from "@supabase/supabase-js";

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

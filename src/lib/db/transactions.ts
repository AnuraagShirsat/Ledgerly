import type { SupabaseClient } from "@supabase/supabase-js";
import type { Direction } from "../../types";

export interface CreateManualTransactionInput {
  statement_id: string;
  amount: number;
  direction: Direction;
  txn_date: string;
  payee_raw_name: string;
}

export interface PatchTransactionInput {
  amount?: number;
  payee_raw_name?: string;
  direction?: Direction;
  txn_date?: string;
}

export async function createManualTransaction(
  supabase: SupabaseClient,
  userId: string,
  input: CreateManualTransactionInput
) {
  const { data: statement, error: stmtErr } = await supabase
    .from("statements")
    .select("id")
    .eq("id", input.statement_id)
    .eq("user_id", userId)
    .maybeSingle();

  if (stmtErr) throw stmtErr;
  if (!statement) return null;

  const { data: payee, error: payeeErr } = await supabase
    .from("payees")
    .insert({
      user_id: userId,
      identifier: null,
      raw_name: input.payee_raw_name,
    })
    .select("*")
    .single();
  if (payeeErr) throw payeeErr;

  const { data: transaction, error: txnErr } = await supabase
    .from("transactions")
    .insert({
      user_id: userId,
      payee_id: payee.id,
      txn_date: input.txn_date,
      description_raw: input.payee_raw_name,
      amount: input.amount,
      direction: input.direction,
      reference_number: null,
      is_cash_withdrawal: false,
      is_own_account: false,
      is_uncertain: false,
      uncertain_reason: null,
      is_corrected: true,
    })
    .select("*")
    .single();
  if (txnErr) throw txnErr;

  const { error: linkErr } = await supabase
    .from("statement_transactions")
    .insert({
      statement_id: input.statement_id,
      transaction_id: transaction.id,
      user_id: userId,
    });
  if (linkErr) throw linkErr;

  return transaction;
}

export async function patchTransaction(
  supabase: SupabaseClient,
  userId: string,
  transactionId: string,
  patch: PatchTransactionInput
) {
  const { data: existing, error: findErr } = await supabase
    .from("transactions")
    .select("*")
    .eq("id", transactionId)
    .eq("user_id", userId)
    .maybeSingle();

  if (findErr) throw findErr;
  if (!existing) return null;

  if (patch.payee_raw_name && existing.payee_id) {
    const { error: payeeErr } = await supabase
      .from("payees")
      .update({ raw_name: patch.payee_raw_name })
      .eq("id", existing.payee_id)
      .eq("user_id", userId);
    if (payeeErr) throw payeeErr;
  }

  const updatePayload: Record<string, unknown> = {
    is_corrected: true,
    is_uncertain: false,
    uncertain_reason: null,
  };
  if (patch.amount !== undefined) updatePayload.amount = patch.amount;
  if (patch.direction !== undefined) updatePayload.direction = patch.direction;
  if (patch.txn_date !== undefined) updatePayload.txn_date = patch.txn_date;
  if (patch.payee_raw_name !== undefined) {
    updatePayload.description_raw = patch.payee_raw_name;
  }

  const { data: updated, error: updateErr } = await supabase
    .from("transactions")
    .update(updatePayload)
    .eq("id", transactionId)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (updateErr) throw updateErr;

  // Recompute statement_total for the first linked statement
  const { data: link, error: linkErr } = await supabase
    .from("statement_transactions")
    .select("statement_id")
    .eq("transaction_id", transactionId)
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  if (linkErr) throw linkErr;

  let statementTotal = 0;
  if (link?.statement_id) {
    const { data: links, error: allLinksErr } = await supabase
      .from("statement_transactions")
      .select("transaction_id")
      .eq("statement_id", link.statement_id)
      .eq("user_id", userId);
    if (allLinksErr) throw allLinksErr;

    const txnIds = (links ?? []).map((l) => l.transaction_id as string);
    if (txnIds.length > 0) {
      const { data: txns, error: txnsErr } = await supabase
        .from("transactions")
        .select("amount, direction")
        .in("id", txnIds)
        .eq("user_id", userId);
      if (txnsErr) throw txnsErr;

      for (const row of txns ?? []) {
        if (row.direction === "debit") {
          statementTotal += Number(row.amount);
        }
      }
      statementTotal = Math.round(statementTotal * 100) / 100;
    }

    await supabase
      .from("statements")
      .update({ extracted_total_debit: statementTotal })
      .eq("id", link.statement_id)
      .eq("user_id", userId);
  }

  return {
    transaction: updated,
    totals: { statement_total: statementTotal },
  };
}

export async function deleteTransactionById(
  supabase: SupabaseClient,
  userId: string,
  transactionId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", transactionId)
    .eq("user_id", userId)
    .select("id");
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

export async function setTransactionOwnAccount(
  supabase: SupabaseClient,
  userId: string,
  transactionId: string,
  isOwnAccount: boolean
) {
  const { data, error } = await supabase
    .from("transactions")
    .update({ is_own_account: isOwnAccount })
    .eq("id", transactionId)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();

  if (error) throw error;
  return data;
}

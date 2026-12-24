import type { SupabaseClient } from "@supabase/supabase-js";

export interface RankedPayeeItem {
  id: string;
  display_name: string;
  total: number;
  count: number;
}

export async function listRankedPayees(
  supabase: SupabaseClient,
  userId: string,
  statementId?: string
): Promise<{ payees: RankedPayeeItem[]; cash_total: number }> {
  let allowedTxnIds: Set<string> | null = null;
  if (statementId) {
    const { data: links, error: linkErr } = await supabase
      .from("statement_transactions")
      .select("transaction_id")
      .eq("statement_id", statementId)
      .eq("user_id", userId);
    if (linkErr) throw linkErr;
    allowedTxnIds = new Set((links ?? []).map((l) => l.transaction_id as string));
  }

  const [{ data: payees, error: payeeErr }, { data: txns, error: txnErr }] =
    await Promise.all([
      supabase.from("payees").select("*").eq("user_id", userId),
      supabase
        .from("transactions")
        .select("*")
        .eq("user_id", userId)
        .eq("direction", "debit"),
    ]);

  if (payeeErr) throw payeeErr;
  if (txnErr) throw txnErr;

  const payeeById = new Map<
    string,
    {
      id: string;
      raw_name: string;
      alias: string | null;
      merged_into_id: string | null;
    }
  >();
  for (const p of payees ?? []) {
    payeeById.set(p.id as string, {
      id: p.id as string,
      raw_name: p.raw_name as string,
      alias: (p.alias as string | null) ?? null,
      merged_into_id: (p.merged_into_id as string | null) ?? null,
    });
  }

  const resolveRootPayeeId = (payeeId: string): string => {
    let current = payeeId;
    const seen = new Set<string>();
    while (true) {
      if (seen.has(current)) return current;
      seen.add(current);
      const record = payeeById.get(current);
      if (!record?.merged_into_id) return current;
      current = record.merged_into_id;
    }
  };

  const totalsByPayee = new Map<string, { total: number; count: number }>();
  let cashTotal = 0;

  for (const txn of txns ?? []) {
    if (allowedTxnIds && !allowedTxnIds.has(txn.id as string)) {
      continue;
    }
    if (txn.is_own_account) {
      continue;
    }
    const amount = Number(txn.amount);
    if (txn.is_cash_withdrawal) {
      cashTotal += amount;
      continue;
    }
    if (!txn.payee_id) {
      continue;
    }
    const rootId = resolveRootPayeeId(txn.payee_id as string);
    const existing = totalsByPayee.get(rootId) ?? { total: 0, count: 0 };
    existing.total += amount;
    existing.count += 1;
    totalsByPayee.set(rootId, existing);
  }

  const ranked: RankedPayeeItem[] = [];
  for (const [id, agg] of totalsByPayee.entries()) {
    const payee = payeeById.get(id);
    if (!payee) continue;
    ranked.push({
      id,
      display_name: payee.alias ?? payee.raw_name,
      total: Math.round(agg.total * 100) / 100,
      count: agg.count,
    });
  }

  ranked.sort((a, b) => b.total - a.total);

  return {
    payees: ranked,
    cash_total: Math.round(cashTotal * 100) / 100,
  };
}

export async function getPayeeDetail(
  supabase: SupabaseClient,
  userId: string,
  payeeId: string
) {
  const { data: payee, error: payeeErr } = await supabase
    .from("payees")
    .select("*")
    .eq("id", payeeId)
    .eq("user_id", userId)
    .maybeSingle();

  if (payeeErr) throw payeeErr;
  if (!payee) return null;

  const { data: mergedChildren, error: childErr } = await supabase
    .from("payees")
    .select("id")
    .eq("user_id", userId)
    .eq("merged_into_id", payeeId);
  if (childErr) throw childErr;

  const payeeIds = [
    payeeId,
    ...(mergedChildren ?? []).map((c) => c.id as string),
  ];

  const { data: transactions, error: txnErr } = await supabase
    .from("transactions")
    .select("*")
    .eq("user_id", userId)
    .in("payee_id", payeeIds)
    .order("txn_date", { ascending: false });
  if (txnErr) throw txnErr;

  return {
    payee,
    transactions: transactions ?? [],
  };
}

export async function updatePayeeAlias(
  supabase: SupabaseClient,
  userId: string,
  payeeId: string,
  alias: string | null
) {
  const { data, error } = await supabase
    .from("payees")
    .update({ alias })
    .eq("id", payeeId)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function mergePayees(
  supabase: SupabaseClient,
  userId: string,
  primaryPayeeId: string,
  mergedPayeeId: string
): Promise<
  | { status: "ok"; primary_payee: Record<string, unknown> }
  | { status: "cannot_merge_self" }
  | { status: "not_found" }
> {
  if (primaryPayeeId === mergedPayeeId) {
    return { status: "cannot_merge_self" };
  }

  const [{ data: primary, error: pErr }, { data: merged, error: mErr }] =
    await Promise.all([
      supabase
        .from("payees")
        .select("*")
        .eq("id", primaryPayeeId)
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("payees")
        .select("*")
        .eq("id", mergedPayeeId)
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

  if (pErr) throw pErr;
  if (mErr) throw mErr;
  if (!primary || !merged) {
    return { status: "not_found" };
  }

  const { error: updateErr } = await supabase
    .from("payees")
    .update({ merged_into_id: primaryPayeeId })
    .eq("id", mergedPayeeId)
    .eq("user_id", userId);
  if (updateErr) throw updateErr;

  const { error: auditErr } = await supabase.from("payee_merges").insert({
    user_id: userId,
    primary_payee_id: primaryPayeeId,
    merged_payee_id: mergedPayeeId,
  });
  if (auditErr) throw auditErr;

  return { status: "ok", primary_payee: primary };
}

export async function unmergePayee(
  supabase: SupabaseClient,
  userId: string,
  payeeId: string
): Promise<
  | { status: "ok"; payee: Record<string, unknown> }
  | { status: "not_merged" }
  | { status: "not_found" }
> {
  const { data: payee, error: findErr } = await supabase
    .from("payees")
    .select("*")
    .eq("id", payeeId)
    .eq("user_id", userId)
    .maybeSingle();

  if (findErr) throw findErr;
  if (!payee) return { status: "not_found" };
  if (!payee.merged_into_id) return { status: "not_merged" };

  const { data: updated, error: updateErr } = await supabase
    .from("payees")
    .update({ merged_into_id: null })
    .eq("id", payeeId)
    .eq("user_id", userId)
    .select("*")
    .single();
  if (updateErr) throw updateErr;

  await supabase
    .from("payee_merges")
    .update({ unmerged_at: new Date().toISOString() })
    .eq("merged_payee_id", payeeId)
    .eq("user_id", userId)
    .is("unmerged_at", null);

  return { status: "ok", payee: updated };
}

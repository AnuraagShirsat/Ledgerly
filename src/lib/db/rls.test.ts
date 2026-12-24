import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { StatementSchema, TransactionSchema } from "../../types";

describe("Schema, migration & RLS isolation", () => {
  it("migration defines auth.users trigger setting users.id = new.id, join table, hard delete, and RLS on all tables", () => {
    const sql = fs.readFileSync(
      path.resolve("supabase", "migrations", "001_initial_schema.sql"),
      "utf8"
    );

    expect(sql).toContain("insert into public.users (id, google_sub, email)");
    expect(sql).toContain("new.id");
    expect(sql).toContain("create table if not exists public.statement_transactions");
    expect(sql).not.toMatch(/deleted_at\s+timestamptz/i);

    for (const table of [
      "users",
      "statements",
      "statement_files",
      "payees",
      "transactions",
      "statement_transactions",
      "payee_merges",
    ]) {
      expect(sql).toContain(`alter table public.${table} enable row level security`);
    }
  });

  it("validates shared Zod schemas for statements and transactions", () => {
    const validStatement = StatementSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      user_id: "22222222-2222-4222-8222-222222222222",
      status: "ready",
      extracted_total_debit: 349.0,
      statement_declared_total: 349.0,
      totals_match_status: "matches",
      bank_label: "HDFC Bank",
      uploaded_at: "2026-12-25T00:00:00Z",
    });
    expect(validStatement.status).toBe("ready");

    const validTxn = TransactionSchema.parse({
      id: "33333333-3333-4333-8333-333333333333",
      user_id: "22222222-2222-4222-8222-222222222222",
      payee_id: null,
      txn_date: "2026-12-15",
      description_raw: "UPI-SWIGGY-swiggy@ybl",
      amount: 349.0,
      direction: "debit",
      reference_number: "409812233445",
      is_cash_withdrawal: false,
      is_own_account: false,
      is_uncertain: false,
      uncertain_reason: null,
      is_corrected: false,
      dedup_key: null,
    });
    expect(validTxn.amount).toBe(349.0);
  });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const itLive = url && anonKey && serviceKey ? it : it.skip;

  itLive("proves user A cannot read user B's rows via Supabase RLS", async () => {
    const admin = createClient(url!, serviceKey!, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const password = "TestPassword!123";
    const emailA = `rls-a-${Date.now()}@ledgerly.test`;
    const emailB = `rls-b-${Date.now()}@ledgerly.test`;

    const { data: userAData, error: errA } = await admin.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true,
    });
    if (errA || !userAData.user) throw errA ?? new Error("Failed to create user A");

    const { data: userBData, error: errB } = await admin.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true,
    });
    if (errB || !userBData.user) throw errB ?? new Error("Failed to create user B");

    const userAId = userAData.user.id;
    const userBId = userBData.user.id;

    try {
      // Seed a statement + transaction for user B
      const { data: stmtB, error: stmtErr } = await admin
        .from("statements")
        .insert({
          user_id: userBId,
          status: "ready",
          totals_match_status: "matches",
        })
        .select("id")
        .single();
      if (stmtErr) throw stmtErr;

      const { data: txnB, error: txnErr } = await admin
        .from("transactions")
        .insert({
          user_id: userBId,
          txn_date: "2026-12-15",
          description_raw: "UPI-SECRET-PAYEE",
          amount: 500,
          direction: "debit",
          reference_number: `REF-${Date.now()}`,
        })
        .select("id")
        .single();
      if (txnErr) throw txnErr;

      // Sign in as User A using anon client (subject to RLS)
      const clientA = createClient(url!, anonKey!, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { error: signInErr } = await clientA.auth.signInWithPassword({
        email: emailA,
        password,
      });
      if (signInErr) throw signInErr;

      const { data: stmtsSeenByA, error: readStmtErr } = await clientA
        .from("statements")
        .select("id")
        .eq("id", stmtB.id);
      expect(readStmtErr).toBeNull();
      expect(stmtsSeenByA).toEqual([]);

      const { data: txnsSeenByA, error: readTxnErr } = await clientA
        .from("transactions")
        .select("id")
        .eq("id", txnB.id);
      expect(readTxnErr).toBeNull();
      expect(txnsSeenByA).toEqual([]);
    } finally {
      await admin.auth.admin.deleteUser(userAId);
      await admin.auth.admin.deleteUser(userBId);
    }
  });
});

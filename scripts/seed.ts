import { createClient } from "@supabase/supabase-js";

const DEMO_EMAIL = "demo@ledgerly.test";

export async function runSeed() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run seed in production.");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }

  const supabase = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Ensure demo auth user exists (trigger creates public.users with matching id)
  const { data: listData, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) throw listErr;

  let demoUser = listData.users.find((u) => u.email === DEMO_EMAIL);
  if (!demoUser) {
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email: DEMO_EMAIL,
      email_confirm: true,
      user_metadata: { sub: "demo-google-sub-001" },
    });
    if (createErr || !created.user) throw createErr ?? new Error("Failed to create demo user");
    demoUser = created.user;
  }

  const userId = demoUser.id;

  // Record 7: Swiggy payee with alias "Food delivery"
  const { data: swiggyPayee, error: payeeErr } = await supabase
    .from("payees")
    .insert({
      user_id: userId,
      identifier: "swiggy@ybl",
      raw_name: "SWIGGY LIMITED",
      alias: "Food delivery",
    })
    .select("id")
    .single();
  if (payeeErr) throw payeeErr;

  // Record 8: Statement containing rows 1-6, totals_match_status: "matches"
  const { data: statement, error: stmtErr } = await supabase
    .from("statements")
    .insert({
      user_id: userId,
      status: "ready",
      extracted_total_debit: 4088.0,
      statement_declared_total: 4088.0,
      totals_match_status: "matches",
      bank_label: "HDFC Bank (Demo)",
    })
    .select("id")
    .single();
  if (stmtErr) throw stmtErr;

  // Records 1-6: Transactions (including 2 edge cases)
  const txnRows = [
    {
      user_id: userId,
      payee_id: swiggyPayee.id,
      txn_date: "2026-12-15",
      description_raw: "UPI-SWIGGY-swiggy@ybl",
      amount: 349.0,
      direction: "debit",
      reference_number: "409812233445",
      is_cash_withdrawal: false,
      is_own_account: false,
      is_uncertain: false,
      uncertain_reason: null,
    },
    {
      user_id: userId,
      payee_id: swiggyPayee.id,
      txn_date: "2026-12-16",
      description_raw: "UPI-SWIGGY-swiggy@ybl",
      amount: 1200.0,
      direction: "debit",
      reference_number: "409812233999",
      is_cash_withdrawal: false,
      is_own_account: false,
      is_uncertain: false,
      uncertain_reason: null,
    },
    {
      user_id: userId,
      payee_id: null,
      txn_date: "2026-12-17",
      description_raw: "ATM CASH WDL CAMPUS",
      amount: 2000.0,
      direction: "debit",
      reference_number: "ATM000441",
      is_cash_withdrawal: true,
      is_own_account: false,
      is_uncertain: false,
      uncertain_reason: null,
    },
    {
      user_id: userId,
      payee_id: null,
      txn_date: "2026-12-18",
      description_raw: "IMPS OWN ACCOUNT TRANSFER",
      amount: 5000.0,
      direction: "debit",
      reference_number: "IMPS887766",
      is_cash_withdrawal: false,
      is_own_account: true,
      is_uncertain: false,
      uncertain_reason: null,
    },
    {
      // Edge case #5: no reference number
      user_id: userId,
      payee_id: null,
      txn_date: "2026-12-19",
      description_raw: "UPI-CHAI STALL",
      amount: 89.0,
      direction: "debit",
      reference_number: null,
      is_cash_withdrawal: false,
      is_own_account: false,
      is_uncertain: false,
      uncertain_reason: null,
    },
    {
      // Edge case #6: garbled/partial scan, pre-flagged uncertain
      user_id: userId,
      payee_id: null,
      txn_date: "2026-12-20",
      description_raw: "UPI-G#RBLED-SCAN",
      amount: 450.0,
      direction: "debit",
      reference_number: "409812234111",
      is_cash_withdrawal: false,
      is_own_account: false,
      is_uncertain: true,
      uncertain_reason: "amount or description partially illegible in scan",
    },
  ];

  const { data: insertedTxns, error: txnErr } = await supabase
    .from("transactions")
    .insert(txnRows)
    .select("id");
  if (txnErr) throw txnErr;

  const links = insertedTxns.map((t) => ({
    statement_id: statement.id,
    transaction_id: t.id,
    user_id: userId,
  }));

  const { error: linkErr } = await supabase
    .from("statement_transactions")
    .insert(links);
  if (linkErr) throw linkErr;

  console.log(`Seeded 8 CONTRACT §8 records for ${DEMO_EMAIL}`);
}

const isDirectRun =
  typeof process !== "undefined" &&
  process.argv[1]?.endsWith("seed.ts");

if (isDirectRun) {
  runSeed().catch((err) => {
    console.error("Seed failed:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}

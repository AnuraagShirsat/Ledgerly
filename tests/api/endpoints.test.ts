import { beforeEach, describe, expect, it, vi } from "vitest";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const STMT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const STMT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TXN_A = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const TXN_B = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PAYEE_A1 = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
const PAYEE_A2 = "ffffffff-ffff-4fff-8fff-ffffffffffff";
const PAYEE_B = "99999999-9999-4999-8999-999999999999";

let currentUserId: string | null = USER_A;

const state = {
  statements: [] as Array<Record<string, unknown>>,
  statement_files: [] as Array<Record<string, unknown>>,
  transactions: [] as Array<Record<string, unknown>>,
  statement_transactions: [] as Array<Record<string, unknown>>,
  payees: [] as Array<Record<string, unknown>>,
  payee_merges: [] as Array<Record<string, unknown>>,
};

function resetState() {
  currentUserId = USER_A;
  state.statements = [
    {
      id: STMT_A,
      user_id: USER_A,
      status: "needs_review",
      extracted_total_debit: 349,
      statement_declared_total: 349,
      totals_match_status: "matches",
      bank_label: "HDFC Bank",
      uploaded_at: "2026-12-20T09:01:00Z",
    },
    {
      id: STMT_B,
      user_id: USER_B,
      status: "ready",
      extracted_total_debit: 500,
      statement_declared_total: 500,
      totals_match_status: "matches",
      bank_label: "ICICI Bank",
      uploaded_at: "2026-12-20T09:02:00Z",
    },
  ];
  state.statement_files = [];
  state.payees = [
    {
      id: PAYEE_A1,
      user_id: USER_A,
      identifier: "swiggy@ybl",
      raw_name: "SWIGGY",
      alias: null,
      merged_into_id: null,
      created_at: "2026-12-20T09:00:00Z",
    },
    {
      id: PAYEE_A2,
      user_id: USER_A,
      identifier: null,
      raw_name: "SWIGGY INSTAMART",
      alias: null,
      merged_into_id: null,
      created_at: "2026-12-20T09:00:00Z",
    },
    {
      id: PAYEE_B,
      user_id: USER_B,
      identifier: "zomato@ybl",
      raw_name: "ZOMATO",
      alias: null,
      merged_into_id: null,
      created_at: "2026-12-20T09:00:00Z",
    },
  ];
  state.transactions = [
    {
      id: TXN_A,
      user_id: USER_A,
      payee_id: PAYEE_A1,
      txn_date: "2026-12-15",
      description_raw: "UPI-SWIGGY-swiggy@ybl",
      amount: 349,
      direction: "debit",
      reference_number: "409812233445",
      is_cash_withdrawal: false,
      is_own_account: false,
      is_uncertain: true,
      uncertain_reason: "check amount",
      is_corrected: false,
    },
    {
      id: TXN_B,
      user_id: USER_B,
      payee_id: PAYEE_B,
      txn_date: "2026-12-15",
      description_raw: "UPI-ZOMATO-zomato@ybl",
      amount: 500,
      direction: "debit",
      reference_number: "409812233999",
      is_cash_withdrawal: false,
      is_own_account: false,
      is_uncertain: false,
      uncertain_reason: null,
      is_corrected: false,
    },
  ];
  state.statement_transactions = [
    { statement_id: STMT_A, transaction_id: TXN_A, user_id: USER_A },
    { statement_id: STMT_B, transaction_id: TXN_B, user_id: USER_B },
  ];
  state.payee_merges = [];
}

function createQueryBuilder(table: keyof typeof state) {
  let op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  let payload: Record<string, unknown> | Array<Record<string, unknown>> | null =
    null;
  const filters: Array<(row: Record<string, unknown>) => boolean> = [];

  const applyFilters = () => state[table].filter((r) => filters.every((f) => f(r)));

  const execute = () => {
    if (op === "select") {
      return { data: applyFilters(), error: null };
    }
    if (op === "insert") {
      const items = Array.isArray(payload) ? payload : [payload!];
      const inserted = items.map((item, idx) => ({
        id:
          (item.id as string | undefined) ??
          `10000000-0000-4000-8000-${String(state[table].length + idx + 1).padStart(12, "0")}`,
        ...item,
      }));
      state[table].push(...inserted);
      return { data: inserted, error: null };
    }
    if (op === "upsert") {
      const items = Array.isArray(payload) ? payload : [payload!];
      state[table].push(...items);
      return { data: items, error: null };
    }
    if (op === "update") {
      const matched = applyFilters();
      for (const row of matched) {
        Object.assign(row, payload);
      }
      return { data: matched, error: null };
    }
    if (op === "delete") {
      const matched = applyFilters();
      const matchedSet = new Set(matched);
      state[table] = state[table].filter((r) => !matchedSet.has(r));
      return { data: matched, error: null };
    }
    return { data: [], error: null };
  };

  const builder = {
    select() {
      return builder;
    },
    insert(data: Record<string, unknown> | Array<Record<string, unknown>>) {
      op = "insert";
      payload = data;
      return builder;
    },
    upsert(data: Record<string, unknown> | Array<Record<string, unknown>>) {
      op = "upsert";
      payload = data;
      return builder;
    },
    update(data: Record<string, unknown>) {
      op = "update";
      payload = data;
      return builder;
    },
    delete() {
      op = "delete";
      return builder;
    },
    eq(col: string, val: unknown) {
      filters.push((row) => row[col] === val);
      return builder;
    },
    in(col: string, vals: unknown[]) {
      filters.push((row) => vals.includes(row[col]));
      return builder;
    },
    is(col: string, val: unknown) {
      filters.push((row) => (row[col] ?? null) === val);
      return builder;
    },
    order() {
      return builder;
    },
    limit() {
      return builder;
    },
    single() {
      const res = execute();
      return Promise.resolve({
        data: res.data[0] ?? null,
        error: res.data[0] ? null : { message: "Not found" },
      });
    },
    maybeSingle() {
      const res = execute();
      return Promise.resolve({ data: res.data[0] ?? null, error: null });
    },
    then<TResult1 = { data: Array<Record<string, unknown>>; error: null }>(
      onfulfilled?: (value: {
        data: Array<Record<string, unknown>>;
        error: null;
      }) => TResult1 | PromiseLike<TResult1>
    ) {
      return Promise.resolve(execute()).then(onfulfilled);
    },
  };

  return builder;
}

const mockSupabase = {
  auth: {
    async getUser() {
      if (!currentUserId) {
        return { data: { user: null }, error: { message: "No session" } };
      }
      return { data: { user: { id: currentUserId } }, error: null };
    },
  },
  from(table: keyof typeof state) {
    return createQueryBuilder(table);
  },
  storage: {
    from() {
      return {
        async upload() {
          return { error: null };
        },
        async download() {
          return {
            data: new Blob(["%PDF-1.4\n"]),
            error: null,
          };
        },
        async remove() {
          return { error: null };
        },
      };
    },
  },
};

vi.mock("../../src/lib/supabase/server", () => ({
  createSupabaseServerClient: vi.fn(async () => mockSupabase),
}));

vi.mock("../../src/lib/supabase/admin", () => ({
  createSupabaseAdminClient: vi.fn(() => mockSupabase),
}));

vi.mock("../../src/lib/ai", async () => {
  const actual = await vi.importActual<typeof import("../../src/lib/ai")>(
    "../../src/lib/ai"
  );
  return {
    ...actual,
    processStatementPipeline: vi.fn(async (input: { password?: string }) => {
      if (input.password === "wrong-pass") {
        throw new actual.WrongPasswordError();
      }
      return {
        statementId: STMT_A,
        status: "ready",
        is_sample_data: false,
        filesDeleted: true,
      };
    }),
  };
});

import * as statementsRoute from "../../src/app/api/statements/route";
import * as statementByIdRoute from "../../src/app/api/statements/[id]/route";
import * as statementPasswordRoute from "../../src/app/api/statements/[id]/password/route";
import * as transactionsRoute from "../../src/app/api/transactions/route";
import * as transactionByIdRoute from "../../src/app/api/transactions/[id]/route";
import * as transactionOwnAccountRoute from "../../src/app/api/transactions/[id]/own-account/route";
import * as payeesRoute from "../../src/app/api/payees/route";
import * as payeeByIdRoute from "../../src/app/api/payees/[id]/route";
import * as payeeAliasRoute from "../../src/app/api/payees/[id]/alias/route";
import * as payeeMergeRoute from "../../src/app/api/payees/merge/route";
import * as payeeUnmergeRoute from "../../src/app/api/payees/[id]/unmerge/route";

describe("P0 API endpoints", () => {
  beforeEach(() => {
    resetState();
  });

  it("enforces session auth on endpoints", async () => {
    currentUserId = null;
    const res = await statementsRoute.GET();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("POST /api/statements uploads valid PDF, rejects bad types (400), and enforces 4 MB cap (413)", async () => {
    const okForm = new FormData();
    okForm.append(
      "files[]",
      new File([new Uint8Array([1, 2, 3])], "stmt.pdf", {
        type: "application/pdf",
      })
    );
    const okRes = await statementsRoute.POST(
      new Request("http://localhost/api/statements", {
        method: "POST",
        body: okForm,
      })
    );
    expect(okRes.status).toBe(201);
    const okBody = await okRes.json();
    expect(okBody.status).toBe("processing");
    expect(okBody.statement_id).toBeTruthy();

    const badForm = new FormData();
    badForm.append(
      "files[]",
      new File(["hello"], "notes.txt", { type: "text/plain" })
    );
    const badRes = await statementsRoute.POST(
      new Request("http://localhost/api/statements", {
        method: "POST",
        body: badForm,
      })
    );
    expect(badRes.status).toBe(400);
    expect(await badRes.json()).toEqual({ error: "unsupported_file_type" });

    const bigForm = new FormData();
    bigForm.append(
      "files[]",
      new File([new Uint8Array(4 * 1024 * 1024 + 1)], "big.pdf", {
        type: "application/pdf",
      })
    );
    const bigRes = await statementsRoute.POST(
      new Request("http://localhost/api/statements", {
        method: "POST",
        body: bigForm,
      })
    );
    expect(bigRes.status).toBe(413);
    expect(await bigRes.json()).toEqual({ error: "payload_too_large" });
  });

  it("PATCH /api/statements/:id/password handles valid, wrong_password (422), and other user's id (404)", async () => {
    const okRes = await statementPasswordRoute.PATCH(
      new Request(`http://localhost/api/statements/${STMT_A}/password`, {
        method: "PATCH",
        body: JSON.stringify({ password: "correct" }),
      }),
      { params: Promise.resolve({ id: STMT_A }) }
    );
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toEqual({ status: "processing" });

    const wrongRes = await statementPasswordRoute.PATCH(
      new Request(`http://localhost/api/statements/${STMT_A}/password`, {
        method: "PATCH",
        body: JSON.stringify({ password: "wrong-pass" }),
      }),
      { params: Promise.resolve({ id: STMT_A }) }
    );
    expect(wrongRes.status).toBe(422);
    expect(await wrongRes.json()).toEqual({ error: "wrong_password" });

    const otherRes = await statementPasswordRoute.PATCH(
      new Request(`http://localhost/api/statements/${STMT_B}/password`, {
        method: "PATCH",
        body: JSON.stringify({ password: "correct" }),
      }),
      { params: Promise.resolve({ id: STMT_B }) }
    );
    expect(otherRes.status).toBe(404);
    expect(await otherRes.json()).toEqual({ error: "not_found" });
  });

  it("GET /api/statements, GET /api/statements/:id, DELETE /api/statements/:id, and DELETE /api/statements", async () => {
    const listRes = await statementsRoute.GET();
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.statements).toHaveLength(1);

    const detailRes = await statementByIdRoute.GET(
      new Request(`http://localhost/api/statements/${STMT_A}`),
      { params: Promise.resolve({ id: STMT_A }) }
    );
    expect(detailRes.status).toBe(200);
    const detailBody = await detailRes.json();
    expect(detailBody.flagged_rows).toHaveLength(1);

    const otherDetailRes = await statementByIdRoute.GET(
      new Request(`http://localhost/api/statements/${STMT_B}`),
      { params: Promise.resolve({ id: STMT_B }) }
    );
    expect(otherDetailRes.status).toBe(404);
    expect(await otherDetailRes.json()).toEqual({ error: "not_found" });

    const delOtherRes = await statementByIdRoute.DELETE(
      new Request(`http://localhost/api/statements/${STMT_B}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: STMT_B }) }
    );
    expect(delOtherRes.status).toBe(404);

    const delOneRes = await statementByIdRoute.DELETE(
      new Request(`http://localhost/api/statements/${STMT_A}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: STMT_A }) }
    );
    expect(delOneRes.status).toBe(200);
    expect(await delOneRes.json()).toEqual({ deleted: true });

    const noConfirmRes = await statementsRoute.DELETE(
      new Request("http://localhost/api/statements", {
        method: "DELETE",
        body: JSON.stringify({ confirm: false }),
      })
    );
    expect(noConfirmRes.status).toBe(400);
    expect(await noConfirmRes.json()).toEqual({ error: "confirmation_required" });

    const delAllRes = await statementsRoute.DELETE(
      new Request("http://localhost/api/statements", {
        method: "DELETE",
        body: JSON.stringify({ confirm: true }),
      })
    );
    expect(delAllRes.status).toBe(200);
    expect(await delAllRes.json()).toEqual({ deleted_count: 0 });
  });

  it("POST /api/transactions, PATCH /api/transactions/:id, POST /own-account, DELETE /api/transactions/:id", async () => {
    const createRes = await transactionsRoute.POST(
      new Request("http://localhost/api/transactions", {
        method: "POST",
        body: JSON.stringify({
          statement_id: STMT_A,
          amount: 100,
          direction: "debit",
          txn_date: "2026-12-19",
          payee_raw_name: "Tea Stall",
        }),
      })
    );
    expect(createRes.status).toBe(201);

    const otherStmtCreateRes = await transactionsRoute.POST(
      new Request("http://localhost/api/transactions", {
        method: "POST",
        body: JSON.stringify({
          statement_id: STMT_B,
          amount: 100,
          direction: "debit",
          txn_date: "2026-12-19",
          payee_raw_name: "Tea Stall",
        }),
      })
    );
    expect(otherStmtCreateRes.status).toBe(404);

    const patchRes = await transactionByIdRoute.PATCH(
      new Request(`http://localhost/api/transactions/${TXN_A}`, {
        method: "PATCH",
        body: JSON.stringify({ amount: 400 }),
      }),
      { params: Promise.resolve({ id: TXN_A }) }
    );
    expect(patchRes.status).toBe(200);
    const patchBody = await patchRes.json();
    expect(patchBody.totals.statement_total).toBe(500);

    const patchOtherRes = await transactionByIdRoute.PATCH(
      new Request(`http://localhost/api/transactions/${TXN_B}`, {
        method: "PATCH",
        body: JSON.stringify({ amount: 400 }),
      }),
      { params: Promise.resolve({ id: TXN_B }) }
    );
    expect(patchOtherRes.status).toBe(404);

    const ownRes = await transactionOwnAccountRoute.POST(
      new Request(`http://localhost/api/transactions/${TXN_A}/own-account`, {
        method: "POST",
        body: JSON.stringify({ is_own_account: true }),
      }),
      { params: Promise.resolve({ id: TXN_A }) }
    );
    expect(ownRes.status).toBe(200);
    expect((await ownRes.json()).transaction.is_own_account).toBe(true);

    const ownOtherRes = await transactionOwnAccountRoute.POST(
      new Request(`http://localhost/api/transactions/${TXN_B}/own-account`, {
        method: "POST",
        body: JSON.stringify({ is_own_account: true }),
      }),
      { params: Promise.resolve({ id: TXN_B }) }
    );
    expect(ownOtherRes.status).toBe(404);

    const delOtherRes = await transactionByIdRoute.DELETE(
      new Request(`http://localhost/api/transactions/${TXN_B}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: TXN_B }) }
    );
    expect(delOtherRes.status).toBe(404);

    const delRes = await transactionByIdRoute.DELETE(
      new Request(`http://localhost/api/transactions/${TXN_A}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: TXN_A }) }
    );
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ deleted: true });
  });

  it("GET /api/payees, GET /api/payees/:id, PATCH /alias, POST /merge, POST /unmerge", async () => {
    const listRes = await payeesRoute.GET(
      new Request(`http://localhost/api/payees?statement_id=${STMT_A}`)
    );
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.payees).toHaveLength(1);
    expect(listBody.cash_total).toBe(0);

    const detailRes = await payeeByIdRoute.GET(
      new Request(`http://localhost/api/payees/${PAYEE_A1}`),
      { params: Promise.resolve({ id: PAYEE_A1 }) }
    );
    expect(detailRes.status).toBe(200);

    const otherDetailRes = await payeeByIdRoute.GET(
      new Request(`http://localhost/api/payees/${PAYEE_B}`),
      { params: Promise.resolve({ id: PAYEE_B }) }
    );
    expect(otherDetailRes.status).toBe(404);

    const aliasRes = await payeeAliasRoute.PATCH(
      new Request(`http://localhost/api/payees/${PAYEE_A1}/alias`, {
        method: "PATCH",
        body: JSON.stringify({ alias: "Food delivery" }),
      }),
      { params: Promise.resolve({ id: PAYEE_A1 }) }
    );
    expect(aliasRes.status).toBe(200);
    expect((await aliasRes.json()).payee.alias).toBe("Food delivery");

    const aliasOtherRes = await payeeAliasRoute.PATCH(
      new Request(`http://localhost/api/payees/${PAYEE_B}/alias`, {
        method: "PATCH",
        body: JSON.stringify({ alias: "Hack" }),
      }),
      { params: Promise.resolve({ id: PAYEE_B }) }
    );
    expect(aliasOtherRes.status).toBe(404);

    const selfMergeRes = await payeeMergeRoute.POST(
      new Request("http://localhost/api/payees/merge", {
        method: "POST",
        body: JSON.stringify({
          primary_payee_id: PAYEE_A1,
          merged_payee_id: PAYEE_A1,
        }),
      })
    );
    expect(selfMergeRes.status).toBe(400);
    expect(await selfMergeRes.json()).toEqual({ error: "cannot_merge_self" });

    const mergeOtherRes = await payeeMergeRoute.POST(
      new Request("http://localhost/api/payees/merge", {
        method: "POST",
        body: JSON.stringify({
          primary_payee_id: PAYEE_A1,
          merged_payee_id: PAYEE_B,
        }),
      })
    );
    expect(mergeOtherRes.status).toBe(404);

    const mergeRes = await payeeMergeRoute.POST(
      new Request("http://localhost/api/payees/merge", {
        method: "POST",
        body: JSON.stringify({
          primary_payee_id: PAYEE_A1,
          merged_payee_id: PAYEE_A2,
        }),
      })
    );
    expect(mergeRes.status).toBe(200);

    const unmergeRes = await payeeUnmergeRoute.POST(
      new Request(`http://localhost/api/payees/${PAYEE_A2}/unmerge`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: PAYEE_A2 }) }
    );
    expect(unmergeRes.status).toBe(200);

    const notMergedRes = await payeeUnmergeRoute.POST(
      new Request(`http://localhost/api/payees/${PAYEE_A2}/unmerge`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: PAYEE_A2 }) }
    );
    expect(notMergedRes.status).toBe(400);
    expect(await notMergedRes.json()).toEqual({ error: "not_merged" });

    const unmergeOtherRes = await payeeUnmergeRoute.POST(
      new Request(`http://localhost/api/payees/${PAYEE_B}/unmerge`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: PAYEE_B }) }
    );
    expect(unmergeOtherRes.status).toBe(404);
  });
});

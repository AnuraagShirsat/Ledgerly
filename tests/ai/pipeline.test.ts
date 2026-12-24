import { describe, expect, it, vi } from "vitest";
import {
  BUNDLED_SAMPLE_STATEMENT_TEXT,
  MalformedOutputError,
  PasswordRequiredError,
  RateLimitError,
  WrongPasswordError,
  identifyPayee,
  parseStatementText,
  processStatementPipeline,
  readStatementPages,
  validateExtractionOutput,
  verifyTotals,
  type PersistedPayeeRecord,
  type PipelineDeps,
  type StatementUpdatePatch,
  type TransactionInsertRow,
} from "../../src/lib/ai";

/**
 * Builds a minimal valid single-page PDF containing the given ASCII text lines.
 */
function buildMinimalPdf(lines: string[]): Uint8Array {
  const escaped = lines
    .map((line, idx) => {
      const safe = line.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
      const y = 760 - idx * 18;
      return `BT /F1 11 Tf 40 ${y} Td (${safe}) Tj ET`;
    })
    .join("\n");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Length ${Buffer.byteLength(escaped, "utf8")} >>\nstream\n${escaped}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return new Uint8Array(Buffer.from(pdf, "utf8"));
}

function createMockDeps(
  pageBytes: Uint8Array,
  overrides: Partial<PipelineDeps> = {}
): {
  deps: PipelineDeps;
  deletedPaths: string[];
  savedRows: TransactionInsertRow[];
  updates: StatementUpdatePatch[];
  createdPayees: PersistedPayeeRecord[];
  logs: Array<Record<string, unknown>>;
} {
  const deletedPaths: string[] = [];
  const savedRows: TransactionInsertRow[] = [];
  const updates: StatementUpdatePatch[] = [];
  const createdPayees: PersistedPayeeRecord[] = [];
  const logs: Array<Record<string, unknown>> = [];

  const deps: PipelineDeps = {
    async getStatementFiles(statementId) {
      return [
        {
          id: "f-1",
          statement_id: statementId,
          user_id: "user-1",
          page_order: 1,
          source_type: "pdf",
          storage_path: `tmp/${statementId}/p1.pdf`,
        },
      ];
    },
    async downloadFile() {
      return pageBytes;
    },
    async deleteFiles(paths) {
      deletedPaths.push(...paths);
    },
    async findPayeeByIdentifier(_userId, identifier) {
      return (
        createdPayees.find((p) => p.identifier === identifier) ?? null
      );
    },
    async createPayee(input) {
      const record: PersistedPayeeRecord = {
        id: `payee-${createdPayees.length + 1}`,
        user_id: input.user_id,
        identifier: input.identifier,
        raw_name: input.raw_name,
        alias: null,
        merged_into_id: null,
      };
      createdPayees.push(record);
      return record;
    },
    async saveTransactionsAndLink(_statementId, _userId, rows) {
      savedRows.push(...rows);
    },
    async updateStatement(_statementId, patch) {
      updates.push(patch);
    },
    logger: {
      info(event) {
        logs.push(event);
      },
      error(event) {
        logs.push(event);
      },
    },
    ...overrides,
  };

  return { deps, deletedPaths, savedRows, updates, createdPayees, logs };
}

describe("verifyTotals", () => {
  it("returns matches when |difference| < 0.01 against declared_statement_total", () => {
    const result = verifyTotals({
      transactions: [
        { amount: 349.0, direction: "debit" },
        { amount: 1200.004, direction: "debit" },
        { amount: 500.0, direction: "credit" },
      ],
      declared_statement_total: 1549.0,
    });
    expect(result.totals_match_status).toBe("matches");
    expect(result.computed_total_debit).toBe(1549);
    expect(Math.abs(result.difference ?? 1)).toBeLessThan(0.01);
  });

  it("returns matches using opening and closing balance delta", () => {
    const result = verifyTotals({
      transactions: [
        { amount: 1000, direction: "debit" },
        { amount: 250, direction: "credit" },
      ],
      declared_statement_total: null,
      opening_balance: 5000,
      closing_balance: 4250,
    });
    expect(result.totals_match_status).toBe("matches");
    expect(result.difference).toBe(0);
  });

  it("returns mismatch when difference >= 0.01", () => {
    const result = verifyTotals({
      transactions: [{ amount: 500, direction: "debit" }],
      declared_statement_total: 600,
    });
    expect(result.totals_match_status).toBe("mismatch");
    expect(result.difference).toBe(-100);
  });

  it("returns unverifiable when neither declared total nor balances exist", () => {
    const result = verifyTotals({
      transactions: [{ amount: 500, direction: "debit" }],
      declared_statement_total: null,
    });
    expect(result.totals_match_status).toBe("unverifiable");
    expect(result.difference).toBeNull();
  });
});

describe("identifyPayee", () => {
  it("extracts UPI VPA verbatim for auto-merge and detects ATM cash withdrawals", () => {
    const upi = identifyPayee("UPI-SWIGGY-swiggy@ybl Ref 123456", "debit");
    expect(upi.identifier).toBe("swiggy@ybl");
    expect(upi.is_cash_withdrawal).toBe(false);

    const atm = identifyPayee("ATM CASH WDL 2000", "debit");
    expect(atm.identifier).toBeNull();
    expect(atm.is_cash_withdrawal).toBe(true);
  });
});

describe("statement pipeline", () => {
  it("reads a made-up PDF via pdfjs-dist, auto-merges only identical UPI IDs, checks total, and deletes file", async () => {
    const pdfBytes = buildMinimalPdf([
      "HDFC BANK STATEMENT",
      "15/12/2026 UPI-SWIGGY-swiggy@ybl Ref 409812233445 349.00 Dr",
      "16/12/2026 UPI-SWIGGY-swiggy@ybl Ref 409812233999 1200.00 Dr",
      "17/12/2026 ATM CASH WDL 2000.00 Dr",
      "18/12/2026 NEFT-RENT-LANDLORD 8500.00 Dr",
      "Total Debits: 12049.00",
    ]);

    const { deps, deletedPaths, savedRows, updates, createdPayees, logs } =
      createMockDeps(pdfBytes);

    const result = await processStatementPipeline(
      { statementId: "stmt-valid", userId: "user-1" },
      deps
    );

    expect(result.status).toBe("ready");
    expect(result.totals?.totals_match_status).toBe("matches");
    expect(result.totals?.computed_total_debit).toBe(12049);
    expect(result.is_sample_data).toBe(false);
    expect(savedRows).toHaveLength(4);
    expect(savedRows[0].payee_id).toBe(savedRows[1].payee_id);
    expect(savedRows[2].is_cash_withdrawal).toBe(true);
    expect(createdPayees).toHaveLength(3);
    expect(deletedPaths).toEqual(["tmp/stmt-valid/p1.pdf"]);
    expect(updates.at(-1)?.status).toBe("ready");

    // Never log statement contents
    const serializedLogs = JSON.stringify(logs);
    expect(serializedLogs).not.toContain("swiggy@ybl");
    expect(serializedLogs).not.toContain("LANDLORD");
  });

  it("flags uncertain rows without guessing and marks statement needs_review", () => {
    const parsed = parseStatementText([
      "15/12/2026 UPI-GARBLED ??? SHOP 450.00",
    ]);
    expect(parsed.output.transactions[0].is_uncertain).toBe(true);
    expect(parsed.output.transactions[0].uncertain_reason).toContain(
      "missing debit/credit indicator"
    );
  });

  it("rejects malformed extraction output with MalformedOutputError", () => {
    expect(() =>
      validateExtractionOutput({
        transactions: [
          {
            txn_date: "15-12-2026",
            description_raw: "Bad row",
            amount: -10,
            direction: "debit",
            reference_number: null,
            payee_raw_name: "Bad",
            is_uncertain: false,
            uncertain_reason: null,
          },
        ],
        declared_statement_total: null,
        bank_detected: null,
      })
    ).toThrow(MalformedOutputError);
  });

  it("handles rate limits by failing and still deleting uploaded files", async () => {
    const { deps, deletedPaths, updates } = createMockDeps(new Uint8Array([1, 2]), {
      checkRateLimit: vi.fn().mockResolvedValue(false),
    });

    await expect(
      processStatementPipeline(
        { statementId: "stmt-rl", userId: "user-1" },
        deps
      )
    ).rejects.toThrow(RateLimitError);

    expect(updates.at(-1)?.status).toBe("failed");
    expect(deletedPaths).toEqual(["tmp/stmt-rl/p1.pdf"]);
  });

  it("keeps uploaded file on needs_password and on wrong_password without logging password", async () => {
    const { deps: needPwDeps, deletedPaths: needPwDeleted } = createMockDeps(
      new Uint8Array([1]),
      {
        readPages: vi.fn().mockRejectedValue(new PasswordRequiredError()),
      }
    );

    const needPwResult = await processStatementPipeline(
      { statementId: "stmt-pw", userId: "user-1" },
      needPwDeps
    );
    expect(needPwResult.status).toBe("needs_password");
    expect(needPwDeleted).toEqual([]);

    const {
      deps: wrongPwDeps,
      deletedPaths: wrongPwDeleted,
      logs: wrongPwLogs,
    } = createMockDeps(new Uint8Array([1]), {
      readPages: vi.fn().mockRejectedValue(new WrongPasswordError()),
    });

    await expect(
      processStatementPipeline(
        {
          statementId: "stmt-pw",
          userId: "user-1",
          password: "secret-user-password",
        },
        wrongPwDeps
      )
    ).rejects.toThrow(WrongPasswordError);

    expect(wrongPwDeleted).toEqual([]);
    expect(JSON.stringify(wrongPwLogs)).not.toContain("secret-user-password");
  });

  it("matches bundled sample files only by content hash and labels as sample data", async () => {
    const sampleBytes = new Uint8Array(
      Buffer.from(BUNDLED_SAMPLE_STATEMENT_TEXT, "utf8")
    );
    const { deps, deletedPaths } = createMockDeps(sampleBytes);

    const result = await processStatementPipeline(
      { statementId: "stmt-sample", userId: "user-1" },
      deps
    );

    expect(result.is_sample_data).toBe(true);
    expect(result.sample_label).toContain("Sample Data");
    expect(result.totals?.totals_match_status).toBe("matches");
    expect(deletedPaths).toEqual(["tmp/stmt-sample/p1.pdf"]);
  });

  it("rejects non-PDF corrupted bytes and still deletes uploaded file", async () => {
    const badBytes = new Uint8Array([0, 1, 2, 3, 4]);
    const { deps, deletedPaths, updates } = createMockDeps(badBytes);

    await expect(
      processStatementPipeline(
        { statementId: "stmt-bad", userId: "user-1" },
        deps
      )
    ).rejects.toThrow();

    expect(updates.at(-1)?.status).toBe("failed");
    expect(deletedPaths).toEqual(["tmp/stmt-bad/p1.pdf"]);
  });

  it("verifies pdfjs-dist throws PasswordRequiredError or parses valid PDF directly", async () => {
    const pdfBytes = buildMinimalPdf([
      "01/12/2026 UPI-TEST-test@ybl 100.00 Dr",
    ]);
    const pages = await readStatementPages([
      { page_order: 1, source_type: "pdf", bytes: pdfBytes },
    ]);
    expect(pages[0]).toContain("UPI-TEST-test@ybl");
  });
});

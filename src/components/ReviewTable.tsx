"use client";

import Link from "next/link";
import React, { useId, useState } from "react";
import {
  CreateTransactionRequestSchema,
  type Direction,
  type TotalsMatchStatus,
} from "@/types";
import { Button } from "./Button";
import { EmptyState } from "./EmptyState";
import {
  FlaggedRowEditor,
  type FlaggedTransactionRow,
} from "./FlaggedRowEditor";
import { Input } from "./Input";

export interface ReviewTableProps {
  statementId: string;
  rows: FlaggedTransactionRow[];
  onCorrect: (
    id: string,
    patch: {
      txn_date?: string;
      payee_raw_name?: string;
      amount?: number;
      direction?: Direction;
    }
  ) => Promise<void>;
  onAddRow: (payload: {
    statement_id: string;
    txn_date: string;
    payee_raw_name: string;
    amount: number;
    direction: Direction;
  }) => Promise<void>;
  onDeleteRow: (id: string) => Promise<void>;
  totalsMatchStatus: TotalsMatchStatus;
  extractedTotalDebit: number | null;
  declaredTotal: number | null;
}

const INR_FORMATTER = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

const MATCH_STATUS_META: Record<
  TotalsMatchStatus,
  { label: string; icon: string; tone: string; seam: string }
> = {
  matches: {
    label: "Matches",
    icon: "✓",
    tone: "text-celadon",
    seam: "border-l-celadon",
  },
  mismatch: {
    label: "Does not match",
    icon: "!",
    tone: "text-warn",
    seam: "border-dashed border-l-warn",
  },
  unverifiable: {
    label: "Could not verify",
    icon: "?",
    tone: "text-warn",
    seam: "border-dashed border-l-warn",
  },
};

/**
 * Statement Review workspace: totals check banner, flagged transaction editors,
 * manual row add form, and empty-state transition to the ranked list.
 */
export function ReviewTable({
  statementId,
  rows,
  onCorrect,
  onAddRow,
  onDeleteRow,
  totalsMatchStatus,
  extractedTotalDebit,
  declaredTotal,
}: ReviewTableProps) {
  const addDirectionId = useId();
  const [showAddForm, setShowAddForm] = useState(false);
  const [payeeName, setPayeeName] = useState("");
  const [amountText, setAmountText] = useState("");
  const [txnDate, setTxnDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [direction, setDirection] = useState<Direction>("debit");
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const matchMeta = MATCH_STATUS_META[totalsMatchStatus];

  async function handleAddSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (adding) return;

    const numericAmount = Number(amountText);
    const parsed = CreateTransactionRequestSchema.safeParse({
      statement_id: statementId,
      payee_raw_name: payeeName.trim(),
      amount: Number.isFinite(numericAmount) ? numericAmount : -1,
      txn_date: txnDate,
      direction,
    });

    if (!parsed.success) {
      setAddError("Enter a payee name, valid date, and amount greater than 0.");
      return;
    }

    setAddError(null);
    setAdding(true);
    try {
      await onAddRow(parsed.data);
      setPayeeName("");
      setAmountText("");
      setShowAddForm(false);
    } catch (error) {
      setAddError(
        error instanceof Error
          ? error.message
          : "Could not add transaction. Try again."
      );
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-[var(--token-space-6)]">
      <div className="flex flex-col gap-[var(--token-space-2)]">
        <h1 className="font-display text-[length:var(--token-text-xl)] font-semibold leading-[var(--token-leading-tight)] text-ink">
          Review statement
        </h1>
        <p className="font-data text-[length:var(--token-text-sm)] text-muted">
          Check the statement debits total and fix any flagged rows before
          viewing your ranked payees.
        </p>
      </div>

      <section
        aria-label="Statement totals check"
        className={[
          "flex flex-col gap-[var(--token-space-2)] rounded-[var(--token-radius-none)] border border-hairline bg-surface p-[var(--token-space-4)]",
          "border-l-[length:var(--token-seam-width)]",
          matchMeta.seam,
        ].join(" ")}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-[var(--token-space-2)]">
          <span className="font-data text-[length:var(--token-text-sm)] text-muted">
            Statement debits
          </span>
          <span className="font-display text-[length:var(--token-text-lg)] font-semibold tabular-nums text-ink">
            {extractedTotalDebit !== null
              ? INR_FORMATTER.format(extractedTotalDebit)
              : "—"}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-[var(--token-space-2)]">
          <span
            className={`font-data text-[length:var(--token-text-sm)] font-medium ${matchMeta.tone}`}
          >
            [{matchMeta.icon}] {matchMeta.label}
          </span>
          {declaredTotal !== null ? (
            <span className="font-data text-[length:var(--token-text-xs)] tabular-nums text-muted">
              Statement declared: {INR_FORMATTER.format(declaredTotal)}
            </span>
          ) : null}
        </div>
      </section>

      {rows.length === 0 ? (
        <EmptyState
          title="No flagged rows"
          description="Every extracted row on this statement looks clear."
          action={{ label: "Go to ranked list", href: "/payees" }}
        />
      ) : (
        <section aria-label="Flagged transactions">
          <div className="mb-[var(--token-space-3)] flex flex-wrap items-center justify-between gap-[var(--token-space-2)]">
            <h2 className="font-display text-[length:var(--token-text-lg)] font-semibold text-ink">
              Flagged rows ({rows.length})
            </h2>
            <Link
              href="/payees"
              className="inline-flex min-h-[var(--token-target-min)] items-center font-data text-[length:var(--token-text-sm)] text-muted underline hover:text-ink focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
            >
              Skip to ranked list
            </Link>
          </div>
          <ul className="flex flex-col gap-[var(--token-space-4)]">
            {rows.map((row) => (
              <FlaggedRowEditor
                key={row.id}
                row={row}
                onSave={onCorrect}
                onDelete={onDeleteRow}
              />
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Add missing transaction">
        {!showAddForm ? (
          <Button
            variant="secondary"
            onClick={() => setShowAddForm(true)}
            className="w-full sm:w-auto"
          >
            Add missing row
          </Button>
        ) : (
          <form
            onSubmit={handleAddSubmit}
            className="flex flex-col gap-[var(--token-space-3)] rounded-[var(--token-radius-none)] border border-control bg-surface p-[var(--token-space-4)]"
          >
            <h2 className="font-display text-[length:var(--token-text-lg)] font-semibold text-ink">
              Add missing row
            </h2>
            <div className="grid grid-cols-1 gap-[var(--token-space-3)] sm:grid-cols-2">
              <Input
                label="Payee name"
                value={payeeName}
                onChange={(event) => setPayeeName(event.target.value)}
                disabled={adding}
              />
              <Input
                label="Amount (INR)"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                value={amountText}
                onChange={(event) => setAmountText(event.target.value)}
                disabled={adding}
              />
              <Input
                label="Date"
                type="date"
                value={txnDate}
                onChange={(event) => setTxnDate(event.target.value)}
                disabled={adding}
              />
              <div className="flex flex-col gap-[var(--token-space-1)]">
                <label
                  htmlFor={addDirectionId}
                  className="font-data text-[length:var(--token-text-sm)] font-medium text-ink"
                >
                  Direction
                </label>
                <select
                  id={addDirectionId}
                  value={direction}
                  onChange={(event) =>
                    setDirection(event.target.value as Direction)
                  }
                  disabled={adding}
                  className="min-h-[var(--token-target-min)] w-full rounded-[var(--token-radius-control)] border border-control bg-surface px-[var(--token-space-3)] py-[var(--token-space-2)] font-data text-[length:var(--token-text-md)] text-ink hover:bg-subtle focus-visible:outline-[length:var(--token-focus-width)] focus-visible:outline-solid focus-visible:outline-gold focus-visible:outline-offset-2"
                >
                  <option value="debit">Money out (debit)</option>
                  <option value="credit">Money in (credit)</option>
                </select>
              </div>
            </div>

            {addError ? (
              <p
                role="alert"
                className="font-data text-[length:var(--token-text-sm)] text-danger"
              >
                {addError}
              </p>
            ) : null}

            <div className="flex flex-col-reverse gap-[var(--token-space-2)] sm:flex-row sm:justify-end">
              <Button
                variant="secondary"
                disabled={adding}
                onClick={() => {
                  setShowAddForm(false);
                  setAddError(null);
                }}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                busy={adding}
                busyLabel="Adding…"
                className="w-full sm:w-auto"
              >
                Add row
              </Button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
